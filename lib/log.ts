type Nivel='info'|'warn'|'error';

const sensivel=/segredo|secret|token|senha|password|authorization|cookie|chave_pix|whatsapp|e-?mail|telefone/i;

function limpar(valor:unknown,profundidade=0):unknown {
  if(profundidade>4) return '[limite]';
  if(valor===null||valor===undefined||typeof valor==='number'||typeof valor==='boolean') return valor;
  if(typeof valor==='string') return valor.length>300?valor.slice(0,300)+'…':valor;
  if(valor instanceof Error) return {nome:valor.name,mensagem:valor.message};
  if(Array.isArray(valor)) return valor.slice(0,20).map(item=>limpar(item,profundidade+1));
  if(typeof valor==='object') {
    const saida:Record<string,unknown>={};
    for(const [chave,item] of Object.entries(valor as Record<string,unknown>)) {
      saida[chave]=sensivel.test(chave)?'[protegido]':limpar(item,profundidade+1);
    }
    return saida;
  }
  return String(valor);
}

export function logEvento(nivel:Nivel,evento:string,dados:Record<string,unknown>={}) {
  const linha=JSON.stringify({ts:new Date().toISOString(),nivel,evento,...limpar(dados) as object});
  if(nivel==='error') console.error(linha);
  else if(nivel==='warn') console.warn(linha);
  else console.info(linha);
}

export function erroResumido(error:unknown) {
  if(!(error instanceof Error)) return {nome:'Erro'};
  const codigo=typeof error==='object'&&'code' in error?String(error.code):undefined;
  return {nome:error.name,mensagem:error.message,codigo};
}
