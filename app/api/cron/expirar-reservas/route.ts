import {endpoint} from '@/lib/http';
import {exigirSegredo} from '@/lib/auth';
import {expirarReservas} from '@/lib/operacoes';
import {limparRegistrosExpirados} from '@/lib/limites';
import {logEvento} from '@/lib/log';

const executar=endpoint(async req=>{
  exigirSegredo(req,'CRON_SECRET');
  await limparRegistrosExpirados();
  const expiradas=await expirarReservas();
  logEvento('info','cron_expirar_reservas',{expiradas});
  return {expiradas};
});

export const GET=executar;
export const POST=executar;
