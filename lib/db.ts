import {AsyncLocalStorage} from 'node:async_hooks';
import {Pool, type PoolClient} from 'pg';
import {attachDatabasePool} from '@vercel/functions';
import {urlPostgres} from './url-postgres';
import {erroResumido,logEvento} from './log';

let pool: Pool | undefined;
const efeitosPosCommit=new AsyncLocalStorage<Array<()=>Promise<void>>>();

function inteiroEnv(nome:string,padrao:number,minimo:number,maximo:number) {
  const valor=Number(process.env[nome]);
  return Number.isInteger(valor)&&valor>=minimo&&valor<=maximo?valor:padrao;
}

function database() {
  if (pool) return pool;
  const configuracao = process.env.DATABASE_URL_POOLED?.trim() || process.env.DATABASE_URL?.trim();
  if (!configuracao) throw new Falha('Banco indisponível. A conexão ainda precisa ser configurada.',503);
  const url=urlPostgres(configuracao);
  if(!url) {
    console.error('Configuração PostgreSQL inválida: a variável precisa conter uma URL postgres ou postgresql.');
    throw new Falha('Banco indisponível. A URL de conexão está em formato inválido.',503);
  }
  pool = new Pool({
    connectionString:url.href,
    enableChannelBinding:true,
    application_name:'bingo-da-sorte',
    max:inteiroEnv('DB_POOL_MAX',5,1,20),
    connectionTimeoutMillis:inteiroEnv('DB_CONNECTION_TIMEOUT_MS',8000,1000,60000),
    idleTimeoutMillis:inteiroEnv('DB_IDLE_TIMEOUT_MS',5000,1000,60000),
    statement_timeout:inteiroEnv('DB_STATEMENT_TIMEOUT_MS',15000,1000,120000),
    query_timeout:inteiroEnv('DB_QUERY_TIMEOUT_MS',20000,1000,120000),
    lock_timeout:inteiroEnv('DB_LOCK_TIMEOUT_MS',5000,250,60000),
    idle_in_transaction_session_timeout:inteiroEnv('DB_IDLE_TX_TIMEOUT_MS',20000,1000,120000),
  });
  pool.on('error',error=>logEvento('error','postgres_conexao_ociosa_encerrada',erroResumido(error)));
  if(process.env.VERCEL==='1') attachDatabasePool(pool);
  return pool;
}

export function query<T>(sql: string, params: unknown[] = []) {
  return database().query<T & Record<string, unknown>>(sql, params);
}

export async function transaction<T>(work: (db: PoolClient) => Promise<T>) {
  const db = await database().connect();
  const efeitos:Array<()=>Promise<void>>=[];
  let descartar = false;
  let result:T;
  try {
    await db.query('BEGIN');
    result=await efeitosPosCommit.run(efeitos,()=>work(db));
    await db.query('COMMIT');
  } catch (err) {
    try { await db.query('ROLLBACK'); }
    catch { descartar = true; }
    throw err;
  } finally {
    db.release(descartar);
  }
  for(const efeito of efeitos) {
    try { await efeito(); }
    catch(error) { logEvento('error','efeito_pos_commit_falhou',erroResumido(error)); }
  }
  return result;
}

/** Executa um efeito somente depois do COMMIT da transação atual. Fora de uma
 * transação, executa imediatamente. Falhas são registradas, nunca derrubam a
 * operação já confirmada. */
export function aposCommit(efeito:()=>Promise<void>):Promise<void>|void {
  const lista=efeitosPosCommit.getStore();
  if(lista) { lista.push(efeito); return; }
  return efeito().catch(error=>{logEvento('error','efeito_fora_transacao_falhou',erroResumido(error));});
}

export async function fecharBanco() {
  const atual=pool;
  pool=undefined;
  if(atual) await atual.end();
}

export class Falha extends Error {
  constructor(message:string,public status=400,public headers?:HeadersInit){super(message);}
}
