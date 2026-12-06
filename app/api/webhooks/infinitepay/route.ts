import {endpoint,lerJson} from '@/lib/http';
import {limitar,origemIp} from '@/lib/limites';
import {confirmarEntrada} from '@/lib/lotes';
import {pagamento} from '@/lib/validacao';

export const POST=endpoint(async req=>{
  const dados=pagamento.parse(await lerJson(req,16384));
  await limitar('infinitepay-webhook',origemIp(req),240,60);
  return {status:await confirmarEntrada(dados,'WEBHOOK')};
});
