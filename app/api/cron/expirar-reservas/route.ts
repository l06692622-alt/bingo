import {endpoint} from '@/lib/http';
import {exigirSegredo} from '@/lib/auth';
import {expirarReservas} from '@/lib/operacoes';

export const POST=endpoint(async req=>{
  exigirSegredo(req,'CRON_SECRET');
  return {expiradas:await expirarReservas()};
});
