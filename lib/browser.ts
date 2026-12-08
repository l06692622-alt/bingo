'use client';
import {createAuthClient} from '@neon/auth/next';
import {createRealtimeClient,type SealedLiveQuery} from '@neon/realtime/client';
import {useCallback,useEffect,useEffectEvent,useRef,useState} from 'react';
import type {SessaoJogador} from './model';

export const authClient=createAuthClient();
const moeda=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
export function reais(centavos:number|bigint) {
  if(typeof centavos==='number') return moeda.format(centavos/100);
  const absoluto=centavos<0n?-centavos:centavos;
  const centimos=String(absoluto%100n).padStart(2,'0');
  return (centavos<0n?'-':'')+moeda.formatToParts(absoluto/100n).map(p=>p.type==='fraction'?centimos:p.value).join('');
}
export class ApiErro extends Error {
  constructor(message:string,public status:number){super(message);}
}

export async function api<T>(url:string,token?:string|null,body?:object):Promise<T> {
  const headers:Record<string,string>={};
  if(token) headers.Authorization='Bearer '+token;
  if(body) headers['Content-Type']='application/json';
  const res=await fetch(url,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,cache:'no-store'});
  if(!res.headers.get('content-type')?.includes('application/json')) throw new Error('O servidor retornou uma resposta inesperada.');
  const data=await res.json();
  if(!res.ok) throw new ApiErro(data.erro??'Falha ao consultar o serviço.',res.status);
  return data as T;
}
export const mensagem=(err:unknown)=>err instanceof Error?err.message:'Ocorreu um erro.';

export function linkExterno(valor:string) {
  const url=URL.parse(valor);
  return url&&['https:','http:'].includes(url.protocol)&&!url.username&&!url.password?url.href:null;
}

type RealtimeConfig={disponivel:false}|{disponivel:true;url:string;query:SealedLiveQuery<{revisao:string}>};

export function useAtualizacoes(recarregar:()=>void,sala?:string) {
  const atualiza=useEffectEvent(recarregar);
  useEffect(()=>{
    let ativo=true;
    let aoVivo=false;
    let ultimaConsulta=0;
    let renovar:number|undefined;
    let fechar:(()=>void)|undefined;
    const rota='/api/realtime'+(sala?'?sala='+encodeURIComponent(sala):'');
    const atualizar=()=>{
      if(!ativo || document.hidden) return;
      ultimaConsulta=Date.now();
      atualiza();
    };
    async function conectar() {
      try {
        const config=await api<RealtimeConfig>(rota);
        if(!ativo||!config.disponivel) return;
        fechar?.();
        aoVivo=false;
        const client=createRealtimeClient({url:config.url});
        const subscription=client.subscribe(config.query);
        fechar=()=>client.close();
        let revisao:string|undefined;
        subscription.onChange(snapshot=>{
          aoVivo=snapshot.status==='live';
          const nova=snapshot.data?.[0]?.revisao;
          if(aoVivo && nova!==revisao){ revisao=nova; atualizar(); }
        });
        renovar=window.setTimeout(conectar,Math.max(1000,config.query.expiresAt-Date.now()-10000));
      } catch {
        aoVivo=false;
        if(ativo) renovar=window.setTimeout(conectar,30000);
      }
    }
    void conectar();
    const timer=window.setInterval(()=>{
      if(Date.now()-ultimaConsulta>=(aoVivo?30000:sala?5000:10000)) atualizar();
    },1000);
    document.addEventListener('visibilitychange',atualizar);
    return ()=>{
      ativo=false;
      window.clearInterval(timer);
      window.clearTimeout(renovar);
      document.removeEventListener('visibilitychange',atualizar);
      fechar?.();
    };
  },[sala]);
}

export function useSessao() {
  const [jogador,setJogador]=useState<SessaoJogador|null>(null);
  const [navegador,setNavegador]=useState<SessaoJogador|null>(null);
  const revisao=useRef(0);
  const atualizar=useCallback((sessao:SessaoJogador|null)=>{
    revisao.current++;
    setJogador(sessao);
    if(!sessao||sessao.tipo==='navegador') setNavegador(null);
  },[]);
  const recarregar=useCallback(async()=>{
    const atual=++revisao.current;
    const sessao=await api<{jogador:SessaoJogador|null;navegador:SessaoJogador|null}>('/api/jogador');
    if(atual===revisao.current){setJogador(sessao.jogador);setNavegador(sessao.navegador);}
    return sessao;
  },[]);
  useEffect(()=>{
    let ativo=true;
    const inicial=revisao.current;
    void api<{jogador:SessaoJogador|null;navegador:SessaoJogador|null}>('/api/jogador').then((sessao)=>{
      if(ativo&&inicial===revisao.current){setJogador(sessao.jogador);setNavegador(sessao.navegador);}
    }).catch(()=>{});
    return ()=>{ativo=false;};
  },[]);
  return {jogador,navegador,atualizar,recarregar};
}
