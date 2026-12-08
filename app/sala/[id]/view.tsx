'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import type {Detalhe,Cartela,Ganhador,Perfil,Sala} from '@/lib/model';
import {ApiErro,api,mensagem,reais,useAtualizacoes,useSessao} from '@/lib/browser';
import {faltam} from '@/lib/grade';
import {Aviso,Premios} from '../../components/catalogo';
import Depoimento from '../../components/depoimento';
import RoletaDiaria from '../../components/roleta-diaria';
import AcessoJogador from '../../components/acesso-jogador';
import PedraOito from '../../components/pedra-oito';
import GloboSorteio from '../../components/globo-sorteio';
import ProximaDemonstracao from '../../components/proxima-demonstracao';
import type {PreviaCartela} from '@/lib/catalogo-cartelas';
import type {CotacaoLote} from '@/lib/precificacao-lote';
import {tempoRestante} from '@/lib/tempo';

function textoPremio(premio:Ganhador){
  const cota=String(premio.numero_cota).padStart(2,'0');
  const valores=[
    premio.valor_premio_centavos>0?reais(premio.valor_premio_centavos):'',
    premio.cartela_bonus_ganha>0?premio.cartela_bonus_ganha+(premio.cartela_bonus_ganha===1?' cartela grátis':' cartelas grátis'):'',
  ].filter(Boolean);
  return `Cartela #${cota} ganhou ${valores.length?valores.join(' + ')+' no ':'o '}${premio.posicao}º prêmio.`;
}

