import type {PoolClient} from 'pg';
import {randomInt} from 'node:crypto';
import type {z} from 'zod';
import {Falha, query, transaction} from './db';
import {sortear} from './bingo';
import {garantirModelos} from './catalogo-cartelas';
import {venceu} from './grade';
import {checkoutAutomatico,criarCheckout,conferirPagamento,verificarPagamentoProvedor} from './checkout';
import {agendarRodada} from './agendamentos';
import {beneficioNaReserva} from './roleta';
import {precoComPremio} from './premios-roleta';
import {edicaoDemoSql,proximaDemonstracao} from './demonstracao';
import {sortearDeterministico} from './sorteio';
import {erroResumido,logEvento} from './log';
import type {Cartela,Sala,Perfil,Cota,Ganhador,Detalhe,PedidoPendente,Sorteio} from './model';
import type {reserva,pagamento,perfil} from './validacao';

export const salasSql = `select s.*, ${edicaoDemoSql} as edicao, (select count(*)::int from cartelas c where c.sala_id=s.id
  and c.status_pagamento in ('PAGO','CORTESIA')) as confirmadas,
  s.capacidade-(select count(*)::int from cartelas c where c.sala_id=s.id
    and (c.status_pagamento in ('PAGO','CORTESIA') or (c.status_pagamento='PENDENTE' and c.expira_em>now()))) as disponiveis,
  (s.status not in ('ABERTA','PAUSADA') or coalesce(s.status_anterior in ('CONTAGEM','SORTEANDO'),false)
    or exists(select 1 from cartelas c where c.sala_id=s.id)) as configuracao_bloqueada from salas s`;
const premiosSql = `select g.id,g.sala_id,g.cartela_id,g.posicao,g.valor_premio_centavos,g.cartela_bonus_ganha,
  g.status_pix_saida,g.pedra_vitoria,g.qtd_pedras_no_momento,g.video_aprovado,c.numero_cota,c.numeros_cartela,c.codigo_carimbo,c.assinatura_hash`;

export async function detalhe(id:string, uid:string|null):Promise<Detalhe> {
  const [salas,cotas,proprias,publicos,meus,perfis,pedidos,sorteios] = await Promise.all([
    query<Sala>(salasSql+' where s.id=$1',[id]),
    query<Cota>(`select numero_cota,status_pagamento,expira_em from cartelas where sala_id=$1
      and (status_pagamento<>'PENDENTE' or expira_em>now()) order by numero_cota`,[id]),
    query<Cartela>(`select * from cartelas where sala_id=$1 and usuario_id=$2
      and (pedido_id is null or status_pagamento<>'PENDENTE') order by numero_cota`,[id,uid]),
    query<Ganhador>(premiosSql+`, case when g.video_aprovado then g.video_url_ou_nota end as video_url_ou_nota
      from ganhadores g join cartelas c on c.id=g.cartela_id join salas s on s.id=g.sala_id
      where g.sala_id=$1 and (s.status='ENCERRADA' or
        (s.status='SORTEANDO' and g.posicao<jsonb_array_length(s.premios_json))) order by g.posicao`,[id]),
    query<Ganhador>(premiosSql+`,g.video_url_ou_nota from ganhadores g join cartelas c on c.id=g.cartela_id
      where g.sala_id=$1 and g.usuario_id=$2 order by g.posicao`,[id,uid]),
    query<Perfil>('select nome,whatsapp,chave_pix,tipo_chave_pix,creditos_cartela from usuarios where id=$1',[uid]),
    query<PedidoPendente>(`select id,valor_centavos,expira_em,quantidade_paga from pedidos_cartelas
      where sala_id=$1 and usuario_id=$2 and status='PENDENTE' and expira_em>now() order by expira_em`,[id,uid]),
    query<Sorteio>(`select compromisso,legado,revelado_em::text as revelado_em,
      case when revelado_em is not null then segredo end as segredo
      from sorteios_sala where sala_id=$1`,[id])
  ]);
  if (!salas.rows[0]) throw new Falha('Sala não encontrada.',404);
  const sala=salas.rows[0];
  return {agora:new Date().toISOString(),sala,cotas:cotas.rows,cartelas:proprias.rows,pedidos:pedidos.rows,
    ganhadores:publicos.rows,meusPremios:meus.rows,perfil:perfis.rows[0]??null,checkoutAutomatico:checkoutAutomatico(),
    proximaDemo:await proximaDemonstracao(sala),sorteio:sorteios.rows[0]??null};
}

