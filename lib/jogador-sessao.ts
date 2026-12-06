import {createHash,randomBytes} from 'node:crypto';
import {NextResponse} from 'next/server';
import {query,transaction} from './db';
import type {SessaoJogador} from './model';

const duracao=30*24*60*60;
const formato=/^[A-Za-z0-9_-]{43}$/;
const seguro=process.env.NODE_ENV==='production';
const nomeCookie=seguro?'__Host-bingo_jogador':'bingo_jogador';
const opcoes={path:'/',httpOnly:true,secure:seguro,sameSite:'lax' as const};

function assinatura(req:Request){
  const token=req.headers.get('cookie')?.split(';').map(item=>item.trim())
    .find(item=>item.startsWith(nomeCookie+'='))?.slice(nomeCookie.length+1);
  return token&&formato.test(token)?hash(token):null;
}
function hash(token:string){return createHash('sha256').update(token).digest('hex');}

export async function buscarSessaoJogador(req:Request):Promise<SessaoJogador|null>{
  const anterior=assinatura(req);
  if(!anterior) return null;
  const {rows:[jogador]}=await query<{id:string;nome:string}>(`select u.id,u.nome from jogador_sessoes s
    join usuarios u on u.id=s.usuario_id where s.assinatura=$1 and s.expira_em>clock_timestamp()`,[anterior]);
  return jogador?{...jogador,tipo:'navegador'}:null;
}

export async function abrirSessaoJogador(req:Request,dados:{nome:string;email:string}){
  const token=randomBytes(32).toString('base64url');
  const anterior=assinatura(req);
  const jogador=await transaction(async db=>{
    const existente=anterior?await db.query<{usuario_id:string}>(`delete from jogador_sessoes
      where assinatura=$1 and expira_em>clock_timestamp() returning usuario_id`,[anterior]):null;
    const uid=existente?.rows[0]?.usuario_id;
    const {rows:[u]}=uid
      ?await db.query<{id:string;nome:string}>(`update usuarios set nome=$2,email_declarado=$3
        where id=$1 returning id,nome`,[uid,dados.nome,dados.email])
      :await db.query<{id:string;nome:string}>(`insert into usuarios(id,nome,email_declarado)
        values(gen_random_uuid(),$1,$2) returning id,nome`,[dados.nome,dados.email]);
    await db.query(`insert into jogador_sessoes(assinatura,usuario_id,expira_em)
      values($1,$2,clock_timestamp()+$3::int*interval '1 second')`,[hash(token),u.id,duracao]);
    return {...u,tipo:'navegador'} satisfies SessaoJogador;
  });
  const response=NextResponse.json({jogador});
  response.cookies.set(nomeCookie,token,{...opcoes,maxAge:duracao});
  return response;
}

export async function fecharSessaoJogador(req:Request){
  const anterior=assinatura(req);
  if(anterior) await query('delete from jogador_sessoes where assinatura=$1',[anterior]);
  const response=NextResponse.json({ok:true});
  response.cookies.set(nomeCookie,'',{...opcoes,maxAge:0});
  return response;
}
