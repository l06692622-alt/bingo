'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import type {ProximaDemo} from '@/lib/model';
import {tempoRestante} from '@/lib/tempo';

export default function ProximaDemonstracao({proxima,desvio,recarregar}:{proxima:ProximaDemo;desvio:number;recarregar:()=>void}){
  const [agora,setAgora]=useState(0);
  const prazo=proxima.abre_em?Date.parse(proxima.abre_em):null;
  const segundos=agora?tempoRestante(prazo,agora+desvio):120;
  useEffect(()=>{
    if(!prazo) return;
    const timer=window.setInterval(()=>setAgora(Date.now()),250);
    return ()=>window.clearInterval(timer);
  },[prazo]);
  useEffect(()=>{
    if(!prazo||segundos!==0) return;
    recarregar();
    const timer=window.setInterval(recarregar,2500);
    return ()=>window.clearInterval(timer);
  },[prazo,segundos,recarregar]);
  const mmss=String(Math.floor(segundos/60)).padStart(2,'0')+':'+String(segundos%60).padStart(2,'0');
  return <aside className="notice stack">
    <strong>Próxima demonstração · Edição {proxima.edicao}</strong>
    {proxima.id?<div><Link className="btn" href={'/sala/'+proxima.id}>Entrar na próxima rodada</Link></div>:
      <span role="timer">{segundos>0?'Abre em '+mmss:'Aguardando a abertura da rodada…'}</span>}
  </aside>;
}
