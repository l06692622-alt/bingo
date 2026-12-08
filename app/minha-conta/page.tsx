'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import AcessoJogador from '../components/acesso-jogador';
import {api,mensagem,reais,useSessao} from '@/lib/browser';
import type {HistoricoJogador} from '@/lib/model';
import {statusPedido} from '@/lib/status-pedido';

export default function MinhaConta(){
  const {jogador,navegador,atualizar,recarregar}=useSessao();
  const uid=jogador?.id;
  const [resposta,setResposta]=useState<{uid:string;dados?:HistoricoJogador;erro?:string}>();
  useEffect(()=>{
    if(!uid) return;
    let atual=true;
    void api<HistoricoJogador>('/api/jogador/historico').then(dados=>{
      if(atual) setResposta({uid,dados});
    }).catch(e=>{if(atual) setResposta({uid,erro:mensagem(e)});});
    return ()=>{atual=false;};
  },[uid]);
  const atual=uid&&resposta?.uid===uid?resposta:undefined;
  const h=atual?.dados;
  return <>
    <h1 className="room-title">Minha conta</h1>
    <AcessoJogador jogador={jogador} navegador={navegador} atualizar={atualizar} recarregar={recarregar}/>
    {uid&&!atual&&<p role="status">Carregando histórico…</p>}
    {atual?.erro&&<p className="error" role="alert">{atual.erro}</p>}
    {h&&<>
      <section className="section panel"><h2>Créditos disponíveis</h2><strong className="money">{h.creditos}</strong></section>
      <section className="section stack"><h2>Minhas cartelas e rodadas</h2>
        {h.cartelas.length===0&&<p className="muted">Você ainda não tem cartelas confirmadas.</p>}
        {h.cartelas.map(c=><article className="panel row spread" key={c.id}>
          <Link href={'/sala/'+c.sala_id}>{c.titulo}{c.edicao?' · Edição '+c.edicao:''}</Link>
          <span>Cartela #{String(c.numero_cota).padStart(2,'0')} · {c.codigo_carimbo}</span>
        </article>)}
      </section>
      <section className="section stack"><h2>Meus prêmios</h2>
        {h.premios.length===0&&<p className="muted">Você ainda não tem prêmios registrados.</p>}
        {h.premios.map(p=><article className="panel row spread" key={p.id}>
          <Link href={'/sala/'+p.sala_id}>{p.titulo}{p.edicao?' · Edição '+p.edicao:''}</Link>
          <span>{p.posicao}º lugar{p.valor_premio_centavos>0?' · '+reais(p.valor_premio_centavos):''}
            {p.cartela_bonus_ganha>0?' · '+p.cartela_bonus_ganha+' crédito(s)':''}</span>
        </article>)}
      </section>
      <section className="section stack"><h2>Meus pedidos Pix</h2>
        {h.pedidos.length===0&&<p className="muted">Você ainda não tem pedidos Pix.</p>}
        {h.pedidos.map(p=><article className="panel row spread" key={p.id}>
          <Link href={'/checkout/'+p.id}>{p.titulo} · {reais(p.valor_centavos)}</Link>
          <span className="status">{statusPedido[p.status]??p.status}</span>
        </article>)}
      </section>
    </>}
  </>;
}
