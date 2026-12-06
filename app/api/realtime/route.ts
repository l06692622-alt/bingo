import {createRealtime,rawSql} from '@neon/realtime/server';
import {endpoint} from '@/lib/http';
import {id} from '@/lib/validacao';
import {urlPostgres} from '@/lib/url-postgres';

export const GET=endpoint(async req=>{
  const url=process.env.NEON_REALTIME_URL;
  const secret=process.env.NEON_REALTIME_SECRET;
  const conexao=process.env.DATABASE_URL_POOLED||process.env.DATABASE_URL;
  if(!url||!secret||!conexao) return {disponivel:false} as const;

  const sala=new URL(req.url).searchParams.get('sala');
  const banco=urlPostgres(conexao);
  if(!banco) return {disponivel:false} as const;
  const db=decodeURIComponent(banco.pathname.slice(1));
  const realtime=createRealtime({secret,db});
  const sql='select coalesce(sum(revisao),0)::text as revisao from public.atualizacoes';
  const query=sala ? rawSql<{revisao:string}>(sql+' where sala_id=$1::uuid',[id.parse(sala)]) : rawSql<{revisao:string}>(sql);
  return {disponivel:true,url,query:await realtime.seal({query})} as const;
});
