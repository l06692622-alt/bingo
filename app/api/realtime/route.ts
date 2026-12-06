import {createRealtime,rawSql} from '@neon/realtime/server';
import {endpoint} from '@/lib/http';
import {id} from '@/lib/validacao';
import {urlPostgres,valorEnv} from '@/lib/url-postgres';

export const GET=endpoint(async req=>{
  const url=process.env.NEON_REALTIME_URL;
  const secret=valorEnv(process.env.NEON_REALTIME_SECRET??'',/^(?:export\s+)?NEON_REALTIME_SECRET\s*=\s*/);
  const conexao=process.env.DATABASE_URL_POOLED||process.env.DATABASE_URL;
  if(!url||!secret||!conexao) return {disponivel:false} as const;

  const sala=new URL(req.url).searchParams.get('sala');
  const banco=urlPostgres(conexao);
  if(!banco) return {disponivel:false} as const;
  const db=decodeURIComponent(banco.pathname.slice(1));
  const sql='select coalesce(sum(revisao),0)::text as revisao from public.realtime_salas';
  const query=sala ? rawSql<{revisao:string}>(sql+' where sala_id=$1::uuid',[id.parse(sala)]) : rawSql<{revisao:string}>(sql);
  try{
    const realtime=createRealtime({secret,db});
    return {disponivel:true,url,query:await realtime.seal({query})} as const;
  }catch(error){
    if(!(error instanceof Error)||error.message!=='Invalid Realtime secret') throw error;
    console.warn('NEON_REALTIME_SECRET fora do formato esperado.');
    return {disponivel:false} as const;
  }
});