export async function salvarPerfil(uid:string, p:z.infer<typeof perfil>) {
  await query(`insert into usuarios(id,identidade_neon,nome,whatsapp,chave_pix,tipo_chave_pix) values($1,$1,$2,$3,$4,$5)
    on conflict(id) do update set nome=excluded.nome,whatsapp=excluded.whatsapp,chave_pix=excluded.chave_pix,tipo_chave_pix=excluded.tipo_chave_pix`,
    [uid,p.nome,p.whatsapp||null,p.chave_pix||null,p.tipo_chave_pix||null]);
}

export async function auditoria(db:PoolClient, evento:string, sala:string|null, payload:object) {
  await db.query('insert into logs_auditoria(tipo_evento,sala_id,payload_json) values($1,$2,$3)',[evento,sala,payload]);
}

export async function travarSala(db:PoolClient,id:string) {
  const {rows:[s]} = await db.query<Sala>('select * from salas where id=$1 for update',[id]);
  if (!s) throw new Falha('Sala não encontrada.',404);
  return s;
}
export async function confirmarInicio(db:PoolClient,s:Sala) {
  if(s.status!=='ABERTA') return;
  const {rows:[{total}]} = await db.query<{total:number}>(`select count(*)::int as total from cartelas
    where sala_id=$1 and status_pagamento in ('PAGO','CORTESIA')`,[s.id]);
  if(total===s.capacidade) {
    const segundos=Math.max(0,s.contagem_segundos);
    const {rows:[agenda]}=await db.query<{proxima_pedra_em:Date}>(`update salas set status='CONTAGEM',
      proxima_pedra_em=date_trunc('milliseconds',clock_timestamp())+$2::int*interval '1 second'
      where id=$1 returning proxima_pedra_em`,[s.id,segundos]);
    await auditoria(db,'CONTAGEM_INICIADA',s.id,{total,segundos});
    await programarRodada(s.id,agenda.proxima_pedra_em);
  }
}

async function programarRodada(sala:string,prazo:Date|null){
  if(!prazo) return;
  await agendarRodada(sala,prazo);
}

async function devolverCredito(db:PoolClient,uid:string,cartela:string) {
  const referencia='expiracao:'+cartela;
  const {rowCount}=await db.query(`insert into movimentacoes_credito(usuario_id,delta_creditos,origem,referencia_id)
    values($1,1,'AJUSTE_ADMIN',$2) on conflict(origem,referencia_id) do nothing`,[uid,referencia]);
  if(rowCount) await db.query('update usuarios set creditos_cartela=creditos_cartela+1 where id=$1',[uid]);
  return rowCount===1;
}

