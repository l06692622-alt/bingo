'use client';
import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import {useEffect,useEffectEvent,useState} from 'react';

let client:SupabaseClient|undefined;
export function supabase() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url&&key ? client??=createClient(url,key) : undefined;
}
export const reais=(centavos:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(centavos/100);

export async function api<T>(url:string,token?:string|null,body?:object):Promise<T> {
  const headers:Record<string,string>={};
  if(token) headers.Authorization='Bearer '+token;
  if(body) headers['Content-Type']='application/json';
  const res=await fetch(url,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const data=await res.json();
  if(!res.ok) throw new Error(data.erro??'Falha ao consultar o serviço.');
  return data as T;
}
export const mensagem=(err:unknown)=>err instanceof Error?err.message:'Ocorreu um erro.';

export function useAtualizacoes(recarregar:()=>void) {
  const atualiza=useEffectEvent(recarregar);
  useEffect(()=>{
    const client=supabase();
    const channel=client?.channel('salas-'+crypto.randomUUID()).on('postgres_changes',
      {event:'*',schema:'public',table:'atualizacoes'},()=>atualiza()).subscribe();
    const timer=window.setInterval(()=>atualiza(),5000);
    return ()=>{window.clearInterval(timer);if (channel&&client) void client.removeChannel(channel);};
  },[]);
}

export function useSessao() {
  const [token,setToken]=useState<string|null>(null);
  useEffect(()=>{
    const client=supabase();
    const sub=client?.auth.onAuthStateChange((_event,session)=>setToken(session?.access_token??null));
    return ()=>sub?.data.subscription.unsubscribe();
  },[]);
  return token;
}
