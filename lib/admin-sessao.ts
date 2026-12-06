import {createHmac,randomBytes} from 'node:crypto';
import {NextResponse} from 'next/server';
import {exigirSegredo,mesmaOrigem,segredoObrigatorio} from './auth';
import {Falha,query} from './db';

const duracao=1800;
const formato=/^[A-Za-z0-9_-]{43}$/;
const seguro=process.env.NODE_ENV==='production';
const nome=seguro?'__Host-bingo_admin':'bingo_admin';
const opcoes={path:'/',httpOnly:true,secure:seguro,sameSite:'strict' as const};

function cookie(req:Request) {
  return req.headers.get('cookie')?.split(';').map(item=>item.trim()).find(item=>item.startsWith(nome+'='))?.slice(nome.length+1);
}

function assinatura(token:string) {
  return createHmac('sha256',segredoObrigatorio('ADMIN_SECRET')).update('bingo-admin:'+token).digest('hex');
}

export async function abrirSessaoAdmin(req:Request) {
  exigirSegredo(req,'ADMIN_SECRET');
  const token=randomBytes(32).toString('base64url');
  const anterior=cookie(req);
  if(anterior&&formato.test(anterior)) await query('delete from public.admin_sessoes where assinatura=$1',[assinatura(anterior)]);
  await query(`insert into public.admin_sessoes(assinatura,expira_em)
    values($1,clock_timestamp()+$2::int*interval '1 second')`,[assinatura(token),duracao]);
  const response=NextResponse.json({ok:true});
  response.cookies.set(nome,token,{...opcoes,maxAge:duracao});
  return response;
}

export async function exigirAdmin(req:Request) {
  if(req.headers.has('authorization')) return exigirSegredo(req,'ADMIN_SECRET');
  const token=cookie(req);
  if(!token||!formato.test(token)) throw new Falha('Entre para acessar o painel.',401);
  if(req.method!=='GET') mesmaOrigem(req);
  const registro=await query('select 1 from public.admin_sessoes where assinatura=$1 and expira_em>clock_timestamp()',[assinatura(token)]);
  if(!registro.rowCount) throw new Falha('Sua sessão administrativa expirou. Entre novamente.',401);
}

export async function fecharSessaoAdmin(req:Request) {
  mesmaOrigem(req);
  const token=cookie(req);
  if(token&&formato.test(token)) await query('delete from public.admin_sessoes where assinatura=$1',[assinatura(token)]);
  const response=NextResponse.json({ok:true});
  response.cookies.set(nome,'',{...opcoes,maxAge:0});
  return response;
}