export async function expirarSala(db:PoolClient,id:string,encerrando=false) {
  const {rows:pendentes} = await db.query<{id:string;valor_centavos:number;usuario_id:string}>(`with expiradas as (
    delete from cartelas where sala_id=$1 and status_pagamento='PENDENTE' and ($2::boolean or expira_em<=statement_timestamp())
    returning id,sala_id,valor_centavos,usuario_id
  ) insert into reservas_expiradas(id,sala_id,valor_centavos,usuario_id)
    select id,sala_id,valor_centavos,usuario_id from expiradas
    returning id,valor_centavos,usuario_id`,[id,encerrando]);

  // O trigger de exclusão marca o pedido misto como EXPIRADO. As cartelas de
  // cortesia do mesmo pedido precisam sair junto; caso contrário o jogador
  // ficaria com cartelas grátis e os créditos/giros já consumidos.
  const {rows:cortesias} = await db.query<{id:string;usuario_id:string;pedido_id:string|null}>(`
    delete from cartelas c using pedidos_cartelas p
    where c.sala_id=$1 and c.status_pagamento='CORTESIA' and c.pedido_id=p.id and p.status='EXPIRADO'
    returning c.id,c.usuario_id,c.pedido_id`,[id]);

  for(const item of pendentes) await auditoria(db,'RESERVA_EXPIRADA',id,item);
  for(const item of cortesias) {
    const {rowCount:usouCredito}=await db.query(
      "select 1 from movimentacoes_credito where origem='RESGATE_CARTELA' and referencia_id=$1",[item.id]);
    const devolvido=usouCredito?await devolverCredito(db,item.usuario_id,item.id):false;
    await db.query('update roleta_giros set cartela_resgatada_id=null where cartela_resgatada_id=$1',[item.id]);
    await auditoria(db,'CORTESIA_EXPIRADA',id,{cartela:item.id,pedido:item.pedido_id,credito_devolvido:devolvido});
  }
  return pendentes.length+cortesias.length;
}

export async function encerrarSala(db:PoolClient,id:string) {
  const sala=await travarSala(db,id);
  if(sala.status==='ENCERRADA') return;
  const canceladas=await expirarSala(db,id,true);
  const reembolsos=await db.query(`insert into pagamentos_tardios(id,sala_id,valor_centavos,transacao_ref,origem)
    select id,sala_id,valor_centavos,transacao_ref,'ENCERRAMENTO'
    from cartelas where sala_id=$1 and status_pagamento='PAGO' and transacao_ref is not null
    union all select id,sala_id,valor_centavos,transacao_ref,'ENCERRAMENTO'
    from pedidos_cartelas where sala_id=$1 and status='PAGO'
    on conflict(transacao_ref) do nothing`,[id]);
  const {rows:resgates}=await db.query<{id:string;usuario_id:string}>(`select c.id,c.usuario_id
    from cartelas c join movimentacoes_credito m on m.referencia_id=c.id::text and m.origem='RESGATE_CARTELA'
    where c.sala_id=$1 order by c.usuario_id,c.id`,[id]);
  for(const c of resgates) await movimentar(db,c.usuario_id,1,'AJUSTE_ADMIN','encerramento:'+c.id);
  await db.query(`update roleta_giros set cartela_resgatada_id=null where cartela_resgatada_id in
    (select id from cartelas where sala_id=$1)`,[id]);
  await db.query(`update salas set status='ENCERRADA',status_anterior=null,
    encerramento_manual=true,encerrada_em=clock_timestamp(),proxima_pedra_em=null where id=$1`,[id]);
  await db.query(`update sorteios_sala set revelado_em=coalesce(revelado_em,clock_timestamp())
    where sala_id=$1 and not legado`,[id]);
  await auditoria(db,'SALA_ENCERRADA_MANUALMENTE',id,{status_anterior:sala.status,pedras:sala.pedras_sorteadas.length,
    reservas_canceladas:canceladas,reembolsos_pendentes:reembolsos.rowCount,creditos_devolvidos:resgates.length});
}

export async function expirarReservas() {
  const {rows} = await query<{sala_id:string}>(`select distinct sala_id from cartelas where status_pagamento='PENDENTE' and expira_em<=now()`);
  let expiradas = 0;
  for (const {sala_id} of rows) {
    try {
      expiradas += await transaction(async db=>{
        await travarSala(db,sala_id);
        return expirarSala(db,sala_id);
      });
    } catch(error) {
      // Uma sala com problema não pode impedir a expiração das demais no cron.
      logEvento('error','expiracao_sala_falhou',{sala:sala_id,...erroResumido(error)});
    }
  }
  return expiradas;
}

