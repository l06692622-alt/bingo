import {exigirSegredo} from '@/lib/auth';
import {administrar,painel} from '@/lib/admin';
import {endpoint} from '@/lib/http';
import {adminAcao} from '@/lib/validacao';

export const GET=endpoint(async req=>{
  exigirSegredo(req,'ADMIN_SECRET');
  return painel();
});
export const POST=endpoint(async req=>{
  exigirSegredo(req,'ADMIN_SECRET');
  return administrar(adminAcao.parse(await req.json()));
});
