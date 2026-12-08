import type {PoolClient} from 'pg';
import {gerarCartela,type Grade} from './bingo';
import {Falha,query,transaction} from './db';

export const cotasPorPagina=25;
export type ModeloCartela={numero_cota:number;numeros_cartela:Grade;codigo_carimbo:string;assinatura_hash:string};
export type PreviaCartela={numero_cota:number;numeros_cartela:Grade|null};

export async function garantirModelos(db:PoolClient,sala:string,cotas:number[]){
  const ler=()=>db.query<ModeloCartela>(`select numero_cota,numeros_cartela,codigo_carimbo,assinatura_hash
    from cartelas_modelo where sala_id=$1 and numero_cota=any($2::int[]) order by numero_cota`,[sala,cotas]);
  let {rows}=await ler();
  for(let tentativa=0;rows.length<cotas.length&&tentativa<10;tentativa++){
    const existentes=new Set(rows.map(m=>m.numero_cota));
    const faltantes=cotas.filter(cota=>!existentes.has(cota)).map(numero_cota=>{
      const {grade,hash,carimbo}=gerarCartela();
      return {numero_cota,numeros_cartela:grade,assinatura_hash:hash,codigo_carimbo:carimbo};
    });
    await db.query(`insert into cartelas_modelo(sala_id,numero_cota,numeros_cartela,assinatura_hash,codigo_carimbo)
      select $1,m.numero_cota,m.numeros_cartela,m.assinatura_hash,m.codigo_carimbo
      from jsonb_to_recordset($2::jsonb) as m(numero_cota int,numeros_cartela jsonb,assinatura_hash text,codigo_carimbo text)
      where not exists(select 1 from cartelas_emitidas e where e.codigo_carimbo=m.codigo_carimbo
        or (e.sala_id=$1 and e.assinatura_hash=m.assinatura_hash))
      on conflict do nothing`,[sala,JSON.stringify(faltantes)]);
    ({rows}=await ler());
  }
  if(rows.length!==cotas.length) throw new Falha('Não foi possível preparar todas as cartelas. Tente de novo.',503);
  return rows;
}

export async function paginaDeCartelas(id:string,pagina:number){
  // A prévia é pública e não pode bloquear a sala: `for update` aqui segurava
  // checkouts e sorteios enquanto qualquer visitante carregava a página.
  const {rows:[sala]}=await query<{capacidade:number}>('select capacidade from salas where id=$1',[id]);
  if(!sala) throw new Falha('Sala não encontrada.',404);
  const fim=Math.min(sala.capacidade,(pagina+1)*cotasPorPagina);
  const inicio=pagina*cotasPorPagina;
  if(inicio>=fim) return [];
  return transaction(async db=>{
    const modelos=await garantirModelos(db,id,Array.from({length:fim-inicio},(_,i)=>inicio+i+1));
    const {rows}=await db.query<{numero_cota:number}>(`select numero_cota from cartelas where sala_id=$1
      and numero_cota>$2 and numero_cota<=$3 and status_pagamento='PENDENTE' and expira_em>clock_timestamp()`,[id,inicio,fim]);
    const reservadas=new Set(rows.map(c=>c.numero_cota));
    return modelos.map<PreviaCartela>(m=>({numero_cota:m.numero_cota,numeros_cartela:reservadas.has(m.numero_cota)?null:m.numeros_cartela}));
  });
}