export async function movimentar(db:PoolClient,uid:string,delta:number,origem:string,ref:string) {
  if (!delta) return;
  const {rowCount} = await db.query(`update usuarios set creditos_cartela=creditos_cartela+$2
    where id=$1 and creditos_cartela+$2>=0`,[uid,delta]);
  if (rowCount!==1) throw new Falha('Créditos insuficientes.',409);
  await db.query(`insert into movimentacoes_credito(usuario_id,delta_creditos,origem,referencia_id)
    values($1,$2,$3,$4)`,[uid,delta,origem,ref]);
}

export async function reservar(uid:string,input:z.infer<typeof reserva>) {
  return transaction(async db=>{
    const s = await travarSala(db,input.sala);
    if(s.status!=='ABERTA') throw new Falha('Sala indisponível para reservas.',409);
    await expirarSala(db,s.id);
    const {rows:[usuario]} = await db.query('select id from usuarios where id=$1 for update',[uid]);
    if(!usuario) throw new Falha('Preencha seu perfil antes de reservar.');
    const {rows} = await db.query<Cota>('select numero_cota from cartelas where sala_id=$1 order by numero_cota',[s.id]);
    const ocupadas = new Set(rows.map(c=>c.numero_cota));
    const livres=s.capacidade-ocupadas.size;
    if(livres<=0) throw new Falha('Todas as cotas estão reservadas ou confirmadas.',409);
    let cota=input.cota;
    if(cota===undefined){
      cota=randomInt(1,livres+1);
      for(const atual of rows){if(atual.numero_cota>cota) break; cota++;}
    }
    if(cota<1||cota>s.capacidade||ocupadas.has(cota)) throw new Falha('A cota já está ocupada ou é inválida.',409);
    const credito = input.credito && s.valor_cartela_centavos>0;
    const beneficio=!credito&&s.valor_cartela_centavos>0?await beneficioNaReserva(db,uid,s.valor_cartela_centavos):undefined;
    const total=credito?0:beneficio?precoComPremio(s.valor_cartela_centavos,beneficio):s.valor_cartela_centavos;
    if(total>0) throw new Falha('Finalize compras pagas pelo novo checkout da sala.',409);
    const cortesia=total===0;
    const [modelo]=await garantirModelos(db,s.id,[cota]);
    {
      const {rows:[c]} = await db.query<Cartela>(`insert into cartelas(sala_id,usuario_id,numero_cota,numeros_cartela,
        assinatura_hash,codigo_carimbo,status_pagamento,valor_centavos,expira_em,pago_em)
        values($1,$2,$3,$4,$5,$6,$7,$8,case when $7='PENDENTE' then clock_timestamp()+$9::int*interval '1 second' end,
          case when $7='CORTESIA' then clock_timestamp() end)
        on conflict do nothing returning *`,
        [s.id,uid,cota,JSON.stringify(modelo.numeros_cartela),modelo.assinatura_hash,modelo.codigo_carimbo,cortesia?'CORTESIA':'PENDENTE',total,s.reserva_segundos]);
      if(!c) throw new Falha('A cota já está ocupada ou é inválida.',409);
      if(credito) await movimentar(db,uid,-1,'RESGATE_CARTELA',c.id);
      if(beneficio) await db.query('update roleta_giros set cartela_resgatada_id=$2 where id=$1',[beneficio.id,c.id]);
      await auditoria(db,'CARTELA_RESERVADA',s.id,{cartela:c.id,cota,aceite:true,status:c.status_pagamento,valor:total,giro:beneficio?.id});
      if(cortesia) await confirmarInicio(db,s);
      return c;
    }
  });
}

