import {test} from 'node:test';
import assert from 'node:assert/strict';
import {modelosSala} from '../lib/modelos-sala';
import {configSala} from '../lib/validacao';

test('modelos rápidos têm 25 cotas, valores e premiações aprovados pelo schema',()=>{
  assert.equal(modelosSala.length,5);
  const valores=[
    [0,0,[0]],
    [700,12000,[6000,1500,1500,1500,1500]],
    [1999,30000,[20000,2500,2500,2500,2500]],
    [3999,70000,[50000,5000,5000,5000,5000]],
    [6999,125000,[100000,5000,5000,5000,5000,5000]],
  ];
  assert.deepEqual(modelosSala.map(m=>[m.valor_cartela_centavos,m.teto_premio_centavos,m.premios_json.map(p=>p.valor)]),valores);
  for(const m of modelosSala){
    assert.equal(m.capacidade,25);
    assert.ok(configSala.safeParse({...m,codigo_grupo:''}).success);
  }
  assert.equal(modelosSala[0].premios_json[0].bonus,1);
  assert.equal(configSala.safeParse({...modelosSala[1],teto_premio_centavos:17501}).success,false);
});
