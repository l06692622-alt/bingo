#!/usr/bin/env node
import {createHash,createHmac} from 'node:crypto';

const argumentos=process.argv.slice(2);
function valor(nome) {
  const indice=argumentos.indexOf('--'+nome);
  return indice>=0?argumentos[indice+1]:undefined;
}
function falhar(mensagem) {
  console.error('Erro: '+mensagem);
  process.exit(1);
}
const sala=valor('sala')?.trim();
const segredo=valor('segredo')?.trim().toLowerCase();
const compromisso=valor('compromisso')?.trim().toLowerCase();
const pedrasTexto=valor('pedras');

if(!sala) falhar('informe --sala <uuid>.');
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sala))
  falhar('--sala deve ser um UUID canônico.');
if(!segredo) falhar('informe --segredo <64 caracteres hexadecimais>.');
if(!/^[0-9a-f]{64}$/.test(segredo))
  falhar('--segredo deve ter exatamente 64 caracteres hexadecimais minúsculos.');
if(compromisso&&!/^[0-9a-f]{64}$/.test(compromisso))
  falhar('--compromisso deve ter 64 caracteres hexadecimais.');

const calculado=createHash('sha256').update(segredo+sala,'utf8').digest('hex');
if(compromisso&&calculado!==compromisso) {
  console.error('Compromisso divergente.');
  console.error('  calculado: '+calculado);
  console.error('  informado: '+compromisso);
  process.exit(1);
}

const usados=new Set();
const sequencia=[];
while(sequencia.length<75) {
  const restantes=[];
  for(let n=1;n<=75;n++) if(!usados.has(n)) restantes.push(n);
  if(!restantes.length) break;
  const digest=createHmac('sha256',Buffer.from(segredo,'hex'))
    .update(sala+':'+sequencia.length,'utf8').digest();
  const pedra=restantes[digest.readUInt32BE(0)%restantes.length];
  usados.add(pedra);
  sequencia.push(pedra);
}

let pedras=null;
if(pedrasTexto) {
  pedras=pedrasTexto.split(',').map(item=>Number(item.trim()));
  if(pedras.some(n=>!Number.isInteger(n)||n<1||n>75))
    falhar('--pedras deve conter números inteiros entre 1 e 75, separados por vírgula.');
  if(new Set(pedras).size!==pedras.length)
    falhar('--pedras não pode conter números repetidos.');
}

console.log('Sala:        '+sala);
console.log('Compromisso: '+calculado+(compromisso?' (confere)':''));
console.log('Sequência:   '+sequencia.join(','));

if(pedras) {
  const limite=Math.min(pedras.length,sequencia.length);
  for(let i=0;i<limite;i++) {
    if(pedras[i]!==sequencia[i]) {
      console.error(`Divergência na posição ${i+1}: publicada ${pedras[i]}, calculada ${sequencia[i]}.`);
      process.exit(1);
    }
  }
  if(pedras.length>sequencia.length) {
    console.error('A lista publicada tem mais pedras do que a sequência calculada.');
    process.exit(1);
  }
  console.log(`\nOK: ${pedras.length} pedra(s) conferida(s) e compromisso válido.`);
}
