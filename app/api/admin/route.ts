import {exigirAdmin} from '@/lib/admin-sessao';
import {administrar,painel} from '@/lib/admin';
import {endpoint,lerJson} from '@/lib/http';
import {adminAcao} from '@/lib/validacao';

export const GET=endpoint(async req=>{
  await exigirAdmin(req);
  return painel();
});
export const POST=endpoint(async req=>{
  await exigirAdmin(req);
  return administrar(adminAcao.parse(await lerJson(req)));
});
