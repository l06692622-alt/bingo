import {z} from 'zod';
import type {Cartela} from './model';
import {Falha} from './db';
import {erroResumido,logEvento} from './log';
import {pagamento} from './validacao';

function handleCheckout() {
  return process.env.INFINITEPAY_HANDLE?.trim().replace(/^\$/,'')||'';
}

export function checkoutAutomatico() {
  const chave=process.env.INFINITEPAY_API_KEY?.trim();
  const base=process.env.APP_URL?.trim();
  if(!chave||!base) return false;
  try { return new URL(base).protocol==='https:'; }
  catch { return false; }
}

/** A InfinitePay documenta o retorno como `checkout.infinitepay.com.br/...`,
 * sem esquema. Normaliza apenas hosts oficiais e mantém a exigência de HTTPS. */
function linkCheckout(valor:string):URL|null {
  const bruto=valor.trim();
  const candidato=bruto.startsWith('//')?`https:${bruto}`
    :/^https?:\/\//i.test(bruto)?bruto
    :`https://${bruto}`;
  let link:URL;
  try { link=new URL(candidato); }
  catch { return null; }
  if(link.protocol!=='https:'||link.username||link.password||(link.port&&link.port!=='443')) return null;
  const oficial=['infinitepay.io','infinitepay.com.br'].some(d=>link.hostname===d||link.hostname.endsWith('.'+d));
  return oficial?link:null;
}

async function chamar(caminho:string, payload:object): Promise<unknown> {
  const apiKey = process.env.INFINITEPAY_API_KEY?.trim();
  if (!apiKey) throw new Falha('Checkout indisponível.',503);
  let resposta: Response;
  try {
    resposta = await fetch('https://api.checkout.infinitepay.io/'+caminho,{
      method:'POST', headers:{'Content-Type':'application/json','X-Api-Key':apiKey},
      body:JSON.stringify(payload), signal:AbortSignal.timeout(8000)
    });
  } catch(error) {
    logEvento('error','infinitepay_indisponivel',{caminho,...erroResumido(error)});
    throw new Falha('A InfinitePay está indisponível. Tente novamente.',502);
  }
  if (!resposta.ok) {
    logEvento('warn','infinitepay_recusou',{caminho,status:resposta.status});
    throw new Falha('A InfinitePay recusou a solicitação.',502);
  }
  try {
    return await resposta.json();
  } catch(error) {
    logEvento('error','infinitepay_resposta_invalida',{caminho,...erroResumido(error)});
    throw new Falha('Resposta inválida da InfinitePay.',502);
  }
}

export async function criarCheckout(c:Pick<Cartela,'id'|'sala_id'|'valor_centavos'|'expira_em'>,
  itens:{description:string;price:number;quantity:number}[]=[{description:'Cartela Bingo da Sorte',price:c.valor_centavos,quantity:1}],lote=false) {
  const base = process.env.APP_URL;
  if (!base || !c.expira_em) throw new Falha('Checkout indisponível.',503);
  let url:URL;
  try {
    url = new URL(base);
  } catch {
    throw new Falha('Configure um endereço público válido para receber pagamentos.',503);
  }
  if (url.protocol !== 'https:') throw new Falha('Configure o endereço HTTPS para receber pagamentos.',503);
  const retorno = await chamar('links',{
    items:itens,
    order_nsu:c.id,
    redirect_url:new URL(lote?'/checkout/'+c.id:'/sala/'+c.sala_id,base).href,
    webhook_url:new URL('/api/webhooks/infinitepay',base).href,
    options:{single_payment:true,require_delivery_address:false,payment_methods_enabled:['pix'],
      valid_until:new Date(c.expira_em).toISOString()},
  });
  const linkDireto=z.object({url:z.string().min(1)}).safeParse(retorno);
  const linkAninhado=z.object({data:z.object({url:z.string().min(1)})}).safeParse(retorno);
  const destino=linkDireto.success?linkDireto.data.url:linkAninhado.success?linkAninhado.data.data.url:null;
  if (!destino) {
    logEvento('error','infinitepay_link_ausente',{campos:retorno&&typeof retorno==='object'?Object.keys(retorno):[]});
    throw new Falha('A InfinitePay não retornou um link.',502);
  }
  const link = linkCheckout(destino);
  if (!link) {
    logEvento('error','infinitepay_link_invalido',{link:destino.slice(0,160)});
    throw new Falha('A InfinitePay retornou um endereço inválido.',502);
  }
  return link.href;
}

