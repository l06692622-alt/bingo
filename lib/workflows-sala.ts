import {sleep} from 'workflow';
import {transaction} from './db';
import {expirarSala,tick,travarSala} from './operacoes';
import {reporDemonstracao} from './demonstracao';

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
  return transaction(async db=>{
    const {rows:[estado]}=await db.query<{proxima:Date|null;reabre:Date|null;status:string}>(`select status,
      case when status in ('CONTAGEM','SORTEANDO') then proxima_pedra_em end as proxima,
      case when status='ENCERRADA' and not encerramento_manual and codigo_grupo='DEMO' and valor_cartela_centavos=0
        then encerrada_em+contagem_segundos*interval '1 second' end as reabre from salas where id=$1 for update`,[sala]);
    if(estado?.status==='PAUSADA')
      await db.query('delete from agendamentos_workflow where chave=$1',['rodada:'+sala]);
    else if(estado?.proxima)
      await db.query(`update agendamentos_workflow set expira_em=$2::timestamptz+interval '1 hour'
        where chave=$1`,['rodada:'+sala,estado.proxima]);
    return {proxima:estado?.proxima?.toISOString()??null,reabre:estado?.reabre?.toISOString()??null};
  });
}

async function reabrir(sala:string){
  'use step';
  await reporDemonstracao(sala);
}

export async function executarRodada(sala:string,primeiroPrazo:string){
  'use workflow';
  let prazo:string|null=primeiroPrazo;
  while(prazo){
    await sleep(new Date(Math.max(Date.parse(prazo),Date.now()+250)));
    const estado=await avancar(sala);
    if(estado.reabre){
      await sleep(new Date(Date.parse(estado.reabre)+250));
      await reabrir(sala);
    }
    prazo=estado.proxima;
  }
}
