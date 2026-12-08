#!/usr/bin/env node
const url=process.env.TEST_DATABASE_URL?.trim();
if(!url) {
  console.error('Configure TEST_DATABASE_URL com a conexão direta do banco descartável.');
  process.exit(1);
}
if(!/^postgres(?:ql)?:\/\//.test(url)) {
  console.error('TEST_DATABASE_URL deve ser uma URL PostgreSQL.');
  process.exit(1);
}
if(url.includes('-pooler.')) {
  console.error('Use a conexão direta do banco de teste, sem -pooler.');
  process.exit(1);
}
process.env.DATABASE_URL=url;
await import('./migrate.mjs');
