import type {PoolClient} from 'pg';
import type {z} from 'zod';
import {Falha,query,transaction} from './db';
import {garantirModelos} from './catalogo-cartelas';
import {checkoutAutomatico,conferirPagamento,criarCheckout,verificarPagamentoProvedor} from './checkout';
import {agendarExpiracaoPedido} from './agendamentos';
import {auditoria,checkout,confirmarInicio,confirmarPagamento,confirmarPagamentoManual,expirarSala,movimentar,travarSala} from './operacoes';
import {precificarLote} from './precificacao-lote';
import {beneficioNaReserva} from './roleta';
import type {Sala} from './model';
import type {cotacaoLote,reservaLote,pagamento} from './validacao';

type Entrada=z.infer<typeof cotacaoLote>;
type Pedido={id:string;sala_id:string;usuario_id:string;valor_centavos:number;quantidade_paga:number;status:string;
  expira_em:string|null;link_pagamento_ref:string|null;transacao_ref:string|null;vigente:boolean};

async function calcular(db:PoolClient,sala:Sala,uid:string,input:Entrada){
  if(sala.status!=='ABERTA'||input.cotas.some(cota=>cota>sala.capacidade))
    throw new Falha('A sala ou a seleção está indisponível.',409);
  const {rows:[perfil]}=await db.query<{creditos_cartela:number}>('select creditos_cartela from usuarios where id=$1 for update',[uid]);
  if(!perfil) throw new Falha('Preencha o perfil antes de reservar.',409);
  const ocupadas=await db.query(`select 1 from cartelas where sala_id=$1 and numero_cota=any($2::int[])
    and (status_pagamento<>'PENDENTE' or expira_em>clock_timestamp()) limit 1`,[sala.id,input.cotas]);
  if(ocupadas.rowCount) throw new Falha('Uma das cotas já está ocupada. Atualize sua seleção.',409);
  const beneficio=sala.valor_cartela_centavos>0?await beneficioNaReserva(db,uid,sala.valor_cartela_centavos):undefined;
  return {beneficio,cotacao:precificarLote(input.cotas,sala.valor_cartela_centavos,input.credito?perfil.creditos_cartela:0,beneficio)};
}

export async function cotarLote(uid:string,input:Entrada){
  return transaction(async db=>(await calcular(db,await travarSala(db,input.sala),uid,input)).cotacao);
}

export async function reservarLote(uid:string,input:z.infer<typeof reservaLote>){
  return transaction(async db=>{
    const sala=await travarSala(db,input.sala);
    await expirarSala(db,sala.id);
    const {rows:[anterior]}=await db.query<Pedido>(
      "select * from pedidos_cartelas where usuario_id=$1 and chave=$2 and status<>'EXPIRADO'",[uid,input.chave]);
    if(anterior){
      if(anterior.sala_id!==sala.id) throw new Falha('O pedido anterior não está disponível.',409);
      return {id:anterior.id,total:anterior.valor_centavos,status:anterior.status,checkoutAutomatico:checkoutAutomatico()};
    }
    const {cotacao,beneficio}=await calcular(db,sala,uid,input);
    if(cotacao.total!==input.total) throw new Falha('O valor mudou. Confira o novo total antes de confirmar.',409);
    if(cotacao.total>999999999||(cotacao.total>0&&cotacao.total<100)) throw new Falha('O total pago deve ser de pelo menos R$ 1,00.',409);
    if(cotacao.total>0&&!checkoutAutomatico()) throw new Falha('Pagamento Pix indisponível nesta sala.',503);
    const pagas=cotacao.itens.filter(i=>i.valor>0).length;
    const status=pagas?'PENDENTE':'CORTESIA';
    const {rows:[pedido]}=await db.query<Pedido>(`insert into pedidos_cartelas(sala_id,usuario_id,chave,quantidade,quantidade_paga,
      valor_centavos,status,expira_em) values($1,$2,$3,$4,$5,$6,$7,
      case when $5>0 then date_trunc('milliseconds',clock_timestamp())+$8::int*interval '1 second' end)
      returning id,expira_em`,[sala.id,uid,input.chave,input.cotas.length,pagas,cotacao.total,status,sala.reserva_segundos]);
    const modelos=await garantirModelos(db,sala.id,cotacao.itens.map(i=>i.cota));
    for(const [index,item] of cotacao.itens.entries()){
      const modelo=modelos[index];
      const {rows:[cartela]}=await db.query<{id:string}>(`insert into cartelas(sala_id,usuario_id,numero_cota,numeros_cartela,
        assinatura_hash,codigo_carimbo,status_pagamento,valor_centavos,expira_em,pago_em,pedido_id)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,case when $7='CORTESIA' then clock_timestamp() end,$10) returning id`,
      [sala.id,uid,item.cota,JSON.stringify(modelo.numeros_cartela),modelo.assinatura_hash,modelo.codigo_carimbo,
        item.valor?'PENDENTE':'CORTESIA',item.valor,item.valor?pedido.expira_em:null,pedido.id]);
      if(!cartela) throw new Falha('A seleção mudou. Nenhuma cota foi reservada.',409);
      if(item.credito) await movimentar(db,uid,-1,'RESGATE_CARTELA',cartela.id);
      if(item.roleta&&beneficio) await db.query('update roleta_giros set cartela_resgatada_id=$2 where id=$1',[beneficio.id,cartela.id]);
    }
    await auditoria(db,'PEDIDO_CARTELAS_RESERVADO',sala.id,{pedido:pedido.id,cotas:input.cotas,total:cotacao.total,aceite:true});
    if(pedido.expira_em) await agendarExpiracaoPedido(sala.id,pedido.id,new Date(pedido.expira_em));
    if(!pagas) await confirmarInicio(db,sala);
    return {id:pedido.id,total:cotacao.total,status,checkoutAutomatico:checkoutAutomatico()};
  });
}

