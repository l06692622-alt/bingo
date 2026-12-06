import {precoComPremio,type PremioRoleta} from './premios-roleta';

export function precificarLote(cotas:number[],unitario:number,creditos:number,premio?:PremioRoleta){
  let usados=0;
  let desconto=0;
  let aplicouPremio=false;
  const itens=[...cotas].sort((a,b)=>a-b).map(cota=>{
    const credito=unitario>0&&usados<creditos;
    if(credito){usados++;return {cota,credito,valor:0,roleta:false};}
    const valor=premio&&!aplicouPremio?precoComPremio(unitario,premio):unitario;
    const roleta=valor<unitario;
    if(roleta){aplicouPremio=true;desconto=unitario-valor;}
    return {cota,credito,valor,roleta};
  });
  return {itens,subtotal:cotas.length*unitario,total:itens.reduce((s,i)=>s+i.valor,0),creditos:usados,desconto};
}
export type CotacaoLote=ReturnType<typeof precificarLote>;
