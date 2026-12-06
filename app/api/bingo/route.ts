import {z} from 'zod';
import {mesmaOrigem,usuario,usuarioObrigatorio} from '@/lib/auth';
import {query} from '@/lib/db';
import {endpoint,lerJson} from '@/lib/http';
import {limitar,origemIp} from '@/lib/limites';
import {checkoutAutomatico} from '@/lib/checkout';
import type {Sala} from '@/lib/model';
import {checkout,confirmarPagamento,detalhe,reservar,salasSql,salvarPerfil,salvarVideo} from '@/lib/operacoes';
import {id,pagamento,perfil,reserva,video} from '@/lib/validacao';

export const GET=endpoint(async req=>{
  const params=new URL(req.url).searchParams;
  const sala=params.get('sala');
  if(sala) return detalhe(id.parse(sala),await usuario(req,false));
  const filtro=params.get('mural') ? "s.status='ENCERRADA'" : "s.status in ('ABERTA','CONTAGEM','SORTEANDO')";
  return (await query<Sala>(salasSql+' where '+filtro+' order by s.criado_em desc')).rows;
});

const acao=z.discriminatedUnion('acao',[
  z.object({acao:z.literal('perfil'),dados:perfil}),
  z.object({acao:z.literal('reserva'),dados:reserva}),
  z.object({acao:z.literal('checkout'),id}),
  z.object({acao:z.literal('video'),dados:video}),
  z.object({acao:z.literal('pagamento'),dados:pagamento}),
]);

export const POST=endpoint(async req=>{
  mesmaOrigem(req);
  await limitar('escrita-ip',origemIp(req),150,60);
  const uid=await usuarioObrigatorio(req);
  const a=acao.parse(await lerJson(req,8192));
  await limitar('bingo-'+a.acao,uid,a.acao==='reserva'?8:12,60);
  switch(a.acao) {
    case 'perfil': return salvarPerfil(uid,a.dados);
    case 'reserva': return {...await reservar(uid,a.dados),checkoutAutomatico:checkoutAutomatico()};
    case 'checkout': return {url:await checkout(uid,a.id)};
    case 'video': return salvarVideo(uid,a.dados.id,a.dados.video);
    case 'pagamento': return {status:await confirmarPagamento(a.dados,'CLIENTE',uid)};
  }
});
