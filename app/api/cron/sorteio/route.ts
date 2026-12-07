import {exigirSegredo} from '@/lib/auth';
import {endpoint} from '@/lib/http';
import {limparRegistrosExpirados} from '@/lib/limites';
import {expirarReservas,tick} from '@/lib/operacoes';
import {reporDemonstracao} from '@/lib/demonstracao';
import {query} from '@/lib/db';
import {id} from '@/lib/validacao';
import {start} from 'workflow/api';
import {executarRodada} from '@/lib/workflows-sala';

let proximaLimpeza=0;

export const POST=endpoint(async req=>{
  exigirSegredo(req,'CRON_SECRET');
  const acompanhar=new URL(req.url).searchParams.get('acompanhar');
  if(acompanhar){
    const sala=id.parse(acompanhar);
    const {rows:[agenda]}=await query<{prazo:Date}>(`select coalesce(proxima_pedra_em,encerrada_em+interval '120 seconds') as prazo
      from salas where id=$1 and codigo_grupo='DEMO' and valor_cartela_centavos=0 and not encerramento_manual
      and status in ('CONTAGEM','SORTEANDO','ENCERRADA')`,[sala]);
    if(!agenda?.prazo) return {agendada:false};
    await start(executarRodada,[sala,agenda.prazo.toISOString()]);
    return {agendada:true};
  }
  const processadas=await tick();
  const expiradas=await expirarReservas();
  await reporDemonstracao();
  if(Date.now()>=proximaLimpeza){
    await limparRegistrosExpirados();
    proximaLimpeza=Date.now()+30000;
  }
  return {processadas,expiradas};
});
