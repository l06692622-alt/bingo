import test from 'node:test';
import assert from 'node:assert/strict';
import {precificarLote} from '../lib/precificacao-lote';
import {cotacaoLote} from '../lib/validacao';

test('ordena cotas, aplica créditos e usa o desconto da roleta uma vez',()=>{
  const cotacao=precificarLote([7,3,5,4],700,1,{tipo:'PERCENTUAL',valor:10});
  assert.deepEqual(cotacao.itens.map(i=>[i.cota,i.valor]),[[3,0],[4,630],[5,700],[7,700]]);
  assert.equal(cotacao.total,2030);
  assert.equal(cotacao.creditos,1);
  assert.equal(cotacao.desconto,70);
});

test('rodada grátis preserva créditos e cotação rejeita duplicidades',()=>{
  assert.equal(precificarLote([1,2],0,3).creditos,0);
  assert.equal(cotacaoLote.safeParse({sala:'c4140eb3-f270-4d41-8a76-aec46523da3e',cotas:[1,1],credito:false}).success,false);
});
