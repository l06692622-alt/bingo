import test from 'node:test';
import assert from 'node:assert/strict';
import {tempoRestante} from '../lib/tempo';

test('contagem de dois minutos usa o prazo absoluto e não fica negativa',()=>{
  const prazo=120_000;
  assert.equal(tempoRestante(prazo,0),120);
  assert.equal(tempoRestante(prazo,110_000),10);
  assert.equal(tempoRestante(prazo,119_999),1);
  assert.equal(tempoRestante(prazo,120_000),0);
  assert.equal(tempoRestante(prazo,130_000),0);
});