export async function checkout(uid:string,id:string) {
  const {rows:[c]} = await query<Cartela>(`select * from cartelas where id=$1 and usuario_id=$2
    and pedido_id is null and status_pagamento='PENDENTE' and expira_em>clock_timestamp()`,[id,uid]);
  if(!c) throw new Falha('Reserva pendente indisponível.',409);
  if(c.link_pagamento_ref) return c.link_pagamento_ref;
  const link = await criarCheckout(c);
  const {rows:[salva]} = await query<{link_pagamento_ref:string}>(`update cartelas set link_pagamento_ref=coalesce(link_pagamento_ref,$2)
    where id=$1 and status_pagamento='PENDENTE' and expira_em>clock_timestamp() returning link_pagamento_ref`,[id,link]);
  if(!salva) throw new Falha('A reserva deixou de estar pendente.',409);
  return salva.link_pagamento_ref;
}

export async function confirmarPagamentoManual(id:string,valor:number,referencia:string) {
  if(checkoutAutomatico()) throw new Falha('A operação está configurada para confirmação pela InfinitePay.',409);
  const {rows:[pedido]}=await query<{sala_id:string}>('select sala_id from cartelas where id=$1 and pedido_id is null',[id]);
  if(!pedido) throw new Falha('Reserva não encontrada ou expirada.',404);
  const transacao='MANUAL:'+referencia.toUpperCase();
  return transaction(async db=>{
    const sala=await travarSala(db,pedido.sala_id);
    const {rows:[cartela]}=await db.query<Cartela & {transacao_ref:string|null;vigente:boolean}>(`select *,
      expira_em>clock_timestamp() as vigente from cartelas where id=$1 for update`,[id]);
    if(!cartela||cartela.valor_centavos!==valor||valor<=0) throw new Falha('O valor recebido deve corresponder à reserva.',409);
    if(cartela.status_pagamento==='PAGO'&&cartela.transacao_ref===transacao) return 'PAGO';
    if(!cartela.vigente||cartela.status_pagamento!=='PENDENTE'||!['ABERTA','PAUSADA'].includes(sala.status))
      throw new Falha('A reserva já foi encerrada ou expirou.',409);
    if(cartela.link_pagamento_ref) throw new Falha('Esta reserva tem checkout vinculado. Confira a transação no provedor.',409);
    await db.query("update cartelas set status_pagamento='PAGO',pago_em=clock_timestamp(),transacao_ref=$2 where id=$1",[id,transacao]);
    await auditoria(db,'PAGAMENTO_CONFIRMADO',sala.id,{cartela:id,origem:'ADMIN_MANUAL',valor});
    await confirmarInicio(db,sala);
    return 'PAGO';
  });
}

