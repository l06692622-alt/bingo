import type {z} from 'zod';
import {Falha,query,transaction} from './db';
import {alternarSala,aprovarVideo,auditoria,encerrarSala,salasSql,travarSala} from './operacoes';
import {confirmarEntrada,confirmarEntradaManual} from './lotes';
import {checkoutAutomatico} from './checkout';
import {lerConfigRoleta} from './roleta';
import type {configSala,adminAcao} from './validacao';
import type {Admin,Sala,Financeiro,Pendente,PagamentoTardio} from './model';

export async function painel():Promise<Admin> {
  const [salas,financeiro,pendentes,ganhadores,tardios,roleta] = await Promise.all([
    query<Sala>(salasSql+' order by s.criado_em desc'),
    query<Financeiro>(`select id,bruto,premios,reembolsos,bruto-premios-reembolsos as saldo from
      (select s.id,coalesce((select sum(valor_centavos) from cartelas where sala_id=s.id and status_pagamento='PAGO'),0)::float8 bruto,
      coalesce((select sum(valor_premio_centavos) from ganhadores where sala_id=s.id),0)::float8 premios,
      coalesce((select sum(valor_centavos) from pagamentos_tardios where sala_id=s.id and origem='ENCERRAMENTO'
        and conciliado_em is not null),0)::float8 reembolsos from salas s) t`),
    query<Pendente>(`select id,sala_id,numero_cota,1 as quantidade,valor_centavos,expira_em,link_pagamento_ref is not null as tem_checkout
      from cartelas where pedido_id is null and status_pagamento='PENDENTE' and expira_em>now()
      union all select id,sala_id,null::int,quantidade_paga,valor_centavos,expira_em,link_pagamento_ref is not null
      from pedidos_cartelas where status='PENDENTE' and expira_em>now() order by expira_em`),
    query<Admin['ganhadores'][number]>(`select g.*,u.chave_pix,u.tipo_chave_pix,c.codigo_carimbo,c.numero_cota
      from ganhadores g join usuarios u on u.id=g.usuario_id join cartelas c on c.id=g.cartela_id order by g.criado_em desc`),
    query<PagamentoTardio>(`select id,sala_id,valor_centavos,transacao_ref,origem,comprovante_ref,conciliado_em
      from pagamentos_tardios order by conciliado_em nulls first,criado_em desc`),
    lerConfigRoleta(),
  ]);
  return {salas:salas.rows,financeiro:financeiro.rows,pendentes:pendentes.rows,ganhadores:ganhadores.rows,tardios:tardios.rows,checkoutAutomatico:checkoutAutomatico(),roleta};
}

const campos = ['titulo','codigo_grupo','capacidade','valor_cartela_centavos','modo_vitoria','intervalo_pedra_ms',
  'contagem_segundos','reserva_segundos','teto_premio_centavos','premios_json'] as const;

export async function administrar(a:z.infer<typeof adminAcao>) {
  if(a.acao==='confirmar') return confirmarEntrada(a.pagamento,'ADMIN');
  if(a.acao==='confirmar-manual') return confirmarEntradaManual(a.id,a.valor,a.referencia);
  return transaction(async db=>{
    switch(a.acao) {
      case 'configurar-roleta':
        await db.query('update roleta_config set ativa=$1,premios=$2 where id=1',[a.config.ativa,JSON.stringify(a.config.premios)]);
        await auditoria(db,'ROLETA_CONFIGURADA',null,a.config);
        return;
      case 'salvar':
      case 'clonar': {
        const sala:z.infer<typeof configSala> = a.acao==='clonar' ? await travarSala(db,a.id) : a.sala;
        const valores = campos.map(k=>k==='premios_json'?JSON.stringify(sala[k]):sala[k]);
        const parametros = campos.map((_,i)=>'$'+(i+1));
        if(a.acao==='salvar' && a.id) {
          const anterior=await travarSala(db,a.id);
          const cartelas=await db.query('select 1 from cartelas where sala_id=$1 limit 1',[a.id]);
          if(anterior.status==='ENCERRADA') throw new Falha('Esta rodada já foi encerrada.',409);
          const bloqueada = !['ABERTA','PAUSADA'].includes(anterior.status) || anterior.status_anterior==='SORTEANDO'
            || anterior.status_anterior==='CONTAGEM' || Boolean(cartelas.rowCount);
          if(bloqueada) {
            const mudouRegras=campos.slice(2).some(k=>k!=='premios_json' && anterior[k]!==sala[k])
              || anterior.premios_json.length!==sala.premios_json.length
              || anterior.premios_json.some((p,i)=>p.valor!==sala.premios_json[i]?.valor||p.bonus!==sala.premios_json[i]?.bonus);
            if(mudouRegras) throw new Falha('Durante a rodada ou após a primeira reserva, somente o título e o grupo podem ser editados.',409);
            await db.query('update salas set titulo=$2,codigo_grupo=$3 where id=$1',[a.id,sala.titulo,sala.codigo_grupo]);
            await auditoria(db,'SALA_EDITADA',a.id,{titulo:sala.titulo,codigo_grupo:sala.codigo_grupo});
            return a.id;
          }
          await db.query('update salas set '+campos.map((k,i)=>k+'='+parametros[i]).join(',')+' where id=$'+(campos.length+1),[...valores,a.id]);
          await auditoria(db,'SALA_EDITADA',a.id,{configuracao:a.sala});
          return a.id;
        }
        if(a.acao==='clonar') valores[0]=sala.titulo.slice(0,112)+' (cópia)';
        const {rows:[nova]}=await db.query<{id:string}>('insert into salas('+campos.join(',')+') values('+parametros.join(',')+') returning id',valores);
        await auditoria(db,a.acao==='clonar'?'SALA_CLONADA':'SALA_CRIADA',nova.id,{origem:a.id??null});
        return nova.id;
      }
      case 'pausar':
      case 'retomar':
        return alternarSala(db,a.id,a.acao);
      case 'encerrar':
        return encerrarSala(db,a.id);
      case 'aprovar-video':
        return aprovarVideo(db,a.id);
      case 'reembolso-confirmado': {
        const {rows:[r]}=await db.query<{sala_id:string;id:string}>(`update pagamentos_tardios set
          conciliado_em=clock_timestamp(),comprovante_ref=$2 where transacao_ref=$1 and conciliado_em is null
          returning sala_id,id`,[a.transacao,a.comprovante]);
        if(!r) throw new Falha('Este pagamento não está pendente de reembolso.',409);
        await auditoria(db,'REEMBOLSO_CONFIRMADO',r.sala_id,{pedido:r.id,transacao:a.transacao});
        return;
      }
      case 'premio-pago': {
        const {rows:[g]}=await db.query<{sala_id:string}>(`update ganhadores set status_pix_saida='PAGO',
          comprovante_ref=$2 where id=$1 and status_pix_saida in ('PENDENTE','FALHA') returning sala_id`,[a.id,a.comprovante]);
        if(!g) throw new Falha('Prêmio indisponível para baixa.',409);
        await auditoria(db,'PIX_SAIDA_PAGO',g.sala_id,{ganhador:a.id});
      }
    }
  });
}
