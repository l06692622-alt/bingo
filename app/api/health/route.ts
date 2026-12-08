import {Falha,query} from '@/lib/db';
import {endpoint} from '@/lib/http';

export const GET=endpoint(async()=>{
  const {rows:[banco]}=await query<{ok:boolean}>(`select
    to_regclass('public.sorteios_sala') is not null
    and to_regclass('public.agendamentos_workflow') is not null as ok`);
  if(!banco?.ok) throw new Falha('Há uma migração pendente no banco.',503);
  return {ok:true,versao:process.env.VERCEL_GIT_COMMIT_SHA??null,agora:new Date().toISOString()};
});
