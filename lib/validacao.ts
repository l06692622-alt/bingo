import {z} from 'zod';
import {configRoleta} from './premios-roleta';

export const id = z.uuid();
const inteiro = z.number().int().min(0).max(999999999);
const positivo = inteiro.min(1);
export const configSala = z.object({
  titulo:z.string().trim().min(1).max(120), codigo_grupo:z.string().trim().max(80),
  capacidade:positivo, valor_cartela_centavos:inteiro.refine(n=>n===0 || n>=100,'Checkout mínimo de R$ 1,00'),
  modo_vitoria:z.enum(['CARTELA_CHEIA','LINHA_OU_CHEIA']),
  intervalo_pedra_ms:positivo, contagem_segundos:inteiro, reserva_segundos:positivo,
  teto_premio_centavos:inteiro, premios_json:z.array(z.object({valor:inteiro,bonus:inteiro})).min(1),
}).refine(s=>s.premios_json.length<=s.capacidade,'Quantidade de prêmios excede a capacidade')
  .refine(s=>s.teto_premio_centavos<=s.capacidade*s.valor_cartela_centavos,'O teto não pode exceder a arrecadação máxima.')
  .refine(s=>s.premios_json.reduce((sum,p)=>sum+p.valor,0)<=s.teto_premio_centavos,'Soma dos prêmios excede o teto');
export const entradaJogador=z.strictObject({
  nome:z.string().trim().min(2,'Informe seu nome.').max(120),
  email:z.string().trim().toLowerCase().pipe(z.email('Informe um e-mail válido.').max(254)),
});
export const perfil = z.object({
  nome:z.string().trim().min(1).max(120), whatsapp:z.string().transform(v=>v.replace(/\D/g,'')).pipe(z.string().regex(/^(?:\d{10,15})?$/)),
  chave_pix:z.string().trim().max(200), tipo_chave_pix:z.enum(['','CPF','CNPJ','EMAIL','TELEFONE','ALEATORIA']),
}).refine(p=>Boolean(p.chave_pix)===Boolean(p.tipo_chave_pix),'Informe a chave Pix e seu tipo');
export const reserva = z.object({sala:id, cota:positivo.optional(), credito:z.boolean(), aceite:z.literal(true)});
const cotasLote=z.array(positivo).min(1).max(100)
  .refine(cotas=>new Set(cotas).size===cotas.length,'Selecione cotas diferentes.');
export const cotacaoLote=z.strictObject({sala:id,cotas:cotasLote,credito:z.boolean()});
export const reservaLote=cotacaoLote.extend({aceite:z.literal(true),total:inteiro,chave:id});
export const pagamento = z.object({order_nsu:id, transaction_nsu:z.string().min(1).max(200), invoice_slug:z.string().min(1).max(200)});
export const video = z.object({id, video:z.string().trim().min(1).max(1000)});
export const adminAcao = z.discriminatedUnion('acao',[
  z.object({acao:z.literal('salvar'), id:id.optional(), sala:configSala}),
  z.object({acao:z.literal('clonar'), id}),
  z.object({acao:z.literal('pausar'), id}),
  z.object({acao:z.literal('retomar'), id}),
  z.object({acao:z.literal('encerrar'), id}),
  z.object({acao:z.literal('aprovar-video'), id}),
  z.object({acao:z.literal('premio-pago'), id, comprovante:z.string().trim().min(1).max(1000)}),
  z.object({acao:z.literal('reembolso-confirmado'), transacao:z.string().trim().min(1).max(200), comprovante:z.string().trim().min(1).max(1000)}),
  z.object({acao:z.literal('confirmar'), pagamento}),
  z.object({acao:z.literal('configurar-roleta'), config:configRoleta}),
  z.object({acao:z.literal('confirmar-manual'), id, valor:positivo,
    referencia:z.string().trim().min(6).max(160).regex(/^[A-Za-z0-9._-]+$/,'Informe o identificador da transação, sem espaços.')}),
]);
