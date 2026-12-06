import {endpoint} from '@/lib/http';
import {exigirSegredo} from '@/lib/auth';
import {expirarReservas} from '@/lib/operacoes';
import {limparRegistrosExpirados} from '@/lib/limites';

export const POST=endpoint(async req=>{
  exigirSegredo(req,'CRON_SECRET');
  await limparRegistrosExpirados();
  return {expiradas:await expirarReservas()};
});