async function lerPedido(id:string){
  return (await query<Pedido>('select * from pedidos_cartelas where id=$1',[id])).rows[0];
}

export async function estadoPedido(uid:string,id:string){
  const ler=async()=>(await query<Pick<Pedido,'id'|'sala_id'|'status'|'expira_em'|'valor_centavos'|'vigente'> & {agora:string;conciliacao:boolean}>(`
    select p.id,p.sala_id,p.status,p.expira_em,p.valor_centavos,p.expira_em>clock_timestamp() as vigente,clock_timestamp() as agora,
      exists(select 1 from pagamentos_tardios t where t.id=p.id and t.conciliado_em is null) as conciliacao
    from pedidos_cartelas p where p.id=$1 and p.usuario_id=$2`,[id,uid])).rows[0];
  let pedido=await ler();
  if(!pedido) throw new Falha('Pedido não encontrado.',404);
  if(pedido.status==='PENDENTE'&&!pedido.vigente){
    const sala=pedido.sala_id;
    await transaction(async db=>{await travarSala(db,sala);await expirarSala(db,sala);});
    pedido=await ler();
  }
  return {...pedido,status:pedido.conciliacao&&pedido.status!=='PAGO'?'CONCILIACAO':pedido.status};
}

export async function checkoutEntrada(uid:string,id:string){
  if(!await lerPedido(id)) return checkout(uid,id);
  const {rows:[pedido]}=await query<Pedido>(`select *,expira_em>clock_timestamp() as vigente
    from pedidos_cartelas where id=$1 and usuario_id=$2`,[id,uid]);
  if(!pedido||!pedido.vigente||pedido.status!=='PENDENTE') throw new Falha('Reserva pendente indisponível.',409);
  if(pedido.link_pagamento_ref) return pedido.link_pagamento_ref;
  const itensSql=`select 'Cartela Bingo da Sorte' as description,
    valor_centavos as price,count(*)::int as quantity from cartelas where pedido_id=$1 and status_pagamento='PENDENTE'
    group by valor_centavos order by valor_centavos`;
  const {rows:iniciais}=await query<{description:string;price:number;quantity:number}>(itensSql,[id]);
  if(iniciais.reduce((total,i)=>total+i.price*i.quantity,0)!==pedido.valor_centavos)
    throw new Falha('O pedido mudou. Atualize a sala.',409);
  // A chamada ao provedor acontece fora da transação: nenhum lock de sala ou
  // de pedido fica preso esperando a rede.
  const link=await criarCheckout(pedido,iniciais,true);
  return transaction(async db=>{
    const {rows:[atual]}=await db.query<Pedido>(`select *,expira_em>clock_timestamp() as vigente
      from pedidos_cartelas where id=$1 and usuario_id=$2 for update`,[id,uid]);
    if(!atual||!atual.vigente||atual.status!=='PENDENTE') throw new Falha('A reserva expirou.',409);
    if(atual.link_pagamento_ref) return atual.link_pagamento_ref;
    const {rows:atuais}=await db.query<{description:string;price:number;quantity:number}>(itensSql,[id]);
    if(atuais.reduce((total,i)=>total+i.price*i.quantity,0)!==atual.valor_centavos)
      throw new Falha('O pedido mudou. Atualize a sala.',409);
    await db.query('update pedidos_cartelas set link_pagamento_ref=$2 where id=$1',[id,link]);
    return link;
  });
}