export async function confirmarPagamento(p:z.infer<typeof pagamento>, origem:'WEBHOOK'|'ADMIN'|'CLIENTE',uid?:string) {
  const {rows:[pedido]} = await query<{sala_id:string;valor_centavos:number;confirmado:boolean}>(`select sala_id,valor_centavos,
    status_pagamento='PAGO' and transacao_ref=$3 as confirmado from cartelas
    where id=$1 and pedido_id is null and valor_centavos>0 and ($2::uuid is null or usuario_id=$2)
    union all select sala_id,valor_centavos,false from reservas_expiradas
      where id=$1 and ($2::uuid is null or usuario_id=$2)`,
  [p.order_nsu,uid??null,p.transaction_nsu]);
  if(!pedido) throw new Falha('Pedido não encontrado.',404);
  if(pedido.confirmado) return 'PAGO';
  const pagamento=await verificarPagamentoProvedor(p);
  const conferencia=conferirPagamento(pagamento,pedido.valor_centavos);
  return transaction(async db=>{
    const s = await travarSala(db,pedido.sala_id);
    await expirarSala(db,s.id);
    const {rows:[c]} = await db.query<Cartela & {transacao_ref:string|null}>('select * from cartelas where id=$1',[p.order_nsu]);
    if(c?.status_pagamento==='PAGO' && c.transacao_ref===p.transaction_nsu) return 'PAGO';
    if(!conferencia.ok) {
      if(conferencia.valor>0) await db.query(`insert into pagamentos_tardios(id,sala_id,valor_centavos,transacao_ref)
        values($1,$2,$3,$4) on conflict(transacao_ref) do nothing`,[p.order_nsu,s.id,conferencia.valor,p.transaction_nsu]);
      await auditoria(db,'PAGAMENTO_PARA_CONCILIAR',s.id,{pedido:p.order_nsu,origem,motivo:conferencia.motivo,valor:conferencia.valor});
      return 'CONCILIACAO';
    }
    if(!c || c.status_pagamento!=='PENDENTE' || !['ABERTA','PAUSADA'].includes(s.status)) {
      const {rowCount} = await db.query(`insert into pagamentos_tardios(id,sala_id,valor_centavos,transacao_ref)
        values($1,$2,$3,$4) on conflict(transacao_ref) do nothing`,[p.order_nsu,s.id,conferencia.valor,p.transaction_nsu]);
      if(rowCount) await auditoria(db,'PAGAMENTO_PARA_CONCILIAR',s.id,{pedido:p.order_nsu,origem});
      return 'CONCILIACAO';
    }
    await db.query(`update cartelas set status_pagamento='PAGO',pago_em=clock_timestamp(),transacao_ref=$2 where id=$1`,[c.id,p.transaction_nsu]);
    await auditoria(db,'PAGAMENTO_CONFIRMADO',s.id,{cartela:c.id,origem});
    await confirmarInicio(db,s);
    return 'PAGO';
  });
}

export async function tick(sala?:string) {
  const {rows:devidas}=await query<{id:string}>(`select id from salas where status in ('CONTAGEM','SORTEANDO')
    and ($1::uuid is null or id=$1) and proxima_pedra_em<=clock_timestamp() order by id`,[sala??null]);
  let processadas=0;
  for(const {id} of devidas) {
    try {
      const processada=await transaction(async db=>{
        const {rows:[s]}=await db.query<Sala>(`select * from salas where id=$1 and status in ('CONTAGEM','SORTEANDO')
          and proxima_pedra_em<=clock_timestamp() for update skip locked`,[id]);
        if(!s) return false;
        const {rows:cartelas} = await db.query<Cartela>(`select * from cartelas where sala_id=$1
          and status_pagamento in ('PAGO','CORTESIA') order by numero_cota`,[s.id]);
        if(cartelas.length!==s.capacidade) throw new Error('Capacidade confirmada inconsistente');
        const {rows:[sorteio]}=await db.query<{segredo:string;legado:boolean}>(
          'select segredo,legado from sorteios_sala where sala_id=$1',[s.id]);
        const pedra = sorteio&&!sorteio.legado
          ? sortearDeterministico(s.id,sorteio.segredo,s.pedras_sorteadas)
          : sortear(s.pedras_sorteadas);
        if(pedra===null) throw new Error('Universo de pedras esgotado');
        const pedras = [...s.pedras_sorteadas,pedra];
        const {rows:anteriores} = await db.query<{cartela_id:string;valor_premio_centavos:number}>(
          'select cartela_id,valor_premio_centavos from ganhadores where sala_id=$1 order by posicao',[s.id]);
        const premiadas = new Set(anteriores.map(g=>g.cartela_id));
        let pos = anteriores.length;
        let total = anteriores.reduce((sum,g)=>sum+g.valor_premio_centavos,0);
        for(const c of cartelas) {
          if(pos>=s.premios_json.length) break;
          if(premiadas.has(c.id) || !venceu(c.numeros_cartela,pedras,s.modo_vitoria)) continue;
          const p = s.premios_json[pos++];
          total+=p.valor;
          if(total>s.teto_premio_centavos) throw new Error('Teto financeiro excedido');
          const {rows:[g]} = await db.query<{id:string}>(`insert into ganhadores(sala_id,cartela_id,usuario_id,posicao,
            valor_premio_centavos,cartela_bonus_ganha,pedra_vitoria,qtd_pedras_no_momento,status_pix_saida)
            values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`,
            [s.id,c.id,c.usuario_id,pos,p.valor,p.bonus,pedra,pedras.length,p.valor?'PENDENTE':'NAO_APLICAVEL']);
          await movimentar(db,c.usuario_id,p.bonus,'PREMIO_POSICAO',g.id);
          await auditoria(db,'PREMIO_REGISTRADO',s.id,{posicao:pos,cartela:c.id,pedra,valor:p.valor});
        }
        const acabou = pos===s.premios_json.length || pedras.length===75;
        await db.query(`update salas set status=$2,pedras_sorteadas=$3,iniciada_em=coalesce(iniciada_em,clock_timestamp()),
          encerrada_em=case when $2='ENCERRADA' then clock_timestamp() end,
          proxima_pedra_em=case when $2='SORTEANDO' then clock_timestamp()+intervalo_pedra_ms*interval '1 millisecond' end where id=$1`,
          [s.id,acabou?'ENCERRADA':'SORTEANDO',JSON.stringify(pedras)]);
        if(acabou) await db.query(`update sorteios_sala set revelado_em=coalesce(revelado_em,clock_timestamp())
          where sala_id=$1 and not legado`,[s.id]);
        await auditoria(db,'PEDRA_SORTEADA',s.id,{pedra,ordem:pedras.length,encerrada:acabou});
        return true;
      });
      if(processada) processadas++;
    } catch(error) {
      logEvento('error','tick_sala_falhou',{sala:id,...erroResumido(error)});
      if(sala) throw error;
    }
  }
  return processadas;
}

