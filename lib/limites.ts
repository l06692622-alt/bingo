import {createHash} from 'node:crypto';
import {isIP} from 'node:net';
import {Falha,query} from './db';

function primeiroIp(valor:string|null) {
  const primeiro=valor?.split(',')[0]?.trim();
  return primeiro&&isIP(primeiro)?primeiro:null;
}

export function origemIp(req:Request) {
  const candidatos=process.env.VERCEL==='1'
    ?[req.headers.get('x-vercel-forwarded-for'),req.headers.get('x-real-ip')]
    :process.env.TRUST_PROXY==='1'
      ?[req.headers.get('x-real-ip'),req.headers.get('x-forwarded-for')]
      :[];
  for(const candidato of candidatos){
    const ip=primeiroIp(candidato);
    if(ip) return ip;
  }
  // Sem um proxy confiável não há como distinguir um IP encaminhado de um
  // cabeçalho forjado. O balde local é compartilhado, mas não pode ser burlado.
  return 'local';
}

export async function limitar(escopo:string,identidade:string,maximo:number,segundos:number) {
  const hash=createHash('sha256').update(identidade).digest('hex');
  const {rows:[r]}=await query<{tentativas:number;aguarde:number}>(`
    insert into public.limites_requisicao as l(escopo,identidade,tentativas,expira_em)
    values($1,$2,1,statement_timestamp()+$4::int*interval '1 second')
    on conflict(escopo,identidade) do update set
      tentativas=case when l.expira_em<=statement_timestamp() then 1 else least(l.tentativas+1,$3::int+1) end,
      expira_em=case when l.expira_em<=statement_timestamp() then excluded.expira_em else l.expira_em end
    returning tentativas,greatest(1,ceil(extract(epoch from expira_em-statement_timestamp()))::int) as aguarde
  `,[escopo,hash,maximo,segundos]);
  if(r.tentativas>maximo) throw new Falha('Muitas tentativas. Aguarde antes de tentar novamente.',429,{'Retry-After':String(r.aguarde)});
}

export async function limparRegistrosExpirados() {
  await query('delete from public.limites_requisicao where expira_em<=now()');
  await query('delete from public.admin_sessoes where expira_em<=now()');
  await query('delete from public.jogador_sessoes where expira_em<=now()');
}
