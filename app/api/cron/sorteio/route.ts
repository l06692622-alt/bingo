import {exigirSegredo} from '@/lib/auth';
import {endpoint} from '@/lib/http';
import {limparRegistrosExpirados} from '@/lib/limites';
import {expirarReservas,tick} from '@/lib/operacoes';

let proximaLimpeza=0;

export const POST=endpoint(async req=>{
  exigirSegredo(req,'CRON_SECRET');
  const processadas=await tick();
  const expiradas=await expirarReservas();
  if(Date.now()>=proximaLimpeza){
    await limparRegistrosExpirados();
    proximaLimpeza=Date.now()+30000;
  }
  return {processadas,expiradas};
});
