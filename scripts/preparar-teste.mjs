#!/usr/bin/env node
import {Client} from 'pg';

const url=process.env.TEST_DATABASE_URL?.trim()||process.env.DATABASE_URL?.trim();
if(!url) {
  console.error('Configure TEST_DATABASE_URL (ou DATABASE_URL) para preparar o banco de teste.');
  process.exit(1);
}
if(!/^postgres(?:ql)?:\/\//.test(url)) {
  console.error('A URL do banco de teste deve ser PostgreSQL.');
  process.exit(1);
}

const cliente=new Client({connectionString:url,connectionTimeoutMillis:8000});
try {
  await cliente.connect();
  const {rows:[auth]}=await cliente.query(`select to_regclass('neon_auth."user"') as tabela`);
  if(!auth?.tabela) {
    await cliente.query('create schema if not exists neon_auth');
    await cliente.query('create table if not exists neon_auth."user"(id uuid primary key)');
    console.log('Stub de neon_auth."user" criado para o banco de teste.');
  } else {
    console.log('neon_auth."user" já existe; nenhum stub foi criado.');
  }
} catch(error) {
  console.error('Falha ao preparar o banco de teste:',error instanceof Error?error.message:String(error));
  process.exitCode=1;
} finally {
  await cliente.end().catch(()=>{});
}
