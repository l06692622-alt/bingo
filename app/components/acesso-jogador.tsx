'use client';
import {useState,type FormEvent} from 'react';
import {api,authClient,mensagem} from '@/lib/browser';
import type {SessaoJogador} from '@/lib/model';

export default function AcessoJogador({jogador,atualizar}:{jogador:SessaoJogador|null;atualizar:(jogador:SessaoJogador|null)=>void}){
  const [ocupado,setOcupado]=useState(false);
  const [erro,setErro]=useState('');
  const [emailCodigo,setEmailCodigo]=useState('');
  const [verificando,setVerificando]=useState(false);
  const [erroCodigo,setErroCodigo]=useState('');
  async function entrar(evento:FormEvent<HTMLFormElement>){
    evento.preventDefault();
    const dados=new FormData(evento.currentTarget);
    setOcupado(true);setErro('');
    try {
      const resposta=await api<{jogador:SessaoJogador}>('/api/jogador',null,{nome:dados.get('nome'),email:dados.get('email')});
      atualizar(resposta.jogador);
    }catch(e){setErro(mensagem(e));}
    finally{setOcupado(false);}
  }
  async function entrarVerificado(evento:FormEvent<HTMLFormElement>){
    evento.preventDefault();
    const dados=new FormData(evento.currentTarget);
    setVerificando(true);setErroCodigo('');
    try{
      if(emailCodigo){
        const {error}=await authClient.signIn.emailOtp({email:emailCodigo,otp:String(dados.get('otp')).trim()});
        if(error) throw new Error(error.message||'Não foi possível validar o código.');
        const {jogador}=await api<{jogador:SessaoJogador|null}>('/api/jogador');
        if(!jogador) throw new Error('A sessão por e-mail não está disponível.');
        atualizar(jogador);setEmailCodigo('');
      }else{
        const email=String(dados.get('email')).trim();
        const {error}=await authClient.emailOtp.sendVerificationOtp({email,type:'sign-in'});
        if(error) throw new Error(error.message||'Não foi possível enviar o código.');
        setEmailCodigo(email);
      }
    }catch(e){setErroCodigo(mensagem(e));}
    finally{setVerificando(false);}
  }
  async function sair(){
    if(jogador?.tipo==='navegador'&&!window.confirm('Sair encerra sua sessão. O e-mail sozinho não recupera cartelas ou créditos deste navegador. Deseja sair?')) return;
    setOcupado(true);setErro('');
    try{
      if(jogador?.tipo==='neon'){
        const {error}=await authClient.signOut();
        if(error) throw new Error(error.message||'Não foi possível sair.');
      }else{
        const r=await fetch('/api/jogador',{method:'DELETE'});
        if(!r.ok) throw new Error('Não foi possível encerrar a sessão.');
      }
      atualizar(null);
    }catch(e){setErro(mensagem(e));}
    finally{setOcupado(false);}
  }
  if(jogador) return <section id="acesso-jogador" className="panel stack">
    <div className="row spread"><p>Olá, <strong>{jogador.nome}</strong>.</p>
      <button className="secondary" disabled={ocupado} onClick={()=>void sair()}>Sair</button></div>
    {erro&&<p className="error" role="alert">{erro}</p>}
  </section>;
  return <section id="acesso-jogador" className="panel stack">
    <h2>Acesso do jogador</h2>
    <form className="stack" onSubmit={entrar}>
      <div className="fields">
        <label>Nome<input name="nome" type="text" autoComplete="name" required minLength={2} maxLength={120}/></label>
        <label>E-mail<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
      </div>
      <p className="muted">Use este navegador para voltar às suas cartelas e créditos.</p>
      {erro&&<p className="error" role="alert">{erro}</p>}
      <div><button disabled={ocupado}>{ocupado?'Entrando…':'Entrar agora'}</button></div>
    </form>
    <details>
      <summary>Acessar conta verificada por código</summary>
      <form className="stack" onSubmit={entrarVerificado}>
        {emailCodigo?<label>Código enviado para {emailCodigo}<input name="otp" inputMode="numeric" autoComplete="one-time-code" required/></label>
          :<label>E-mail da conta verificada<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>}
        {erroCodigo&&<p className="error" role="alert">{erroCodigo}</p>}
        <div className="row">
          <button className="secondary" disabled={verificando}>{emailCodigo?'Confirmar código':'Enviar código'}</button>
          {emailCodigo&&<button className="secondary" type="button" onClick={()=>setEmailCodigo('')}>Alterar e-mail</button>}
        </div>
      </form>
    </details>
  </section>;
}
