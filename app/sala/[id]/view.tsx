'use client';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import type {Detalhe,Cartela,Ganhador,Perfil,Sala} from '@/lib/model';
import {api,authClient,mensagem,reais,useAtualizacoes,useSessao} from '@/lib/browser';
import {faltam} from '@/lib/grade';
import {Aviso,Premios} from '../../components/catalogo';
import Depoimento from '../../components/depoimento';
import RoletaDiaria from '../../components/roleta-diaria';

function CartelaView({cartela,sala}:{cartela:Cartela|Ganhador;sala:Sala}) {
  const falta=faltam(cartela.numeros_cartela,sala.pedras_sorteadas,sala.modo_vitoria);
  return <article className="panel cartela">
    <div className="row spread"><strong>Cartela #{String(cartela.numero_cota).padStart(2,'0')}</strong>
      {'status_pagamento' in cartela&&<span className="status">{cartela.status_pagamento}</span>}
      {'posicao' in cartela&&<span className="status">{cartela.posicao}º lugar</span>}
    </div>
    <div className="grade">{'BINGO'.split('').map(l=><strong key={l}>{l}</strong>)}
      {cartela.numeros_cartela.flat().map((n,i)=>{
        const marcada=n===null||sala.pedras_sorteadas.includes(n);
        return <div className={'celula'+(n===null?' celula-centro':marcada?' marcada':'')} key={i}
          aria-label={n===null?'Livre · Bingo da Sorte':n+(marcada?' marcado':'')}>
          {n===null?<strong>BINGO<br/>DA SORTE</strong>:n}{marcada&&n!==null&&<b aria-hidden="true">×</b>}
        </div>;
      })}
    </div>
    <div className="selo">{cartela.codigo_carimbo}</div>
    <details><summary className="muted">Assinatura SHA-256</summary><code className="selo">{cartela.assinatura_hash}</code></details>
    {falta===1&&sala.status==='SORTEANDO'&&<strong className="money">Falta 1 pedra!</strong>}
  </article>;
}
function Arena({sala}:{sala:Sala}) {
  const [som,setSom]=useState(false);
  const [agora,setAgora]=useState(0);
  const faladas=useRef(sala.pedras_sorteadas.length);
  const audio=useRef<AudioContext|null>(null);
  const ultima=sala.pedras_sorteadas.at(-1);
  useEffect(()=>{
    const timer=setInterval(()=>setAgora(Date.now()),200);
    return ()=>clearInterval(timer);
  },[]);
  useEffect(()=>{
    if(som){
      for(const pedra of sala.pedras_sorteadas.slice(faladas.current)){
        if(!('speechSynthesis' in window)){tocarSinal(audio.current);continue;}
        const voz=new SpeechSynthesisUtterance('Pedra '+pedra);
        voz.lang='pt-BR';
        voz.onerror=e=>{if(e.error!=='canceled'&&e.error!=='interrupted') tocarSinal(audio.current);};
        window.speechSynthesis.speak(voz);
      }
    }
    faladas.current=sala.pedras_sorteadas.length;
  },[som,sala.pedras_sorteadas]);
  useEffect(()=>()=>{
    if('speechSynthesis' in window) window.speechSynthesis.cancel();
    if(audio.current) void audio.current.close();
    audio.current=null;
  },[]);
  const segundos=sala.proxima_pedra_em&&agora?Math.max(0,Math.ceil((Date.parse(sala.proxima_pedra_em)-agora)/1000)):null;
  return <section className="panel section" aria-label="Arena ao vivo">
    <div className="row spread"><h2>Arena ao vivo</h2><button className="secondary" aria-pressed={som} onClick={()=>{
      if(som) {
        if('speechSynthesis' in window) window.speechSynthesis.cancel();
        if(audio.current) void audio.current.suspend();
      } else {
        if('AudioContext' in window){
          audio.current??=new AudioContext();
          void audio.current.resume();
        }
        if('speechSynthesis' in window){
          const aviso=new SpeechSynthesisUtterance('Som ativado');
          aviso.lang='pt-BR'; window.speechSynthesis.speak(aviso);
        }
      }
      setSom(!som);
    }}>{som?'Mutar som':'Ativar voz'}</button></div>
    <div className="arena">
      <div className="text-center"><div className="ball ultima" key={ultima} aria-live="polite">{ultima??'–'}</div>
        <p className="muted">{sala.status==='CONTAGEM'?'Início em '+(segundos??'–')+' s':ultima?'Última pedra':'Aguardando cartelas confirmadas'}</p></div>
      <div><h3>Histórico · {sala.pedras_sorteadas.length}/75</h3>
        <div className="pedras">{sala.pedras_sorteadas.map(n=><span key={n}>{n}</span>)}</div>
      </div>
    </div>
  </section>;
}
function tocarSinal(audio:AudioContext|null) {
  if(!audio || audio.state!=='running') return;
  const sinal=audio.createOscillator();
  const volume=audio.createGain();
  sinal.frequency.value=660;
  volume.gain.setValueAtTime(.12,audio.currentTime);
  volume.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.24);
  sinal.connect(volume).connect(audio.destination);
  sinal.start();
  sinal.stop(audio.currentTime+.24);
}
function PerfilForm({perfil,onSave}:{perfil:Perfil|null;onSave:(dados:object)=>void}) {
  return <form className="panel stack" onSubmit={e=>{
    e.preventDefault();onSave(Object.fromEntries(new FormData(e.currentTarget)));
  }}>
    <h3>{perfil?'Editar cadastro':'Complete seu cadastro'}</h3>
    <div className="fields">
      <label>Nome<input name="nome" autoComplete="name" defaultValue={perfil?.nome} required maxLength={120}/></label>
      <label>WhatsApp com DDD<input name="whatsapp" type="tel" autoComplete="tel" defaultValue={perfil?.whatsapp} required/></label>
      <label>Tipo da chave Pix<select name="tipo_chave_pix" defaultValue={perfil?.tipo_chave_pix??''}><option value="">Sem chave</option>
        {['CPF','CNPJ','EMAIL','TELEFONE','ALEATORIA'].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Chave Pix<input name="chave_pix" defaultValue={perfil?.chave_pix??''} maxLength={200}/></label>
    </div>
    <div><button>Salvar cadastro</button></div>
  </form>;
}

export default function SalaView({id}:{id:string}) {
  const usuario=useSessao();
  const [dados,setDados]=useState<Detalhe>();
  const [erro,setErro]=useState('');
  const [status,setStatus]=useState('');
  const [ocupado,setOcupado]=useState(false);
  const [aceite,setAceite]=useState(false);
  const [credito,setCredito]=useState(false);
  const [cota,setCota]=useState<number>();
  const [pagina,setPagina]=useState(0);
  const [emailCodigo,setEmailCodigo]=useState('');
  const requisicao=useRef(0);
  const retorno=useRef('');
  const modal=useRef<HTMLDialogElement>(null);
  const carregar=useCallback(()=>{
    const n=++requisicao.current;
    void api<Detalhe>('/api/bingo?sala='+encodeURIComponent(id)).then(d=>{
      if(n===requisicao.current) setDados(d);
    }).catch(e=>{if(n===requisicao.current) setErro(mensagem(e));});
  },[id]);
  useEffect(carregar,[carregar,usuario]);
  useAtualizacoes(carregar,id);
  useEffect(()=>{
    if(!usuario) return;
    const url=new URL(location.href);
    const order_nsu=url.searchParams.get('order_nsu');
    const transaction_nsu=url.searchParams.get('transaction_nsu');
    const invoice_slug=url.searchParams.get('slug');
    if(!order_nsu||!transaction_nsu||!invoice_slug||retorno.current===order_nsu) return;
    retorno.current=order_nsu;
    void api<{status:string}>('/api/bingo',null,{acao:'pagamento',dados:{order_nsu,transaction_nsu,invoice_slug}}).then(r=>{
      setStatus(r.status==='PAGO'?'Pagamento confirmado.':'Pagamento enviado para conciliação.');
      history.replaceState(null,'',url.pathname);
      carregar();
    }).catch(e=>setErro(mensagem(e)));
  },[usuario,carregar]);
  async function executar(acao:()=>Promise<void>) {
    setOcupado(true);setErro('');setStatus('');
    try { await acao();carregar(); } catch(e){setErro(mensagem(e));carregar();}
    finally{setOcupado(false);}
  }
  async function pagar(id:string) {
    const r=await api<{url:string}>('/api/bingo',null,{acao:'checkout',id});
    location.assign(r.url);
  }
  async function emitir(escolhida?:number) {
    const c=await api<Cartela & {checkoutAutomatico:boolean}>('/api/bingo',null,{acao:'reserva',dados:{sala:id,cota:escolhida,credito,aceite}});
    setCota(undefined);
    setCredito(false);
    setAceite(false);
    if(c.status_pagamento==='PENDENTE'&&c.checkoutAutomatico) await pagar(c.id);
    else if(c.status_pagamento==='PENDENTE') setStatus('Cota reservada. Combine o pagamento com a organização e informe o código da reserva antes do vencimento.');
    else setStatus('Cartela confirmada. Confira em Minhas cartelas.');
  }
  async function login(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    await executar(async()=>{
      if(emailCodigo) {
        const {error}=await authClient.signIn.emailOtp({email:emailCodigo,otp:String(form.get('otp')).trim()});
        if(error) throw new Error(error.message||'Não foi possível validar o código.');
        setEmailCodigo('');
        setStatus('Você entrou na sua conta.');
        return;
      }
      const email=String(form.get('email')).trim();
      const {error}=await authClient.emailOtp.sendVerificationOtp({email,type:'sign-in'});
      if(error) throw new Error(error.message||'Não foi possível enviar o código.');
      setEmailCodigo(email);
      setStatus('Digite o código enviado para seu e-mail.');
    });
  }
  if(!dados) return <p className={erro?'error':'muted'}>{erro||'Carregando rodada…'}</p>;
  const {sala,cotas,cartelas,ganhadores,meusPremios,perfil}=dados;
  const ocupadas=new Map(cotas.map(c=>[c.numero_cota,c.status_pagamento]));
  const inicio=Math.min(pagina,Math.floor((sala.capacidade-1)/100))*100;
  const fim=Math.min(inicio+100,sala.capacidade);
  return <>
    <div className="eyebrow">{sala.codigo_grupo||sala.status}</div>
    <h1 className="room-title">{sala.titulo}</h1>
    <div className="row"><span className="status">{sala.status}</span><span className="muted">{sala.confirmadas}/{sala.capacidade} confirmadas</span></div>
    {erro&&<p role="alert" className="error">{erro}</p>}{status&&<p role="status" className="notice">{status}</p>}
    <section className="section"><h2>Premiação</h2><Premios sala={sala}/></section>
    <section className="section stack">
      <h2>{sala.status==='ABERTA'?'Escolha sua cartela':'Cartelas da rodada'}</h2>
      <div className="row spread"><strong className="money">{sala.valor_cartela_centavos?reais(sala.valor_cartela_centavos):'Rodada grátis'}</strong>
        <span className="status">{sala.status==='ABERTA'?`${sala.disponiveis} de ${sala.capacidade} disponíveis`:'Reservas fechadas'}</span></div>
      {sala.status==='ABERTA'&&<Aviso/>}
      <div className="cotas">{Array.from({length:fim-inicio},(_,i)=>{
        const numero=inicio+i+1; const situacao=ocupadas.get(numero);
        const estado=situacao==='PENDENTE'?'Reservada':situacao?'Confirmada':'Livre';
        return <button type="button" className="secondary cota-opcao" data-situacao={situacao??'LIVRE'}
          aria-pressed={numero===cota} disabled={!!situacao||sala.status!=='ABERTA'} key={numero} onClick={()=>setCota(numero)}>
          <strong>Cartela #{String(numero).padStart(2,'0')}</strong><span>{estado}</span>
        </button>;
      })}</div>
      {sala.capacidade>100&&<div className="row">
        <button className="secondary" disabled={inicio===0} onClick={()=>setPagina(inicio/100-1)}>Anteriores</button>
        <span>{inicio+1}–{fim} de {sala.capacidade}</span>
        <button className="secondary" disabled={fim===sala.capacidade} onClick={()=>setPagina(inicio/100+1)}>Próximas</button>
      </div>}
      <div className="row legenda-cotas" aria-label="Legenda das cotas">
        <span data-situacao="LIVRE">Disponível</span><span data-situacao="PENDENTE">Reservada</span><span data-situacao="PAGO">Confirmada</span>
      </div>
      {sala.status==='ABERTA'&&(!usuario||!perfil)&&<a href="#acesso-jogador" className="btn">{usuario?'Completar cadastro para reservar':'Entrar ou criar conta para reservar'}</a>}
      {sala.status==='ABERTA'&&usuario&&perfil&&<>
        <label className="row"><input type="checkbox" checked={aceite} onChange={e=>setAceite(e.target.checked)}/> Li os avisos e aceito participar voluntariamente.</label>
        {sala.valor_cartela_centavos>0&&<label className="row"><input type="checkbox" checked={credito} disabled={!perfil.creditos_cartela} onChange={e=>setCredito(e.target.checked)}/> Usar crédito grátis ({perfil.creditos_cartela} disponíveis)</label>}
        {sala.valor_cartela_centavos>0&&<p className="muted">Um benefício disponível da roleta é aplicado no servidor ao reservar. O valor final aparece no pagamento.</p>}
        <div className="row"><button disabled={ocupado||!aceite||!cota||ocupadas.has(cota)} onClick={()=>void executar(()=>emitir(cota))}>Reservar cartela {cota?'#'+String(cota).padStart(2,'0'):''}</button>
          <button className="secondary" disabled={ocupado||!aceite||cotas.length>=sala.capacidade} onClick={()=>void executar(()=>emitir())}>Aleatório Rápido</button></div>
      </>}
    </section>
    {!usuario&&<form id="acesso-jogador" className="panel stack" onSubmit={login}>
      <h3>{sala.status==='ENCERRADA'?'Entre para enviar depoimento':'Entre ou crie sua conta por e-mail'}</h3>
      {emailCodigo?<label>Código enviado para {emailCodigo}<input name="otp" inputMode="numeric" autoComplete="one-time-code" required/></label>
        :<label>E-mail<input name="email" type="email" required autoComplete="email"/></label>}
      <div className="row"><button disabled={ocupado}>{emailCodigo?'Confirmar código':'Receber código de acesso'}</button>
        {emailCodigo&&<button type="button" className="secondary" onClick={()=>setEmailCodigo('')}>Usar outro e-mail</button>}
      </div>
    </form>}
    {usuario&&<section id="acesso-jogador" className="section">
      {perfil?<details><summary className="muted">Meu perfil · {perfil.creditos_cartela} crédito(s)</summary>
        <PerfilForm perfil={perfil} onSave={dados=>void executar(async()=>{await api('/api/bingo',null,{acao:'perfil',dados});setStatus('Cadastro salvo.');})}/>
      </details>:<PerfilForm perfil={null} onSave={dados=>void executar(async()=>{await api('/api/bingo',null,{acao:'perfil',dados});setStatus('Cadastro salvo.');})}/>}
      <button className="secondary mt-3" disabled={ocupado} onClick={()=>void executar(async()=>{
        const {error}=await authClient.signOut();
        if(error) throw new Error(error.message||'Não foi possível sair.');
      })}>Sair</button>
    </section>}
    <Arena sala={sala}/>
    {usuario&&<RoletaDiaria key={usuario} revisao={cartelas.map(c=>c.id+':'+c.status_pagamento).join(',')}/>}
    {usuario&&cartelas.length>0&&<section className="section"><h2>Minhas cartelas</h2><div className="grid-cards">
      {cartelas.map(c=><div className="stack" key={c.id}><CartelaView cartela={c} sala={sala}/>
        {c.status_pagamento==='PENDENTE'&&(dados.checkoutAutomatico
          ?<button disabled={ocupado} onClick={()=>void executar(()=>pagar(c.id))}>Pagar {reais(c.valor_centavos)}</button>
          :<div className="panel stack"><p>Combine o pagamento de {reais(c.valor_centavos)} com a organização. A cota será confirmada após a conferência.</p>
            <p>Código da reserva <code className="selo">{c.id}</code></p>
            {c.expira_em&&<p>Vence em {new Date(c.expira_em).toLocaleString('pt-BR')}</p>}
          </div>)}
      </div>)}
    </div></section>}
    {!!meusPremios.length&&usuario&&<section className="section"><h2>Meus prêmios</h2>
      {meusPremios.map(g=><form className="panel stack" key={g.id} onSubmit={e=>{
        e.preventDefault();const video=String(new FormData(e.currentTarget).get('video'));
        void executar(async()=>{await api('/api/bingo',null,{acao:'video',dados:{id:g.id,video}});setStatus('Depoimento enviado.');});
      }}><h3>{g.posicao}º lugar · {reais(g.valor_premio_centavos)}</h3>
        {g.video_aprovado?<p>Depoimento aprovado · 1 crédito recebido.</p>:<>
          <label>Link ou referência do vídeo<textarea name="video" defaultValue={g.video_url_ou_nota??''} maxLength={1000} required/></label>
          <div><button disabled={ocupado}>Enviar depoimento</button></div></>}
      </form>)}
    </section>}
    {sala.status==='ENCERRADA'&&<section className="section"><h2>Resultado oficial</h2>
      {sala.encerramento_manual&&<p className="notice">Rodada encerrada pelo operador. As pedras e os prêmios já registrados estão preservados.</p>}
      <div className="stack">{ganhadores.map(g=><article className="panel" key={g.id}><strong>{g.posicao}º lugar · {reais(g.valor_premio_centavos)}</strong>
        <p>Pedra {g.pedra_vitoria} · {g.qtd_pedras_no_momento} pedras chamadas · Pix {g.status_pix_saida.toLowerCase()}</p>
        {g.video_aprovado&&g.video_url_ou_nota&&<Depoimento valor={g.video_url_ou_nota} label="Ver depoimento aprovado"/>}
      </article>)}
      {!!ganhadores.length&&<div><button onClick={()=>modal.current?.showModal()}>Comparar cartelas premiadas</button></div>}
      </div>
      <dialog ref={modal} aria-labelledby="titulo-cartelas"><div className="row spread">
        <h2 id="titulo-cartelas">Cartelas premiadas</h2><form method="dialog"><button className="secondary">Fechar</button></form></div>
        <div className="grid-cards">{ganhadores.map(g=><CartelaView key={g.id} cartela={g} sala={{...sala,pedras_sorteadas:sala.pedras_sorteadas.slice(0,g.qtd_pedras_no_momento)}}/>)}</div>
      </dialog>
    </section>}
  </>;
}
