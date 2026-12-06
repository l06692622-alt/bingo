import {endpoint} from '@/lib/http';
import {confirmarPagamento} from '@/lib/operacoes';
import {pagamento} from '@/lib/validacao';

export const POST=endpoint(async req=>({status:await confirmarPagamento(pagamento.parse(await req.json()),'WEBHOOK')}));
