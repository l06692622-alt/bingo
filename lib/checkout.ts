import {z} from 'zod';
import type {Cartela} from './model';
import {Falha} from './db';
import {pagamento} from './validacao';

export function checkoutAutomatico() {
  return Boolean(process.env.INFINITEPAY_API_KEY?.trim());
}

async function chamar(caminho:string, payload:object): Promise<unknown> {
  const apiKey = process.env.INFINITEPAY_API_KEY;
  if (!apiKey) throw new Falha('Checkout indisponível.',503);
  let resposta: Response;
  try {
    resposta = await fetch('https://api.checkout.infinitepay.io/'+caminho,{
      method:'POST', headers:{'Content-Type':'application/json','X-Api-Key':apiKey},
      body:JSON.stringify(payload), signal:AbortSignal.timeout(8000)
    });
  } catch {
    throw new Falha('A InfinitePay está indisponível. Tente novamente.',502);
  }
  if (!resposta.ok) throw new Falha('A InfinitePay recusou a solicitação.',502);
  try {
    return await resposta.json();
  } catch {
    throw new Falha('Resposta inválida da InfinitePay.',502);
  }
}

export async function criarCheckout(c:Pick<Cartela,'id'|'sala_id'|'valor_centavos'|'expira_em'>,
  itens:{description:string;price:number;quantity:number}[]=[{description:'Cartela Bingo da Sorte',price:c.valor_centavos,quantity:1}]) {
  const base = process.env.APP_URL;
  if (!base || !c.expira_em) throw new Falha('Checkout indisponível.',503);
  const url = new URL(base);
  if (url.protocol !== 'https:') throw new Falha('Configure o endereço HTTPS para receber pagamentos.',503);
  const retorno = await chamar('links',{
    items:itens,
    order_nsu:c.id,
    redirect_url:new URL('/sala/'+c.sala_id,base).href,
    webhook_url:new URL('/api/webhooks/infinitepay',base).href,
    options:{single_payment:true,valid_until:new Date(c.expira_em).toISOString()},
  });
  const parsed = z.object({url:z.url()}).safeParse(retorno);
  if (!parsed.success) throw new Falha('A InfinitePay não retornou um link.',502);
  const destino = parsed.data.url;
  const link = new URL(destino);
  if (link.protocol !== 'https:' || !['infinitepay.io','infinitepay.com.br'].some(d=>link.hostname===d||link.hostname.endsWith('.'+d)))
    throw new Falha('A InfinitePay retornou um endereço inválido.',502);
  return destino;
}
export async function verificarCheckout(p:z.infer<typeof pagamento>) {
  const retorno = await chamar('payment_check',{
    order_nsu:p.order_nsu, transaction_nsu:p.transaction_nsu, slug:p.invoice_slug
  });
  const parsed = z.object({success:z.boolean(),paid:z.boolean().optional(),amount:z.number().int().optional()}).safeParse(retorno);
  if (!parsed.success) throw new Falha('Resposta de confirmação inválida da InfinitePay.',502);
  const result = parsed.data;
  if (!result.success || !result.paid || result.amount === undefined)
    throw new Falha('Pagamento ainda não confirmado pela InfinitePay.');
  return result.amount;
}
