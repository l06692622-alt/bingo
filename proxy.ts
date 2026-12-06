import {randomBytes} from 'node:crypto';
import {NextResponse,type NextRequest} from 'next/server';

export default function proxy(request:NextRequest) {
  const nonce=randomBytes(18).toString('base64');
  const desenvolvimento=process.env.NODE_ENV!=='production';
  const realtime=URL.parse(process.env.NEON_REALTIME_URL??'');
  const conecta=realtime?.protocol==='https:' ? ' '+realtime.origin+' wss://'+realtime.host : '';
  const csp=[
    "default-src 'self'",
    "script-src 'self' 'nonce-"+nonce+"' 'strict-dynamic'"+(desenvolvimento?" 'unsafe-eval'":""),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'"+conecta+(desenvolvimento?" ws://localhost:* ws://127.0.0.1:*":""),
    "media-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
  const headers=new Headers(request.headers);
  headers.set('Content-Security-Policy',csp);
  const response=NextResponse.next({request:{headers}});
  response.headers.set('Content-Security-Policy',csp);
  response.headers.set('Cache-Control','private, no-store');
  return response;
}

export const config={matcher:['/((?!api|_next/static|_next/image|favicon.ico).*)']};
