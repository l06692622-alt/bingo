import {randomUUID} from 'node:crypto';
import {ZodError} from 'zod';
import {Falha} from './db';
import {erroResumido,logEvento} from './log';

export async function lerJson(req:Request,limite=32768):Promise<unknown> {
  if(req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json')
    throw new Falha('Envie o corpo da solicitação como JSON.',415);
  const reader=req.body?.getReader();
  if(!reader) throw new Falha('O corpo JSON é obrigatório.');
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let bytes=0;
  let texto='';
  try {
    for(;;) {
      const {done,value}=await reader.read();
      if(done) break;
      bytes+=value.byteLength;
      if(bytes>limite) {
        await reader.cancel().catch(()=>{});
        throw new Falha('Corpo da solicitação acima do limite.',413);
      }
      texto+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(texto+decoder.decode());
  } catch(error) {
    if(error instanceof Falha) throw error;
    throw new Falha('Corpo JSON inválido.');
  } finally {
    reader.releaseLock();
  }
}

function respostaErro(erro:string,status:number,requestId:string,headers?:HeadersInit) {
  const response=Response.json({erro,requisicao:requestId},{status,headers});
  response.headers.set('Cache-Control','no-store');
  response.headers.set('X-Request-Id',requestId);
  return response;
}

export function endpoint<T>(fn:(req:Request)=>Promise<T>) {
  return async (req:Request) => {
    const requestId=randomUUID();
    const inicio=Date.now();
    const rota=new URL(req.url).pathname;
    try {
      const resultado=await fn(req);
      const response=resultado instanceof Response
        ? new Response(resultado.body,{status:resultado.status,headers:resultado.headers})
        : Response.json(resultado??{ok:true});
      response.headers.set('Cache-Control','no-store');
      response.headers.set('X-Request-Id',requestId);
      return response;
    } catch(err) {
      const duracao=Date.now()-inicio;
      if (err instanceof Falha) {
        if(err.status>=500) logEvento('error','rota_falhou',{requisicao:requestId,metodo:req.method,rota,status:err.status,duracao,erro:err.message});
        return respostaErro(err.message,err.status,requestId,err.headers);
      }
      if (err instanceof ZodError || err instanceof SyntaxError) {
        const mensagem = err instanceof ZodError ? err.issues[0]?.message : 'JSON inválido';
        return respostaErro(mensagem??'Dados inválidos.',400,requestId);
      }
      const codigo = err && typeof err==='object' && 'code' in err ? String(err.code) : '';
      const resumo=erroResumido(err);
      logEvento('error','rota_falhou',{requisicao:requestId,metodo:req.method,rota,status:500,duracao,codigo,...resumo});
      if (codigo==='23505')
        return respostaErro('Este registro já está em uso.',409,requestId);
      if(['42P01','42703','3F000','42501'].includes(codigo))
        return respostaErro('O banco precisa da configuração inicial ou de uma atualização. Tente novamente mais tarde.',503,requestId);
      if(codigo.startsWith('08') || ['28P01','28000','57P01','57P03','53300','ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENOTFOUND','EAI_AGAIN'].includes(codigo)
        || (err instanceof Error && /timeout|connection terminated/i.test(err.message)))
        return respostaErro('Banco temporariamente indisponível. Tente novamente em instantes.',503,requestId);
      return respostaErro('Serviço temporariamente indisponível.',500,requestId);
    }
  };
}
