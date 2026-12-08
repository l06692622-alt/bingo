'use client';
import {useState,type FormEvent} from 'react';
import {api,authClient,mensagem} from '@/lib/browser';
import type {SessaoJogador} from '@/lib/model';

type Props={
  jogador:SessaoJogador|null;
  navegador?:SessaoJogador|null;
  atualizar:(jogador:SessaoJogador|null)=>void;
  recarregar?:()=>Promise<{jogador:SessaoJogador|null;navegador:SessaoJogador|null}>;
};

export default function AcessoJogador({jogador,navegador=null,atualizar,recarregar}:Props){
  const [ocupado,setOcupado]=useState(false);
  const [erro,setErro]=useState('');
  const [aviso,setAviso]=useState('');
  const [emailCodigo,setEmailCodigo]=useState('');
  const [verificando,setVerificando]=useState(false);
  const [erroCodigo,setErroCodigo]=useState('');

  async function sessaoAtual(){
    if(recarregar) return recarregar();
    return api<{jogador:SessaoJogador|null;navegador:SessaoJogador|null}>('/api/jogador');
  }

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
    setVerificando(true);setErroCodigo('');setAviso('');
    try{
      if(emailCodigo){
        const {error}=await authClient.signIn.emailOtp({email:emailCodigo,otp:String(dados.get('otp')).trim()});
        if(error) throw new Error(error.message||'Não foi possível validar o código.');
        const sessao=await sessaoAtual();
        if(!sessao.jogador) throw new Error('A sessão por e-mail não está disponível.');
        if(sessao.navegador&&sessao.navegador.id!==sessao.jogador.id){
          try{
            await api('/api/jogador/vincular',null,{});
            setAviso('Conta verificada. As cartelas, os créditos e os prêmios deste navegador foram importados.');
            await sessaoAtual();
          }catch(e){
            setAviso('Você entrou com o e-mail verificado, mas a conta deste navegador não pôde ser importada agora: '+mensagem(e));
          }
        }
        atualizar(sessao.jogador);
        setEmailCodigo('');
      }else{
        const email=String(dados.get('email')).trim();
        const {error}=await authClient.emailOtp.sendVerificationOtp({email,type:'sign-in'});
        if(error) throw new Error(error.message||'Não foi possível enviar o código.');
        setEmailCodigo(email);
      }
    }catch(e){setErroCodigo(mensagem(e));}
    finally{setVerificando(false);}
  }

  async function vincularNavegador(){
    setOcupado(true);setErro('');setAviso('');
    try{
      const resultado=await api<{vinculada:boolean}>('/api/jogador/vincular',null,{});
      const sessao=await sessaoAtual();
      atualizar(sessao.jogador);
      setAviso(resultado.vinculada
        ?'Conta deste navegador importada. Agora suas cartelas e créditos acompanham o e-mail verificado.'
        :'Esta conta do navegador já está vinculada.');
    }catch(e){setErro(mensagem(e));}
    finally{setOcupado(false);}
  }

  async function sair(){
    if(jogador?.tipo==='navegador'&&!window.confirm('Sair encerra sua sessão. O e-mail sozinho não recupera cartelas ou créditos deste navegador. Deseja sair?')) return;
    setOcupado(true);setErro('');
    try{
      if(jogador?.tipo==='neon'){
        const {error}=await authClient.signOut();
        if(error) throw new Error(error.message||'Não foi possível sair.');
      }
      // Também encerra a sessão local. Sem isso, depois de vincular as contas
      // o cookie do navegador manteria o jogador autenticado após o signOut.
      const r=await fetch('/api/jogador',{method:'DELETE'});
      if(!r.ok) throw new Error('Não foi possível encerrar a sessão.');
      atualizar(null);
    }catch(e){setErro(mensagem(e));}
    finally{setOcupado(false);}
  }

  const pendente=jogador?.tipo==='neon'&&navegador&&navegador.id!==jogador.id;
  if(jogador) return <section id="acesso-jogador" className="panel stack">
    <div className="row spread"><p>Olá, <strong>{jogador.nome}</strong>.</p>
      <button className="secondary" disabled={ocupado} onClick={()=>void sair()}>Sair</button></div>
    <p className="muted">{jogador.tipo==='neon'
      ?'Conta verificada por e-mail. Suas cartelas e créditos podem ser recuperados em outro dispositivo.'
      :'Esta conta existe somente neste navegador. Vincule um e-mail verificado para recuperá-la em outro dispositivo.'}</p>
    {pendente&&<div className="notice stack">
      <p>Encontramos uma conta deste navegador com cartelas, créditos ou prêmios.</p>
      <div><button disabled={ocupado} onClick={()=>void vincularNavegador()}>Importar dados deste navegador</button></div>
    </div>}
    {jogador.tipo==='navegador'&&<details open>
      <summary>Vincular e-mail verificado</summary>
      <form className="stack" onSubmit={entrarVerificado}>
        {emailCodigo?<label>Código enviado para {emailCodigo}<input name="otp" inputMode="numeric" autoComplete="one-time-code" required/></label>
          :<label>E-mail<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>}
        {erroCodigo&&<p className="error" role="alert">{erroCodigo}</p>}
        <div className="row">
          <button className="secondary" disabled={verificando}>{emailCodigo?'Confirmar e vincular':'Enviar código'}</button>
          {emailCodigo&&<button className="secondary" type="button" onClick={()=>setEmailCodigo('')}>Alterar e-mail</button>}
        </div>
      </form>
    </details>}
    {aviso&&<p className="notice" role="status">{aviso}</p>}
    {erro&&<p className="error" role="alert">{erro}</p>}
  </section>;

  return <section id="acesso-jogador" className="panel stack">
    <h2>Acesso do jogador</h2>
    <form className="stack" onSubmit={entrarVerificado}>
      <h3>Entrar com e-mail verificado</h3>
      <p className="muted">Recomendado. O código confirma o e-mail e permite recuperar cartelas e créditos em outro dispositivo.</p>
      {emailCodigo?<label>Código enviado para {emailCodigo}<input name="otp" inputMode="numeric" autoComplete="one-time-code" required/></label>
        :<label>E-mail<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>}
      {erroCodigo&&<p className="error" role="alert">{erroCodigo}</p>}
      <div className="row">
        <button disabled={verificando}>{emailCodigo?'Confirmar código':'Enviar código'}</button>
        {emailCodigo&&<button className="secondary" type="button" onClick={()=>setEmailCodigo('')}>Alterar e-mail</button>}
      </div>
    </form>
    {aviso&&<p className="notice" role="status">{aviso}</p>}
    {erro&&<p className="error" role="alert">{erro}</p>}
    <details>
      <summary>Entrar sem código (somente neste navegador)</summary>
      <form className="stack" onSubmit={entrar}>
        <div className="fields">
          <label>Nome<input name="nome" type="text" autoComplete="name" required minLength={2} maxLength={120}/></label>
          <label>E-mail<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
        </div>
        <p className="muted">A sessão vale por 30 dias neste navegador. Se você limpar os cookies, não há recuperação automática. Depois de entrar, vincule um e-mail verificado.</p>
        <div><button className="secondary" disabled={ocupado}>{ocupado?'Entrando…':'Entrar agora'}</button></div>
      </form>
    </details>
  </section>;
}
