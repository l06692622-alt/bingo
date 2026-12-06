import {test} from 'node:test';
import assert from 'node:assert/strict';
import {modelosSala} from '../lib/modelos-sala';
import {configSala} from '../lib/validacao';

test('modelos rápidos têm 25 cotas, valores e premiações aprovados pelo schema',()=>{
  assert.equal(modelosSala.length,5);
  const valores=[
    [0,0,[0]],
    [700,12500,[8000,1500,1500,1500]],
    [1999,37000,[25000,3000,3000,3000,3000]],
    [3999,85000,[60000,5000,5000,5000,5000,5000]],
    [6999,150000,[100000,10000,10000,10000,10000,10000]],
  ];
  assert.deepEqual(modelosSala.map(m=>[m.valor_cartela_centavos,m.teto_premio_centavos,m.premios_json.map(p=>p.valor)]),valores);
  for(const m of modelosSala){
    assert.equal(m.capacidade,25);
    assert.ok(configSala.safeParse({...m,codigo_grupo:''}).success);
  }
});
