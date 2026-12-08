import {exigirSegredo} from '@/lib/auth';
import {endpoint} from '@/lib/http';
import {limparRegistrosExpirados} from '@/lib/limites';
import {expirarReservas,tick} from '@/lib/operacoes';
import {reporDemonstracao} from '@/lib/demonstracao';
import {garantirFluxosRodada,agendarRodada} from '@/lib/agendamentos';
import {limparDadosOperacionais} from '@/lib/retencao';
import {query} from '@/lib/db';
import {erroResumido,logEvento} from '@/lib/log';
import {id} from '@/lib/validacao';

let proximaLimpeza=0;
let proximaRetencao=0;

const executar=endpoint(async req=>{
  exigirSegredo(req,'CRON_SECRET');
  const acompanhar=new URL(req.url).searchParams.get('acompanhar');
  if(acompanhar){
    const sala=id.parse(acompanhar);
    const {rows:[agenda]}=await query<{prazo:Date}>(`select coalesce(proxima_pedra_em,
      encerrada_em+contagem_segundos*interval '1 second') as prazo
      from salas where id=$1 and codigo_grupo='DEMO' and valor_cartela_centavos=0 and not encerramento_manual
      and status in ('CONTAGEM','SORTEANDO','ENCERRADA')`,[sala]);
    if(!agenda?.prazo) return {agendada:false};
    await agendarRodada(sala,new Date(agenda.prazo));
    return {agendada:true};
  }
  const processadas=await tick();
  const expiradas=await expirarReservas();
  try {
    await reporDemonstracao();
  } catch(error) {
    logEvento('error','cron_demonstracao_falhou',erroResumido(error));
  }
  const fluxos=await garantirFluxosRodada();
  if(Date.now()>=proximaLimpeza){
    try {
      await limparRegistrosExpirados();
    } catch(error) {
      logEvento('error','cron_limpeza_falhou',erroResumido(error));
    }
    proximaLimpeza=Date.now()+30000;
  }
  if(Date.now()>=proximaRetencao){
    try {
      await limparDadosOperacionais();
    } catch(error) {
      logEvento('error','cron_retencao_falhou',erroResumido(error));
    }
    proximaRetencao=Date.now()+24*60*60*1000;
  }
  logEvento('info','cron_sorteio',{processadas,expiradas,fluxos});
  return {processadas,expiradas,fluxos};
});

export const GET=executar;
export const POST=executar;
