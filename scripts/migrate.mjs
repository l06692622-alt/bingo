import {readFile, readdir} from 'node:fs/promises';
import {Client} from 'pg';

const directory = new URL('../supabase/migrations/', import.meta.url);
const url = process.env.DATABASE_URL;
if (!url || new URL(url).hostname.includes('-pooler.')) {
  throw new Error('Configure DATABASE_URL com a conexão direta para aplicar as migrations.');
}

const client = new Client({connectionString:url, enableChannelBinding:true, connectionTimeoutMillis:8000});
try {
  await client.connect();
  await client.query('select pg_advisory_lock(hashtext($1))', ['bingo_da_sorte_schema']);
  await client.query(`create table if not exists public.bingo_migrations (
    nome text primary key, aplicada_em timestamptz not null default now()
  )`);
  await client.query('alter table public.bingo_migrations enable row level security');
  await client.query('revoke all on public.bingo_migrations from public');
  const aplicadas = new Set((await client.query('select nome from public.bingo_migrations')).rows.map(r=>r.nome));
  for (const name of (await readdir(directory)).filter(name=>name.endsWith('.sql')).sort()) {
    if (aplicadas.has(name)) continue;
    const sql = (await readFile(new URL(name,directory),'utf8')).trim();
    if (!/^begin;\s/i.test(sql) || !/\scommit;$/i.test(sql)) throw new Error('Migration sem delimitação de transação: '+name);
    await client.query('begin');
    try {
      await client.query(sql.replace(/^begin;/i,'').replace(/commit;$/i,''));
      await client.query('insert into public.bingo_migrations(nome) values($1)',[name]);
      await client.query('commit');
      console.log('Aplicada: '+name);
    } catch (error) {
      await client.query('rollback');
      console.error('Falha ao aplicar '+name+' | '+(error.code??error.name));
      throw error;
    }
  }
  console.log('Schema atualizado.');
} finally {
  await client.end();
}
