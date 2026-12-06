import {test} from 'node:test';
import assert from 'node:assert/strict';
import {configRoleta,precoComPremio} from '../lib/premios-roleta';

test('descontos preservam centavos, liberam cortesia e respeitam o mínimo do checkout',()=>{
  assert.equal(precoComPremio(1999,{tipo:'PERCENTUAL',valor:10}),1799);
  assert.equal(precoComPremio(700,{tipo:'FIXO',valor:500}),200);
  assert.equal(precoComPremio(550,{tipo:'FIXO',valor:500}),100);
  assert.equal(precoComPremio(500,{tipo:'FIXO',valor:500}),0);
  assert.equal(precoComPremio(6999,{tipo:'CARTELA',valor:0}),0);
});

test('configuração impede roleta ativa sem peso e tipos duplicados',()=>{
  const premio={tipo:'NADA',valor:0,peso:0};
  assert.equal(configRoleta.safeParse({ativa:true,premios:[premio]}).success,false);
  assert.equal(configRoleta.safeParse({ativa:false,premios:[premio,premio]}).success,false);
  assert.equal(configRoleta.safeParse({ativa:false,premios:[premio]}).success,true);
});
