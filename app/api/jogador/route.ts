import {identidadeJogador,mesmaOrigem} from '@/lib/auth';
import {endpoint,lerJson} from '@/lib/http';
import {abrirSessaoJogador,fecharSessaoJogador} from '@/lib/jogador-sessao';
import {limitar,origemIp} from '@/lib/limites';
import {entradaJogador} from '@/lib/validacao';

export const GET=endpoint(async req=>({jogador:await identidadeJogador(req)}));
export const POST=endpoint(async req=>{
  mesmaOrigem(req);
  await limitar('jogador-entrada',origemIp(req),30,60);
  return abrirSessaoJogador(req,entradaJogador.parse(await lerJson(req,4096)));
});
export const DELETE=endpoint(async req=>{
  mesmaOrigem(req);
  return fecharSessaoJogador(req);
});
