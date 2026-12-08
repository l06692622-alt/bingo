import {createHash,createHmac} from 'node:crypto';

/** O compromisso publicado antes do sorteio. A mesma fórmula é usada pela
 * migration SQL: sha256(segredo || sala_id) em UTF-8, hexadecimal. */
export function compromissoSorteio(sala:string,segredo:string) {
  return createHash('sha256').update(segredo+sala).digest('hex');
}

/** Próxima pedra determinística. A mensagem inclui o id da sala e a posição
 * atual, então a sequência inteira pode ser reproduzida a partir do segredo. */
export function sortearDeterministico(sala:string,segredo:string,pedras:number[]):number|null {
  const usadas=new Set(pedras);
  const restantes=Array.from({length:75},(_,i)=>i+1).filter(n=>!usadas.has(n));
  if(!restantes.length) return null;
  const digest=createHmac('sha256',Buffer.from(segredo,'hex'))
    .update(sala+':'+pedras.length).digest();
  return restantes[digest.readUInt32BE(0)%restantes.length];
}

export function sequenciaVerificavel(sala:string,segredo:string,total=75) {
  const pedras:number[]=[];
  while(pedras.length<total) {
    const pedra=sortearDeterministico(sala,segredo,pedras);
    if(pedra===null) break;
    pedras.push(pedra);
  }
  return pedras;
}
