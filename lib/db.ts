import {Pool, type PoolClient} from 'pg';
import {attachDatabasePool} from '@vercel/functions';
import {urlPostgres} from './url-postgres';

let pool: Pool | undefined;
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
    max:5,
    connectionTimeoutMillis:8000,
    idleTimeoutMillis:5000,
  });
  pool.on('error',error=>console.error('Conexão PostgreSQL ociosa encerrada',error.name));
  if(process.env.VERCEL==='1') attachDatabasePool(pool);
  return pool;
}

export function query<T>(sql: string, params: unknown[] = []) {
  return database().query<T & Record<string, unknown>>(sql, params);
}

export async function transaction<T>(work: (db: PoolClient) => Promise<T>) {
  const db = await database().connect();
  let descartar = false;
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (err) {
    try { await db.query('ROLLBACK'); }
    catch { descartar = true; }
    throw err;
  } finally {
    db.release(descartar);
  }
}

export class Falha extends Error {
  constructor(message:string,public status=400,public headers?:HeadersInit){super(message);}
}
