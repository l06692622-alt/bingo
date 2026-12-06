import {test} from 'node:test';
import assert from 'node:assert/strict';
import {entradaJogador,perfil} from '../lib/validacao';

test('entrada imediata normaliza nome/e-mail e rejeita campos de identidade ou crédito do cliente',()=>{
  assert.deepEqual(entradaJogador.parse({nome:'  Jogador  ',email:'  TESTE@example.invalid  '}),{nome:'Jogador',email:'teste@example.invalid'});
  assert.equal(entradaJogador.safeParse({nome:'Jogador',email:'invalido'}).success,false);
  assert.equal(entradaJogador.safeParse({nome:'Jogador',email:'teste@example.invalid',creditos_cartela:5}).success,false);
  assert.equal(entradaJogador.safeParse({nome:'Jogador',email:'teste@example.invalid',usuario_id:'outro'}).success,false);
});

test('WhatsApp fica opcional no perfil imediato, com validação quando informado',()=>{
  const dados={nome:'Jogador',whatsapp:'',chave_pix:'',tipo_chave_pix:''};
  assert.equal(perfil.parse(dados).whatsapp,'');
  assert.equal(perfil.parse({...dados,whatsapp:'(11) 99999-9999'}).whatsapp,'11999999999');
  assert.equal(perfil.safeParse({...dados,whatsapp:'123'}).success,false);
});
