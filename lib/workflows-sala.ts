import {sleep} from 'workflow';
import {query,transaction} from './db';
import {expirarSala,tick,travarSala} from './operacoes';

async function liberar(sala:string){
  'use step';
  await transaction(async db=>{await travarSala(db,sala);await expirarSala(db,sala);});
}

export async function liberarNoPrazo(sala:string,ate:string){
  'use workflow';
  await sleep(new Date(ate));
  await liberar(sala);
}

async function avancar(sala:string){
  'use step';
  await tick(sala);
  const {rows:[estado]}=await query<{proxima_pedra_em:Date|null}>(`select proxima_pedra_em from salas
    where id=$1 and status in ('CONTAGEM','SORTEANDO')`,[sala]);
  return estado?.proxima_pedra_em?.toISOString()??null;
}

export async function executarRodada(sala:string,primeiroPrazo:string){
  'use workflow';
  let prazo:string|null=primeiroPrazo;
  while(prazo){
    await sleep(new Date(Math.max(Date.parse(prazo),Date.now()+250)));
    prazo=await avancar(sala);
  }
}