async function confirmarLote(pedido:Pedido,pagamento:Awaited<ReturnType<typeof verificarPagamentoProvedor>>,referencia:string,origem:string){
  const conferencia=conferirPagamento(pagamento,pedido.valor_centavos);
  const valor=conferencia.valor;
  return transaction(async db=>{
    const sala=await travarSala(db,pedido.sala_id);
    await expirarSala(db,sala.id);
    const {rows:[atual]}=await db.query<Pedido>(`select *,expira_em>clock_timestamp() as vigente
      from pedidos_cartelas where id=$1 for update`,[pedido.id]);
    if(!atual) throw new Falha('Pedido não encontrado.',404);
    if(atual.status==='PAGO'&&atual.transacao_ref===referencia) return 'PAGO';
    if(!conferencia.ok||!atual.vigente||atual.status!=='PENDENTE'||!['ABERTA','PAUSADA'].includes(sala.status)){
      const expirado=atual.status==='EXPIRADO'||(atual.status==='PENDENTE'&&!atual.vigente);
      if(expirado&&atual.status==='PENDENTE') await expirarSala(db,sala.id);
      if(valor>0) await db.query(`insert into pagamentos_tardios(id,sala_id,valor_centavos,transacao_ref)
        values($1,$2,$3,$4) on conflict(transacao_ref) do nothing`,[pedido.id,sala.id,valor,referencia]);
      await auditoria(db,'PAGAMENTO_PARA_CONCILIAR',sala.id,{pedido:pedido.id,origem,
        motivo:conferencia.ok?'RESERVA_INDISPONIVEL':conferencia.motivo,valor});
      return expirado?'EXPIRADO':'CONCILIACAO';
    }
    const {rowCount}=await db.query(`update cartelas set status_pagamento='PAGO',pago_em=statement_timestamp()
      where pedido_id=$1 and status_pagamento='PENDENTE'`,[pedido.id]);
    if(rowCount!==atual.quantidade_paga) throw new Falha('O pedido expirou durante a confirmação.',409);
    await db.query("update pedidos_cartelas set status='PAGO',transacao_ref=$2 where id=$1",[pedido.id,referencia]);
    await auditoria(db,'PAGAMENTO_CONFIRMADO',sala.id,{pedido:pedido.id,origem,valor});
    await confirmarInicio(db,sala);
    return 'PAGO';
  });
}

export async function confirmarEntrada(p:z.infer<typeof pagamento>,origem:'WEBHOOK'|'ADMIN'|'CLIENTE',uid?:string){
  const pedido=await lerPedido(p.order_nsu);
  if(!pedido) return confirmarPagamento(p,origem,uid);
  if((uid&&pedido.usuario_id!==uid)||pedido.valor_centavos<=0) throw new Falha('Pedido não encontrado.',404);
  if(pedido.status==='PAGO'&&pedido.transacao_ref===p.transaction_nsu) return 'PAGO';
  return confirmarLote(pedido,await verificarPagamentoProvedor(p),p.transaction_nsu,origem);
}

export async function confirmarEntradaManual(id:string,valor:number,referencia:string){
  const pedido=await lerPedido(id);
  if(!pedido) return confirmarPagamentoManual(id,valor,referencia);
  if(pedido.status==='PAGO') return 'PAGO';
  if(pedido.status!=='PENDENTE'||pedido.valor_centavos!==valor||valor<=0)
    throw new Falha('O valor ou o estado do pedido não permite confirmação manual.',409);
  const transacao='MANUAL:'+referencia.trim().toUpperCase();
  return transaction(async db=>{
    const sala=await travarSala(db,pedido.sala_id);
    await expirarSala(db,sala.id);
    const {rows:[atual]}=await db.query<Pedido>(`select *,expira_em>clock_timestamp() as vigente
      from pedidos_cartelas where id=$1 for update`,[pedido.id]);
    if(!atual) throw new Falha('Pedido não encontrado.',404);
    if(atual.status==='PAGO') return 'PAGO';
    if(atual.status!=='PENDENTE'||!atual.vigente||!['ABERTA','PAUSADA'].includes(sala.status))
      throw new Falha('A reserva não está mais disponível para confirmação manual.',409);
    const {rowCount}=await db.query(`update cartelas set status_pagamento='PAGO',pago_em=clock_timestamp()
      where pedido_id=$1 and status_pagamento='PENDENTE'`,[pedido.id]);
    if(rowCount!==atual.quantidade_paga) throw new Falha('A reserva mudou durante a confirmação.',409);
    await db.query("update pedidos_cartelas set status='PAGO',transacao_ref=$2 where id=$1",[pedido.id,transacao]);
    await auditoria(db,'PAGAMENTO_MANUAL_CONFIRMADO',sala.id,{pedido:pedido.id,valor,referencia});
    await confirmarInicio(db,sala);
    return 'PAGO';
  });
}
