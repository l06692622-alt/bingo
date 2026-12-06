import {createClient} from '@supabase/supabase-js';
import {createHash, timingSafeEqual} from 'node:crypto';
import {Falha} from './db';

function igual(a: string, b: string) {
  const hash = (v: string) => createHash('sha256').update(v).digest();
  return timingSafeEqual(hash(a),hash(b));
}
export function exigirSegredo(req:Request, nome:'ADMIN_SECRET'|'CRON_SECRET') {
  const esperado = process.env[nome];
  if (!esperado || !igual(req.headers.get('authorization') ?? '', 'Bearer '+esperado))
    throw new Falha('Acesso negado.',401);
}
export async function usuario(req:Request, obrigatorio = true) {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (token) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Falha('Autenticação indisponível.',503);
    const client = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error} = await client.auth.getUser(token);
    if (!error && data.user) return data.user.id;
  }
  if (obrigatorio || token) throw new Falha('Entre na sua conta para continuar.',401);
  return null;
}
export async function usuarioObrigatorio(req:Request) {
  const uid = await usuario(req);
  if (!uid) throw new Falha('Entre na sua conta para continuar.',401);
  return uid;
}