const respostaPagamento=z.object({
  success:z.boolean(),
  paid:z.boolean().optional(),
  amount:z.number().int().nonnegative().optional(),
  paid_amount:z.number().int().nonnegative().optional(),
  capture_method:z.string().optional(),
  payment_method:z.string().optional(),
  method:z.string().optional(),
  payment_type:z.string().optional(),
}).passthrough();

export type PagamentoProvedor={
  valor:number;
  pago:number|undefined;
  metodo:string|undefined;
  metodoInformado:boolean;
};

/** Normaliza os nomes de campo que a InfinitePay pode devolver entre versões
 * do payment_check. O valor efetivamente pago é `paid_amount`; quando ele não
 * vem, usa-se `amount` somente se `paid` for verdadeiro. */
export function normalizarPagamentoProvedor(retorno:unknown):PagamentoProvedor|null {
  const parsed=respostaPagamento.safeParse(retorno);
  if(!parsed.success) return null;
  const dados=parsed.data;
  const valor=dados.amount;
  if(valor===undefined) return null;
  const bruto=dados.capture_method??dados.payment_method??dados.method??dados.payment_type;
  const metodo=bruto?.trim().toLowerCase()||undefined;
  const pago=dados.paid_amount??(dados.paid?valor:undefined);
  return {valor,pago,metodo,metodoInformado:Boolean(metodo)};
}

export type ConferenciaPagamento=
  |{ok:true;valor:number}
  |{ok:false;motivo:'VALOR'|'VALOR_PAGO'|'METODO';valor:number};

export function conferirPagamento(pagamento:PagamentoProvedor,esperado:number):ConferenciaPagamento {
  const valor=pagamento.pago??pagamento.valor;
  if(pagamento.valor!==esperado) return {ok:false,motivo:'VALOR',valor};
  // A InfinitePay pode devolver paid_amount maior que amount quando o cliente
  // parcela com a taxa repassada. O que não pode existir é pagamento a menor.
  if(pagamento.pago!==undefined&&pagamento.pago<esperado) return {ok:false,motivo:'VALOR_PAGO',valor};
  if(!pagamento.metodoInformado||pagamento.metodo!=='pix') return {ok:false,motivo:'METODO',valor};
  return {ok:true,valor};
}

export async function verificarPagamentoProvedor(p:z.infer<typeof pagamento>) {
  const handle=handleCheckout();
  const retorno = await chamar('payment_check',{
    ...(handle?{handle}:{}),
    order_nsu:p.order_nsu, transaction_nsu:p.transaction_nsu, slug:p.invoice_slug
  });
  const basico=z.object({success:z.boolean(),paid:z.boolean().optional(),amount:z.number().int().nonnegative().optional()}).safeParse(retorno);
  if(!basico.success) {
    logEvento('error','infinitepay_payment_check_invalido',{
      campos:retorno&&typeof retorno==='object'?Object.keys(retorno):[],
    });
    throw new Falha('Resposta de confirmação inválida da InfinitePay.',502);
  }
  if (!basico.data.success || !basico.data.paid || basico.data.amount === undefined)
    throw new Falha('Pagamento ainda não confirmado pela InfinitePay.');
  const normalizado=normalizarPagamentoProvedor(retorno);
  if(!normalizado) {
    logEvento('error','infinitepay_payment_check_sem_valor',{order_nsu:p.order_nsu});
    throw new Falha('Resposta de confirmação inválida da InfinitePay.',502);
  }
  if(!normalizado.metodoInformado)
    logEvento('warn','infinitepay_payment_check_sem_metodo',{order_nsu:p.order_nsu});
  else if(normalizado.metodo!=='pix')
    logEvento('warn','infinitepay_payment_check_metodo',{order_nsu:p.order_nsu,metodo:normalizado.metodo});
  return normalizado;
}

export async function verificarCheckout(p:z.infer<typeof pagamento>) {
  const pagamento=await verificarPagamentoProvedor(p);
  if(pagamento.metodo!=='pix') throw new Falha('O provedor não confirmou o método Pix.',409);
  return pagamento.pago??pagamento.valor;
}
