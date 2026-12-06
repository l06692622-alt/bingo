import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assinatura, gerarCartela, sortear} from '../lib/bingo';
import {faltam, venceu} from '../lib/grade';

test('grade válida, assinatura determinística e amostra sem duplicatas', () => {
  const hashes = new Set<string>();
  for (let i = 0; i < 500; i++) {
    const {grade, hash} = gerarCartela();
    assert.equal(grade[2][2], null);
    assert.equal(new Set(grade.flat()).size, 25);
    for (const linha of grade) linha.forEach((n,c) => {
      if (n !== null) assert.ok(n > 15*c && n <= 15*(c+1));
    });
    assert.equal(hash, assinatura(grade));
    assert.ok(!hashes.has(hash));
    hashes.add(hash);
  }
});

test('linha, coluna e diagonal contam o centro livre', () => {
  const {grade} = gerarCartela();
  for (const linha of [grade[2], grade.map(l => l[2]), grade.map((l,i) => l[i])]) {
    const pedras = linha.filter(n => n !== null);
    assert.equal(faltam(grade, pedras.slice(1), 'LINHA_OU_CHEIA'), 1);
    assert.ok(venceu(grade,pedras,'LINHA_OU_CHEIA'));
    assert.ok(!venceu(grade,pedras,'CARTELA_CHEIA'));
  }
  const todas = grade.flat().filter(n => n !== null);
  assert.ok(venceu(grade,todas,'CARTELA_CHEIA'));
  assert.equal(faltam(grade,todas.slice(1),'CARTELA_CHEIA'),1);
});

test('sorteio esgota o universo sem repetir pedras', () => {
  const pedras: number[] = [];
  for (let i = 0; i < 75; i++) {
    const pedra = sortear(pedras);
    assert.ok(pedra !== null && !pedras.includes(pedra));
    pedras.push(pedra);
  }
  assert.equal(sortear(pedras),null);
});
