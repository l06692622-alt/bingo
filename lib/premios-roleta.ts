import {z} from 'zod';

export const tiposRoleta=['PERCENTUAL','CARTELA','FIXO','NADA'] as const;
export const premioRoleta=z.object({
  tipo:z.enum(tiposRoleta),
  valor:z.number().int().min(0).max(999999999),
  peso:z.number().int().min(0).max(10000),
}).refine(({tipo,valor})=>tipo==='PERCENTUAL'?valor>=1&&valor<=100:tipo==='FIXO'?valor>=1:valor===0,'Valor incompatível com o tipo de prêmio.');

export const configRoleta=z.object({
  ativa:z.boolean(),
  premios:z.array(premioRoleta).min(1).max(4),
}).refine(c=>new Set(c.premios.map(p=>p.tipo)).size===c.premios.length,'Cada tipo de prêmio só pode aparecer uma vez.')
  .refine(c=>!c.ativa||c.premios.some(p=>p.peso>0),'A roleta ativa precisa de ao menos um prêmio com peso positivo.');

export type ConfigRoleta=z.infer<typeof configRoleta>;
export type PremioRoleta=Pick<z.infer<typeof premioRoleta>,'tipo'|'valor'>;

export function precoComPremio(preco:number,premio:PremioRoleta) {
  if(premio.tipo==='NADA') return preco;
  const desconto=premio.tipo==='CARTELA'?preco:premio.tipo==='PERCENTUAL'?Math.round(preco*premio.valor/100):premio.valor;
  const saldo=Math.max(0,preco-desconto);
  return saldo===0?0:Math.min(preco,Math.max(100,saldo));
}
