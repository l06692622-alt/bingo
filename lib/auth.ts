import {createHash,timingSafeEqual} from 'node:crypto';
import {Falha} from './db';
import {neonAuth} from './neon-auth';
import {buscarSessaoJogador} from './jogador-sessao';
import type {SessaoJogador} from './model';

function igual(a:string,b:string) {
  const hash=(v:string)=>createHash('sha256').update(v).digest();
  return timingSafeEqual(hash(a),hash(b));
}
export function segredoObrigatorio(nome:'ADMIN_SECRET'|'CRON_SECRET') {
  const esperado=process.env[nome];
  if(!esperado||esperado.length<32) throw new Falha(nome==='ADMIN_SECRET'?'Configure um segredo administrativo de pelo menos 32 caracteres.':'Configure um segredo do worker de pelo menos 32 caracteres.',503);
  return esperado;
}
export function exigirSegredo(req:Request,nome:'ADMIN_SECRET'|'CRON_SECRET') {
  const esperado=segredoObrigatorio(nome);
  if(!igual(req.headers.get('authorization')??'','Bearer '+esperado)) throw new Falha('Acesso negado.',401);
}
export function mesmaOrigem(req:Request) {
  const origem=req.headers.get('origin')??'';
  const destino=new URL(req.url);
  const host=req.headers.get('host')??destino.host;
  const protocolo=process.env.VERCEL==='1'?'https:':destino.protocol;
  if(origem!==protocolo+'//'+host || req.headers.get('sec-fetch-site')==='cross-site')
    throw new Falha('Origem da solicitação inválida.',403);
}
export async function identidadeJogador(req:Request,obrigatorio=false):Promise<SessaoJogador|null> {
  if(!req.headers.has('cookie')) return null;
  const local=await buscarSessaoJogador(req);
  if(local) return local;
  if(!process.env.NEON_AUTH_BASE_URL) return null;
  try {
    const {data,error}=await neonAuth().getSession();
    if(error&&error.status!==401&&error.status!==403)
      throw new Falha('Não foi possível verificar sua sessão. Tente novamente.',503);
    return data?.user?.id?{id:data.user.id,nome:data.user.name,tipo:'neon'}:null;
  } catch {
    if(obrigatorio) throw new Falha('Não foi possível verificar sua sessão. Tente novamente.',503);
    return null;
  }
}
export async function usuario(req:Request,obrigatorio=true) {
  if(req.method!=='GET') mesmaOrigem(req);
  const jogador=await identidadeJogador(req,obrigatorio);
  if(!jogador&&obrigatorio) throw new Falha('Entre na sua conta para continuar.',401);
  return jogador?.id??null;
}
export async function usuarioObrigatorio(req:Request) {
  const uid=await usuario(req);
  if(!uid) throw new Falha('Entre na sua conta para continuar.',401);
  return uid;
}
