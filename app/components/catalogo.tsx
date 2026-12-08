'use client';
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import type {Sala} from '@/lib/model';
import {api,mensagem,reais,useAtualizacoes,useSessao} from '@/lib/browser';
import AcessoJogador from './acesso-jogador';

export function Aviso() {
  return <div className="notice"><strong>Participação 100% voluntária.</strong> Ninguém é obrigado a comprar cartela ou a participar. Neste sorteio você pode ganhar ou pode não ganhar. Não há garantia de lucro.</div>;
}
export function Premios({sala}:{sala:Sala}) {
  return <ol className="stack" style={{gap:3}}>{sala.premios_json.map((p,i)=><li key={i}><strong>{i+1}º lugar</strong> · {reais(p.valor)}{p.bonus>0&&' + '+p.bonus+' crédito(s)'}</li>)}</ol>;
}

export default function Catalogo({mural=false}:{mural?:boolean}) {
  const {jogador,navegador,atualizar,recarregar}=useSessao();
  const [salas,setSalas]=useState<Sala[]>();
  const [erro,setErro]=useState('');
  const carregar=useCallback(()=>{
    void api<Sala[]>('/api/bingo'+(mural?'?mural=1':'')).then(d=>{setSalas(d);setErro('');}).catch(e=>setErro(mensagem(e)));
  },[mural]);
  useEffect(carregar,[carregar]);
  useAtualizacoes(carregar);
  return <>
    {mural ? <h1 className="room-title">Mural de transparência</h1> : <>
      <section className="hero">
        <h1>Bingo<br/><span>da Sorte</span></h1>
        <p>Escolha sua rodada e acompanhe cada pedra ao vivo.</p>
        <div className="hero-art" aria-hidden="true"><span className="ball">27</span><span className="ball">08</span><span className="ball">64</span></div>
        <span className="hero-clover" aria-hidden="true">🍀</span>
      </section>
      <Aviso/>
      <AcessoJogador jogador={jogador} navegador={navegador} atualizar={atualizar} recarregar={recarregar}/>
    </>}
    <section className="section" aria-live="polite">
      <h2>{mural?'Rodadas encerradas':'Rodadas disponíveis'}</h2>
      {erro&&<p className="error">{erro}</p>}
      {!salas&&!erro&&<p className="muted">Carregando rodadas…</p>}
      {salas?.length===0&&<div className="panel muted">{mural?'Ainda não há rodadas encerradas.':'Nenhuma rodada disponível no momento.'}</div>}
      <div className="grid-cards">{salas?.map(s=><article className="panel stack" key={s.id}>
        <div><div className="eyebrow">{s.edicao?'Edição '+s.edicao:s.codigo_grupo||s.status}</div><h3>{s.titulo}</h3></div>
        {!mural&&<>
          <div className="row spread"><span className="money">{s.valor_cartela_centavos?reais(s.valor_cartela_centavos):'Rodada grátis'}</span><span className="muted">{s.disponiveis} de {s.capacidade} disponíveis</span></div>
          <progress aria-label="Vagas confirmadas" max={s.capacidade} value={s.confirmadas}/>
          <Premios sala={s}/>
        </>}
        <div className="row">
          <Link className="btn" href={'/sala/'+s.id}>{mural?'Ver resultado':s.status==='ABERTA'?'Ver cotas':'Acompanhar rodada'}</Link>
          {!mural&&<button className="secondary" onClick={()=>{
            const link=new URL('/sala/'+s.id,location.origin);
            const texto='Bingo da Sorte · '+s.titulo+'\n'+link.href;
            window.open('https://wa.me/?text='+encodeURIComponent(texto),'_blank','noopener,noreferrer');
          }}>WhatsApp</button>}
        </div>
      </article>)}</div>
    </section>
  </>;
}
