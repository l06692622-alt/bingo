import {test} from 'node:test';
import assert from 'node:assert/strict';
import {urlPostgres} from '../lib/url-postgres';

test('aceita URI PostgreSQL isolada ou copiada de dotenv, preservando a query',()=>{
  const uri='postgresql://db.example.invalid/neondb?sslmode=require&channel_binding=require';
  for(const entrada of [uri,` "${uri}" `,`DATABASE_URL_POOLED="${uri}"`,`export DATABASE_URL='${uri}'`]){
    assert.equal(urlPostgres(entrada)?.href,uri);
  }
});

test('rejeita valores vazios ou de protocolo incorreto',()=>{
  assert.equal(urlPostgres('DATABASE_URL_POOLED='),null);
  assert.equal(urlPostgres('https://db.example.invalid'),null);
  assert.equal(urlPostgres('o valor foi copiado'),null);
});