export async function salvarVideo(uid:string,id:string,video:string) {
  const result = await query(`update ganhadores set video_url_ou_nota=$3 where id=$1 and usuario_id=$2
    and not video_aprovado returning id`,[id,uid,video]);
  if(!result.rowCount) throw new Falha('Prêmio indisponível para depoimento.',409);
}

export async function aprovarVideo(db:PoolClient,id:string) {
  const {rows:[g]} = await db.query<{usuario_id:string;sala_id:string}>(`update ganhadores
    set video_aprovado=true,bonus_video_creditado=true where id=$1 and video_url_ou_nota is not null
    and not bonus_video_creditado returning usuario_id,sala_id`,[id]);
  if(!g) return;
  await movimentar(db,g.usuario_id,1,'VIDEO_DEPOIMENTO',id);
  await auditoria(db,'VIDEO_APROVADO',g.sala_id,{ganhador:id});
}

export async function alternarSala(db:PoolClient,id:string,acao:'pausar'|'retomar') {
  const s=await travarSala(db,id);
  if(acao==='pausar' && ['ABERTA','CONTAGEM','SORTEANDO'].includes(s.status)) {
    await db.query(`update salas set status_anterior=status,status='PAUSADA',proxima_pedra_em=null where id=$1`,[id]);
  } else if(acao==='retomar' && s.status==='PAUSADA' && s.status_anterior) {
    const {rows:[agenda]}=await db.query<{proxima_pedra_em:Date|null}>(`update salas set status=status_anterior,status_anterior=null,proxima_pedra_em=
      case status_anterior when 'CONTAGEM' then clock_timestamp()+$2::int*interval '1 second'
      when 'SORTEANDO' then clock_timestamp()+intervalo_pedra_ms*interval '1 millisecond' end where id=$1 returning proxima_pedra_em`,[id,s.contagem_segundos]);
    await programarRodada(id,agenda.proxima_pedra_em);
    await confirmarInicio(db,{...s,status:s.status_anterior});
  } else {
    throw new Falha('Transição indisponível para esta sala.',409);
  }
  await auditoria(db,acao==='pausar'?'SALA_PAUSADA':'SALA_RETOMADA',id,{});
}
