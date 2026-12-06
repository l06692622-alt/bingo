import {exigirAdmin} from '@/lib/admin-sessao';
import {administrar,painel} from '@/lib/admin';
import {endpoint,lerJson} from '@/lib/http';
import {adminAcao} from '@/lib/validacao';
import {limitar,origemIp} from '@/lib/limites';

export const GET=endpoint(async req=>{
  await exigirAdmin(req);
  return painel();
});
export const POST=endpoint(async req=>{
  await exigirAdmin(req);
  await limitar('admin-escrita-ip',origemIp(req),60,60);
  return administrar(adminAcao.parse(await lerJson(req)));
});
