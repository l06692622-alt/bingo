import test from 'node:test';
import assert from 'node:assert/strict';
import {modelosSala} from '../lib/modelos-sala';
import {configSala} from '../lib/validacao';

const base={
  titulo:'Sala de teste',codigo_grupo:'TESTE',capacidade:25,valor_cartela_centavos:1000,
  modo_vitoria:'CARTELA_CHEIA',intervalo_pedra_ms:4500,contagem_segundos:120,reserva_segundos:120,
  teto_premio_centavos:0,premios_json:[{valor:0,bonus:0}],
};

test('os modelos usam contagem e reserva de 120 segundos',()=>{
  assert.ok(modelosSala.length>0);
  for(const modelo of modelosSala) {
    assert.equal(modelo.contagem_segundos,120);
    assert.equal(modelo.reserva_segundos,120);
  }
});

test('a sala aceita tempos configuráveis, inclusive contagem zero',()=>{
  assert.ok(configSala.safeParse({...base,contagem_segundos:0,reserva_segundos:1}).success);
  assert.ok(configSala.safeParse({...base,contagem_segundos:45,reserva_segundos:90}).success);
});

test('a reserva não pode ser zero e a contagem não pode ser negativa',()=>{
  assert.equal(configSala.safeParse({...base,reserva_segundos:0}).success,false);
  assert.equal(configSala.safeParse({...base,contagem_segundos:-1}).success,false);
});
