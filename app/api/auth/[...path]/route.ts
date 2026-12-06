import {neonAuth} from '@/lib/neon-auth';
import {Falha} from '@/lib/db';
import {mesmaOrigem} from '@/lib/auth';
import {endpoint,lerJson} from '@/lib/http';
import {limitar,origemIp} from '@/lib/limites';
import {z} from 'zod';

type Context = {params:Promise<{path:string[]}>};
export const dynamic='force-dynamic';

const email=z.email().max(254);
const enviarOtp=z.strictObject({email,type:z.literal('sign-in')});
const entrarOtp=z.strictObject({email,otp:z.string().regex(/^\d{4,10}$/)});

export function GET(req:Request,context:Context) {
  return endpoint(async req=>{
    if((await context.params).path.join('/')!=='get-session') throw new Falha('Rota não encontrada.',404);
    return neonAuth().handler().GET(req,context);
  })(req);
}

export function POST(req:Request,context:Context) {
  return endpoint(async req=>{
    mesmaOrigem(req);
    const caminho=(await context.params).path.join('/');
    if(!['email-otp/send-verification-otp','sign-in/email-otp','sign-out'].includes(caminho))
      throw new Falha('Rota não encontrada.',404);
    await limitar('auth-ip',origemIp(req),45,60);
    const headers=new Headers(req.headers);
    headers.delete('content-length');
    if(caminho==='sign-out') return neonAuth().handler().POST(new Request(req.url,{method:'POST',headers}),context);
    const envio=caminho==='email-otp/send-verification-otp';
    const dados=(envio?enviarOtp:entrarOtp).parse(await lerJson(req,4096));
    await limitar(envio?'auth-enviar-otp':'auth-validar-otp',dados.email.toLowerCase(),envio?5:10,600);
    return neonAuth().handler().POST(new Request(req.url,{method:'POST',headers,body:JSON.stringify(dados)}),context);
  })(req);
}