function CartelaView({cartela,sala,destaque=false}:{cartela:Cartela|Ganhador;sala:Sala;destaque?:boolean}) {
  const falta=faltam(cartela.numeros_cartela,sala.pedras_sorteadas,sala.modo_vitoria);
  const faltantes=sala.modo_vitoria==='CARTELA_CHEIA'&&falta<=2&&falta>0
    ?cartela.numeros_cartela.flat().filter(n=>n!==null&&!sala.pedras_sorteadas.includes(n)):[];
  return <article className={'panel cartela'+(destaque?' cartela-proxima':'')}>
    <div className="row spread"><strong>Cartela #{String(cartela.numero_cota).padStart(2,'0')}</strong>
      {'status_pagamento' in cartela&&<span className="status">{cartela.status_pagamento}</span>}
      {'posicao' in cartela&&<span className="status">{cartela.posicao}º lugar</span>}
    </div>
    <div className="grade">{'BINGO'.split('').map(l=><strong key={l}>{l}</strong>)}
      {cartela.numeros_cartela.flat().map((n,i)=>{
        const marcada=n===null||sala.pedras_sorteadas.includes(n);
        return <div className={'celula'+(n===null?' celula-centro':marcada?' marcada':'')} key={i}
          aria-label={n===null?'Livre · Bingo da Sorte':n+(marcada?' marcado':'')}>
          {n===null?<><PedraOito/><strong>BINGO<br/>DA SORTE</strong></>:n}{marcada&&n!==null&&<b aria-hidden="true">×</b>}
        </div>;
      })}
    </div>
    <div className="selo">{cartela.codigo_carimbo}</div>
    <details><summary className="muted">Assinatura SHA-256</summary><code className="selo">{cartela.assinatura_hash}</code></details>
    {sala.status==='SORTEANDO'&&<strong className="money">
      {falta===0?'Cartela fechada':falta===1?'Falta 1 pedra!':'Faltam '+falta+' pedras'}
    </strong>}
    {sala.status==='SORTEANDO'&&faltantes.length>0&&<span className="muted">Números que faltam · {faltantes.join(', ')}</span>}
  </article>;
}
function Arena({sala,desvio}:{sala:Sala;desvio:number}) {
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
  const segundos=sala.proxima_pedra_em&&agora?tempoRestante(Date.parse(sala.proxima_pedra_em),agora+desvio):120;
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
    {sala.status==='CONTAGEM'&&<div className="notice">
      <strong role="status">Aguardando início. Todas as cartelas foram confirmadas e o sorteio começará em instantes.</strong>
      <div className="pix-tempo" role="timer" aria-label="Tempo até o sorteio">{String(Math.floor(segundos/60)).padStart(2,'0')}:{String(segundos%60).padStart(2,'0')}</div>
    </div>}
    {sala.status==='SORTEANDO'?<GloboSorteio pedras={sala.pedras_sorteadas}/>:<div className="arena">
      <div className="text-center"><div className="ball ultima" key={ultima} aria-live="polite">{ultima??'–'}</div>
        <p className="muted">{sala.status==='CONTAGEM'?'Aguardando início':ultima?'Última pedra':'Aguardando cartelas confirmadas'}</p></div>
      <div><h3>Histórico · {sala.pedras_sorteadas.length}/75</h3>
        <div className="pedras">{sala.pedras_sorteadas.map(n=><span key={n}>{n}</span>)}</div>
      </div>
    </div>}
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
      <label>WhatsApp com DDD<input name="whatsapp" type="tel" autoComplete="tel" defaultValue={perfil?.whatsapp??undefined}/></label>
      <label>Tipo da chave Pix<select name="tipo_chave_pix" defaultValue={perfil?.tipo_chave_pix??''}><option value="">Sem chave</option>
        {['CPF','CNPJ','EMAIL','TELEFONE','ALEATORIA'].map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Chave Pix<input name="chave_pix" defaultValue={perfil?.chave_pix??''} maxLength={200}/></label>
    </div>
    <div><button>Salvar cadastro</button></div>
  </form>;
}

export default function SalaView({id}:{id:string}) {
  const router=useRouter();
  const {jogador,navegador,atualizar,recarregar}=useSessao();
  const usuario=jogador?.id??null;
  const [resposta,setResposta]=useState<{dados:Detalhe;usuario:string|null;desvio:number}>();
  const [erro,setErro]=useState('');
  const [status,setStatus]=useState('');
  const [ocupado,setOcupado]=useState(false);
  const [aceite,setAceite]=useState(false);
  const [credito,setCredito]=useState(false);
  const [selecionadas,setSelecionadas]=useState<number[]>([]);
  const [pagina,setPagina]=useState(0);
  const [previa,setPrevia]=useState<{chave:string;modelos:PreviaCartela[];erro?:string}>();
  const [preco,setPreco]=useState<{chave:string;cotacao?:CotacaoLote;erro?:string}>();
  const [revisao,setRevisao]=useState(0);
  const tentativa=useRef<{chave:string;pedido:string}|null>(null);
  const requisicao=useRef(0);
  const retorno=useRef('');
  const carregar=useCallback(()=>{
    const n=++requisicao.current;
    void api<Detalhe>('/api/bingo?sala='+encodeURIComponent(id)).then(d=>{
      if(n===requisicao.current) setResposta({dados:d,usuario,desvio:Date.parse(d.agora)-Date.now()});
    }).catch(e=>{if(n===requisicao.current) setErro(mensagem(e));});
  },[id,usuario]);
  useEffect(carregar,[carregar]);
  useAtualizacoes(carregar,resposta?.dados.sala.status==='ENCERRADA'?undefined:id);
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
  const dados=resposta?.dados;
  const perfilPronto=resposta?.usuario===usuario;
  const privada=perfilPronto?dados:null;
  const perfil=privada?.perfil??null;
  const sala=dados?.sala;
  const paginaAtual=Math.min(pagina,Math.max(0,Math.ceil((sala?.capacidade??0)/25)-1));
  const reservadas=dados?.cotas.filter(c=>c.status_pagamento==='PENDENTE').map(c=>c.numero_cota).join(',')??'';
  const chavePrevia=id+':'+paginaAtual+':'+(sala?.capacidade??0)+':'+reservadas;
  const proximaExpiracao=dados?.cotas.reduce((prazo,c)=>c.expira_em&&c.status_pagamento==='PENDENTE'
    ?Math.min(prazo,Date.parse(c.expira_em)):prazo,Infinity)??Infinity;
  const desvio=resposta?.desvio??0;
  useEffect(()=>{
    if(!Number.isFinite(proximaExpiracao)) return;
    const timer=setTimeout(carregar,Math.max(100,proximaExpiracao-Date.now()-desvio+150));
    return ()=>clearTimeout(timer);
  },[proximaExpiracao,desvio,carregar]);
  useEffect(()=>{
    if(!sala?.capacidade) return;
    let vigente=true;
    void api<PreviaCartela[]>(`/api/bingo?previa=${encodeURIComponent(id)}&pagina=${paginaAtual}`).then(modelos=>{
      if(vigente) setPrevia({chave:chavePrevia,modelos});
    }).catch(e=>{if(vigente) setPrevia({chave:chavePrevia,modelos:[],erro:mensagem(e)});});
    return ()=>{vigente=false;};
  },[id,paginaAtual,chavePrevia,sala?.capacidade,revisao]);
  const ocupadas=new Map(dados?.cotas.map(c=>[c.numero_cota,c.status_pagamento]));
  const indisponiveis=selecionadas.some(c=>ocupadas.has(c)||c>(sala?.capacidade??0));
  const podeCotar=Boolean(usuario&&perfil&&selecionadas.length&&!indisponiveis&&sala?.status==='ABERTA');
  const chavePreco=JSON.stringify([id,usuario,selecionadas,credito,perfil?.creditos_cartela,sala?.valor_cartela_centavos,revisao]);
  useEffect(()=>{
    if(!podeCotar) return;
    let vigente=true;
    const timer=setTimeout(()=>{
      void api<CotacaoLote>('/api/bingo',null,{acao:'cotacao',dados:{sala:id,cotas:selecionadas,credito}}).then(cotacao=>{
        if(vigente) setPreco({chave:chavePreco,cotacao});
      }).catch(e=>{if(vigente) setPreco({chave:chavePreco,erro:mensagem(e)});});
    },250);
    return ()=>{vigente=false;clearTimeout(timer);};
  },[podeCotar,chavePreco,id,selecionadas,credito]);
  const cotacao=preco?.chave===chavePreco?preco.cotacao:undefined;
  async function emitir() {
    if(!cotacao) return;
    const assinatura=JSON.stringify([id,usuario,selecionadas,credito,cotacao.total]);
    if(tentativa.current?.chave!==assinatura) tentativa.current={chave:assinatura,pedido:crypto.randomUUID()};
    let c;
    try {
      c=await api<{id:string;status:string;checkoutAutomatico:boolean}>('/api/bingo',null,{acao:'lote',
        dados:{sala:id,cotas:selecionadas,credito,aceite,total:cotacao.total,chave:tentativa.current.pedido}});
    } catch(error) {
      if(error instanceof ApiErro&&error.status===409) tentativa.current=null;
      setRevisao(n=>n+1);
      throw error;
    }
    tentativa.current=null;
    setSelecionadas([]);
    setCredito(false);
    setAceite(false);
    if(c.status==='PENDENTE') router.push('/checkout/'+c.id);
    else setStatus('Cartelas confirmadas. Confira em Minhas cartelas.');
  }
  if(!sala||!dados) return <p className={erro?'error':'muted'}>{erro||'Carregando rodada…'}</p>;
  if(sala.status==='SORTEANDO'){
    const confirmadas=privada?.cartelas.filter(c=>c.status_pagamento==='PAGO'||c.status_pagamento==='CORTESIA')??[];
    const ordem=confirmadas.map(c=>({c,falta:faltam(c.numeros_cartela,sala.pedras_sorteadas,sala.modo_vitoria)}))
      .sort((a,b)=>(a.falta??76)-(b.falta??76)||a.c.numero_cota-b.c.numero_cota);
    const ultimas=sala.pedras_sorteadas.slice(-6);
    const premio=dados.ganhadores.at(-1);
    return <>
      {sala.edicao&&<p className="eyebrow">Edição {sala.edicao}</p>}
      <Arena sala={sala} desvio={desvio}/>
      {ultimas.length>0&&<div className="pedra-fixa row spread" aria-label="Últimas pedras">
        <strong>Pedra da vez · {ultimas.at(-1)}</strong>
        {ultimas.length>1&&<span>Anterior{ultimas.length>2?'es':''} · {ultimas.slice(0,-1).join(' · ')}</span>}
      </div>}
      {premio&&<aside className="notice" role="status"><strong>{textoPremio(premio)}</strong> O sorteio continua para as próximas colocações.</aside>}
      {confirmadas.length>0&&<section className="section">
        <h2>Minhas cartelas</h2>
        <div className="grid-cards">{ordem.map(({c,falta})=><CartelaView cartela={c} sala={sala} destaque={falta===1} key={c.id}/>)}</div>
      </section>}
    </>;
  }
  const {ganhadores}=dados;
  const cartelas=privada?.cartelas.filter(c=>!c.pedido_id||c.status_pagamento!=='PENDENTE')??[];
  const meusPremios=privada?.meusPremios??[];
  const inicio=paginaAtual*25;
  const fim=Math.min(inicio+25,sala.capacidade);
  const modelos=previa?.chave===chavePrevia?previa.modelos:[];
  return <>
    <div className="eyebrow">{sala.edicao?'Edição '+sala.edicao:sala.codigo_grupo||sala.status}</div>
    <h1 className="room-title">{sala.titulo}</h1>
    <div className="row"><span className="status">{sala.status==='CONTAGEM'?'AGUARDANDO INÍCIO':sala.status}</span><span className="muted">{sala.confirmadas}/{sala.capacidade} confirmadas</span></div>
    {erro&&<p role="alert" className="error">{erro}</p>}{status&&<p role="status" className="notice">{status}</p>}
    {sala.status==='ENCERRADA'&&<section className="section" aria-label="Resultado oficial">
      <h2>Resultado oficial</h2>
      {dados.proximaDemo&&<ProximaDemonstracao proxima={dados.proximaDemo} desvio={desvio} recarregar={carregar}/>}
      {sala.encerramento_manual&&<p className="notice">Rodada encerrada pelo operador.</p>}
      {ganhadores.length===0?<p className="muted">A rodada terminou sem cartela premiada.</p>:<>
        <h3>{ganhadores.length===1?'Cartela vencedora':'Cartelas vencedoras'}</h3>
        <div className="grid-cards">{ganhadores.map(g=><div className="stack" key={g.id}>
          <strong className="notice">{textoPremio(g)}</strong>
          <CartelaView cartela={g} sala={{...sala,pedras_sorteadas:sala.pedras_sorteadas.slice(0,g.qtd_pedras_no_momento)}}/>
          <div className="panel stack">
            <strong>Pedra da vitória · {g.pedra_vitoria}</strong>
            <span>{g.qtd_pedras_no_momento} pedras chamadas</span>
            {g.valor_premio_centavos>0&&<span>Prêmio {reais(g.valor_premio_centavos)} · Pix {g.status_pix_saida.toLowerCase()}</span>}
            {g.cartela_bonus_ganha>0&&<span>Crédito de bônus · {g.cartela_bonus_ganha} cartela(s)</span>}
            {g.video_aprovado&&g.video_url_ou_nota&&<Depoimento valor={g.video_url_ou_nota} label="Ver depoimento aprovado"/>}
          </div>
        </div>)}</div>
      </>}
    </section>}
    <section className="section"><h2>Premiação</h2><Premios sala={sala}/></section>
    {dados.sorteio&&<section className="section stack" aria-label="Sorteio verificável">
      <h2>Sorteio verificável</h2>
      {dados.sorteio.legado
        ?<p className="muted">Esta rodada foi iniciada antes do mecanismo de compromisso e não pode ser verificada pelo novo algoritmo.</p>
        :<>
          <p className="muted">O compromisso abaixo foi publicado antes do sorteio. Ele é o SHA-256 do segredo com o identificador desta sala, e o segredo só é revelado ao final.</p>
          <code style={{overflowWrap:'anywhere'}}>{dados.sorteio.compromisso}</code>
          {dados.sorteio.segredo
            ?<><strong>Segredo revelado</strong><code style={{overflowWrap:'anywhere'}}>{dados.sorteio.segredo}</code>
              <p className="muted">Com o segredo, qualquer pessoa pode reproduzir a sequência de pedras e conferir o resultado. O procedimento está em <code>docs/SORTEIO_VERIFICAVEL.md</code>.</p></>
            :<p className="muted">O segredo será revelado quando a rodada terminar.</p>}
        </>}
    </section>}
    <section id="escolher-cartela" className="section stack">
      <h2>{sala.status==='ABERTA'?'Escolha suas cartelas':'Cartelas da rodada'}</h2>
      <div className="row spread"><strong className="money">{sala.valor_cartela_centavos?reais(sala.valor_cartela_centavos):'Rodada grátis'}</strong>
        <span className="status">{sala.status==='ABERTA'?`${sala.disponiveis} de ${sala.capacidade} disponíveis`:'Reservas fechadas'}</span></div>
      {sala.status==='ABERTA'&&<Aviso/>}
      {!modelos.length&&<p role="status">{previa?.chave===chavePrevia&&previa.erro||'Carregando as grades das cartelas…'}</p>}
      {previa?.chave===chavePrevia&&previa.erro&&<button className="secondary" onClick={()=>setRevisao(n=>n+1)}>Tentar novamente</button>}
      <div className="cotas cotas-com-grade">{modelos.map(modelo=>{
        const numero=modelo.numero_cota; const situacao=ocupadas.get(numero);
        const estado=situacao==='PENDENTE'?'Reservada':situacao?'Confirmada':'Livre';
        const selecionada=selecionadas.includes(numero);
        return <button type="button" className="secondary cota-opcao" data-situacao={situacao??'LIVRE'}
          aria-pressed={selecionada} disabled={ocupado||sala.status!=='ABERTA'||!selecionada&&(!!situacao||selecionadas.length>=100)}
          key={numero} onClick={()=>setSelecionadas(atual=>selecionada?atual.filter(n=>n!==numero):[...atual,numero].sort((a,b)=>a-b))}>
          <strong>Cartela #{String(numero).padStart(2,'0')}</strong><span>{estado}</span>
          {modelo.numeros_cartela&&situacao!=='PENDENTE'&&<span className="mini-grade">
            {'BINGO'.split('').map(l=><b key={l}>{l}</b>)}
            {modelo.numeros_cartela.flat().map((n,i)=><span className={n===null?'mini-centro':'mini-celula'} key={i}>
              {n===null?<><PedraOito/><small>BINGO DA SORTE</small></>:n}
              {n!==null&&sala.pedras_sorteadas.includes(n)&&<b className="mini-marca" aria-label="Marcado">×</b>}
            </span>)}
          </span>}
        </button>;
      })}</div>
      {sala.capacidade>25&&<div className="row">
        <button className="secondary" disabled={inicio===0} onClick={()=>setPagina(paginaAtual-1)}>Anteriores</button>
        <span>{inicio+1}–{fim} de {sala.capacidade}</span>
        <button className="secondary" disabled={fim===sala.capacidade} onClick={()=>setPagina(paginaAtual+1)}>Próximas</button>
      </div>}
      <div className="row legenda-cotas" aria-label="Legenda das cotas">
        <span data-situacao="LIVRE">Disponível</span><span data-situacao="PENDENTE">Reservada</span><span data-situacao="PAGO">Confirmada</span>
      </div>
      {selecionadas.length>0&&<div className="panel stack" aria-live="polite">
        <strong>{selecionadas.length} cartela(s) · {selecionadas.map(n=>'#'+String(n).padStart(2,'0')).join(', ')}</strong>
        <span>Subtotal {reais(cotacao?.subtotal??sala.valor_cartela_centavos*selecionadas.length)}</span>
        {cotacao&&<><span>Créditos aplicados {cotacao.creditos} · Desconto da roleta {reais(cotacao.desconto)}</span><strong>Total {reais(cotacao.total)}</strong></>}
        {indisponiveis&&<span role="status">Uma cota selecionada está indisponível. Remova-a para continuar.</span>}
        {podeCotar&&!cotacao&&<span>{preco?.chave===chavePreco&&preco.erro||'Calculando o total…'}</span>}
        <button className="secondary" disabled={ocupado} onClick={()=>setSelecionadas([])}>Limpar seleção</button>
      </div>}
      {sala.status==='ABERTA'&&!usuario&&<a href="#acesso-jogador" className="btn">Entrar para reservar</a>}
      {sala.status==='ABERTA'&&usuario&&!perfilPronto&&<p role="status">Carregando seu perfil…</p>}
      {sala.status==='ABERTA'&&usuario&&perfilPronto&&!perfil&&<a href="#perfil-jogador" className="btn">Completar cadastro para reservar</a>}
      {sala.status==='ABERTA'&&usuario&&perfil&&<>
        <label className="row"><input type="checkbox" checked={aceite} onChange={e=>setAceite(e.target.checked)}/> Li os avisos e aceito participar voluntariamente.</label>
        {sala.valor_cartela_centavos>0&&<label className="row"><input type="checkbox" checked={credito} disabled={ocupado||!perfil.creditos_cartela} onChange={e=>setCredito(e.target.checked)}/> Usar créditos grátis ({perfil.creditos_cartela} disponíveis)</label>}
        <button disabled={ocupado||!aceite||!podeCotar||!cotacao} onClick={()=>void executar(emitir)}>
          {cotacao?.total===0?'Emitir cartelas':'Finalizar compra / Pagar com Pix'}</button>
      </>}
    </section>
    <AcessoJogador jogador={jogador} navegador={navegador} atualizar={sessao=>{
      ++requisicao.current;
      atualizar(sessao);
      setCredito(false);
    }} recarregar={recarregar}/>
    {usuario&&sala.status==='ABERTA'&&<a className="btn secondary mt-3" href="#escolher-cartela">Continuar para as cartelas</a>}
    {usuario&&perfilPronto&&<section id="perfil-jogador" className="section">
      {perfil?<details><summary className="muted">Meu perfil · {perfil.creditos_cartela} crédito(s)</summary>
        <PerfilForm perfil={perfil} onSave={dados=>void executar(async()=>{await api('/api/bingo',null,{acao:'perfil',dados});setStatus('Cadastro salvo.');})}/>
      </details>:<PerfilForm perfil={null} onSave={dados=>void executar(async()=>{await api('/api/bingo',null,{acao:'perfil',dados});setStatus('Cadastro salvo.');})}/>}
    </section>}
    <Arena sala={sala} desvio={desvio}/>
    {usuario&&<RoletaDiaria key={usuario} revisao={cartelas.map(c=>c.id+':'+c.status_pagamento).join(',')}/>}
    {!!privada?.pedidos.length&&<section className="section stack"><h2>Pedidos pendentes</h2>
      {privada.pedidos.map(p=><div className="panel stack" key={p.id}>
        <strong>{p.quantidade_paga} cartela(s) · {reais(p.valor_centavos)}</strong>
        <p>Vence em {new Date(p.expira_em).toLocaleString('pt-BR')}</p>
        <a className="btn" href={'/checkout/'+p.id}>Ver pagamento Pix</a>
      </div>)}
    </section>}
    {usuario&&cartelas.length>0&&<section className="section"><h2>Minhas cartelas</h2><div className="grid-cards">
      {cartelas.map(c=><div className="stack" key={c.id}><CartelaView cartela={c} sala={sala}/>
        {c.status_pagamento==='PENDENTE'&&!c.pedido_id&&(dados.checkoutAutomatico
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
  </>;
}
