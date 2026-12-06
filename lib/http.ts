import {ZodError} from 'zod';
import {Falha} from './db';

export function endpoint<T>(fn:(req:Request)=>Promise<T>) {
  return async (req:Request) => {
    try {
      return Response.json(await fn(req) ?? {ok:true},{headers:{'Cache-Control':'no-store'}});
    } catch(err) {
      if (err instanceof Falha) return Response.json({erro:err.message},{status:err.status});
      if (err instanceof ZodError || err instanceof SyntaxError) {
        const mensagem = err instanceof ZodError ? err.issues[0]?.message : 'JSON inválido';
        return Response.json({erro:mensagem??'Dados inválidos.'},{status:400});
      }
      if (err && typeof err==='object' && 'code' in err && err.code==='23505')
        return Response.json({erro:'Este registro já está em uso.'},{status:409});
      console.error('Falha na rota',new URL(req.url).pathname,err instanceof Error?err.name:'Erro');
      return Response.json({erro:'Serviço temporariamente indisponível.'},{status:500});
    }
  };
}
