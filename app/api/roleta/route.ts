import {mesmaOrigem,usuarioObrigatorio} from '@/lib/auth';
import {endpoint} from '@/lib/http';
import {limitar,origemIp} from '@/lib/limites';
import {estadoRoleta,girarRoleta} from '@/lib/roleta';

export const GET=endpoint(async req=>estadoRoleta(await usuarioObrigatorio(req)));
export const POST=endpoint(async req=>{
  mesmaOrigem(req);
  await limitar('roleta-ip',origemIp(req),45,60);
  const uid=await usuarioObrigatorio(req);
  await limitar('roleta-giro',uid,6,60);
  return girarRoleta(uid);
});
