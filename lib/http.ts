import {ZodError} from 'zod';
import {Falha} from './db';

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

function respostaErro(erro:string,status:number,headers?:HeadersInit) {
  const response=Response.json({erro},{status,headers});
  response.headers.set('Cache-Control','no-store');
  return response;
}

export function endpoint<T>(fn:(req:Request)=>Promise<T>) {
  return async (req:Request) => {
    try {
      const resultado=await fn(req);
      const response=resultado instanceof Response
        ? new Response(resultado.body,{status:resultado.status,headers:resultado.headers})
        : Response.json(resultado??{ok:true});
      response.headers.set('Cache-Control','no-store');
      return response;
    } catch(err) {
      if (err instanceof Falha) return respostaErro(err.message,err.status,err.headers);
      if (err instanceof ZodError || err instanceof SyntaxError) {
        const mensagem = err instanceof ZodError ? err.issues[0]?.message : 'JSON inválido';
        return respostaErro(mensagem??'Dados inválidos.',400);
      }
      const codigo = err && typeof err==='object' && 'code' in err ? String(err.code) : '';
      if (codigo==='23505')
        return respostaErro('Este registro já está em uso.',409);
      const tipo = err instanceof Error ? err.name : 'Erro';
      console.error('Falha na rota',new URL(req.url).pathname,codigo||tipo);
      if(['42P01','42703','3F000','42501'].includes(codigo))
        return respostaErro('O banco precisa da configuração inicial ou de uma atualização. Tente novamente mais tarde.',503);
      if(codigo.startsWith('08') || ['28P01','28000','57P01','57P03','53300','ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENOTFOUND','EAI_AGAIN'].includes(codigo)
        || (err instanceof Error && /timeout|connection terminated/i.test(err.message)))
        return respostaErro('Banco temporariamente indisponível. Tente novamente em instantes.',503);
      return respostaErro('Serviço temporariamente indisponível.',500);
    }
  };
}
