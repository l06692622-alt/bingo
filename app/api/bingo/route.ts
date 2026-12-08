import {z} from 'zod';
import {mesmaOrigem,usuario,usuarioObrigatorio} from '@/lib/auth';
import {query} from '@/lib/db';
import {endpoint,lerJson} from '@/lib/http';
import {limitar,origemIp} from '@/lib/limites';
import {checkoutAutomatico} from '@/lib/checkout';
import type {Sala} from '@/lib/model';
import {detalhe,reservar,salasSql,salvarPerfil,salvarVideo} from '@/lib/operacoes';
import {checkoutEntrada,confirmarEntrada,cotarLote,estadoPedido,reservarLote} from '@/lib/lotes';
import {paginaDeCartelas} from '@/lib/catalogo-cartelas';
import {cotacaoLote,id,pagamento,perfil,reserva,reservaLote,video} from '@/lib/validacao';

export const GET=endpoint(async req=>{
  const params=new URL(req.url).searchParams;
  const pedido=params.get('pedido');
  if(pedido){
    const uid=await usuarioObrigatorio(req);
    await limitar('pedido-status',uid,90,60);
    return estadoPedido(uid,id.parse(pedido));
  }
  const previa=params.get('previa');
  if(previa){
    await limitar('previa-ip',origemIp(req),90,60);
    return paginaDeCartelas(id.parse(previa),z.coerce.number().int().min(0).max(40000000).parse(params.get('pagina')??0));
  }
  const sala=params.get('sala');
  if(sala) return detalhe(id.parse(sala),await usuario(req,false));
  const filtro=params.get('mural') ? "s.status='ENCERRADA'" : "s.status in ('ABERTA','CONTAGEM','SORTEANDO')";
  return (await query<Sala>(salasSql+' where '+filtro+' order by s.criado_em desc')).rows;
});

const acao=z.discriminatedUnion('acao',[
  z.object({acao:z.literal('perfil'),dados:perfil}),
  z.object({acao:z.literal('reserva'),dados:reserva}),
  z.strictObject({acao:z.literal('cotacao'),dados:cotacaoLote}),
  z.strictObject({acao:z.literal('lote'),dados:reservaLote}),
  z.object({acao:z.literal('checkout'),id}),
  z.object({acao:z.literal('video'),dados:video}),
  z.object({acao:z.literal('pagamento'),dados:pagamento}),
]);

export const POST=endpoint(async req=>{
  mesmaOrigem(req);
  await limitar('escrita-ip',origemIp(req),150,60);
  const uid=await usuarioObrigatorio(req);
  const a=acao.parse(await lerJson(req,8192));
  const reservaNova=a.acao==='reserva'||a.acao==='lote';
  await limitar('bingo-'+(reservaNova?'reserva':a.acao),uid,reservaNova?8:a.acao==='cotacao'?40:12,60);
  switch(a.acao) {
    case 'perfil': return salvarPerfil(uid,a.dados);
    case 'reserva': return {...await reservar(uid,a.dados),checkoutAutomatico:checkoutAutomatico()};
    case 'lote': return reservarLote(uid,a.dados);
    case 'cotacao': return cotarLote(uid,a.dados);
    case 'checkout': return {url:await checkoutEntrada(uid,a.id)};
    case 'video': return salvarVideo(uid,a.dados.id,a.dados.video);
    case 'pagamento': return {status:await confirmarEntrada(a.dados,'CLIENTE',uid)};
  }
});
