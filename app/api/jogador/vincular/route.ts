import {identidadesJogador,mesmaOrigem} from '@/lib/auth';
import {vincularContas} from '@/lib/conta';
import {Falha} from '@/lib/db';
import {endpoint} from '@/lib/http';
import {limitar} from '@/lib/limites';

export const POST=endpoint(async req=>{
  mesmaOrigem(req);
  const {jogador,navegador}=await identidadesJogador(req);
  if(!jogador||jogador.tipo!=='neon')
    throw new Falha('Entre com o e-mail verificado para vincular a conta deste navegador.',401);
  if(!navegador)
    throw new Falha('Nenhuma conta deste navegador foi encontrada para vincular.',409);
  await limitar('vincular-contas',jogador.id,5,60);
  const resultado=await vincularContas(navegador.id,jogador.id,jogador.nome);
  return {jogador,vinculada:resultado.vinculada};
});
