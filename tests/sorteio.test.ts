import test from 'node:test';
import assert from 'node:assert/strict';
import {compromissoSorteio,sequenciaVerificavel,sortearDeterministico} from '../lib/sorteio';

const SALA='00000000-0000-4000-8000-000000000001';
const SEGREDO='ab'.repeat(32);
const VETOR=[20,58,38,31,11,22,8,48,12,18];

test('compromisso usa SHA-256 do segredo concatenado ao id da sala',()=>{
  assert.equal(compromissoSorteio(SALA,SEGREDO),'d9801fda1a459ef9d3b4cc3d0128e118e8162406a0f5add9ef18f987888bb372');
});

test('sequência determinística fixa um vetor conhecido',()=>{
  assert.deepEqual(sequenciaVerificavel(SALA,SEGREDO).slice(0,10),VETOR);
});

test('sequência cobre as 75 pedras sem repetição e é estável',()=>{
  const sequencia=sequenciaVerificavel(SALA,SEGREDO);
  assert.equal(sequencia.length,75);
  assert.equal(new Set(sequencia).size,75);
  assert.deepEqual([...sequencia].sort((a,b)=>a-b),Array.from({length:75},(_,i)=>i+1));
  assert.deepEqual(sequenciaVerificavel(SALA,SEGREDO),sequencia);
});

test('sala ou segredo diferentes produzem sequências diferentes',()=>{
  const outraSala=sequenciaVerificavel('00000000-0000-4000-8000-000000000002',SEGREDO);
  const outroSegredo=sequenciaVerificavel(SALA,'cd'.repeat(32));
  assert.notDeepEqual(outraSala.slice(0,10),VETOR);
  assert.notDeepEqual(outroSegredo.slice(0,10),VETOR);
});

test('a próxima pedra ignora as já sorteadas e retorna null com o universo esgotado',()=>{
  const todas=Array.from({length:75},(_,i)=>i+1);
  const primeira=sortearDeterministico(SALA,SEGREDO,[]);
  assert.equal(primeira,VETOR[0]);
  assert.equal(sortearDeterministico(SALA,SEGREDO,[primeira]),VETOR[1]);
  assert.equal(sortearDeterministico(SALA,SEGREDO,todas),null);
});
