'use client';
import {useCallback,useEffect,useState} from 'react';
import {api,mensagem,reais} from '@/lib/browser';
import type {EstadoRoleta} from '@/lib/roleta';
import type {PremioRoleta} from '@/lib/premios-roleta';

function rotulo(p:PremioRoleta){
  switch(p.tipo){
    case 'PERCENTUAL': return p.valor+'% de desconto';
    case 'FIXO': return reais(p.valor)+' de desconto';
    case 'CARTELA': return '1 cartela grátis';
    case 'NADA': return 'Não ganhou nada';
  }
}
const cores={PERCENTUAL:'#d8af58',CARTELA:'#387a52',FIXO:'#80ae61',NADA:'#515b54'};

export default function RoletaDiaria({revisao}:{revisao:string}){
  const [estado,setEstado]=useState<EstadoRoleta>();
  const [erro,setErro]=useState('');
  const [girando,setGirando]=useState(false);
  const [agora,setAgora]=useState(0);
  const carregar=useCallback(()=>{
    void api<EstadoRoleta>('/api/roleta').then(setEstado).catch(e=>setErro(mensagem(e)));
  },[]);
  useEffect(carregar,[carregar,revisao]);
  useEffect(()=>{
    const atualizar=()=>setAgora(Date.now());
    const timer=window.setInterval(atualizar,10000);
    atualizar();
    return ()=>window.clearInterval(timer);
  },[]);
  async function girar(){
    setGirando(true);setErro('');
    try{
      const ultimo=await api<NonNullable<EstadoRoleta['ultimo']>>('/api/roleta',null,{});
      setEstado(atual=>atual&&{...atual,ultimo,proximo_em:new Date(Date.parse(String(ultimo.criado_em))+86400000),
        beneficios:ultimo.tipo==='NADA'?atual.beneficios:[...atual.beneficios,ultimo]});
      carregar();
    }catch(e){setErro(mensagem(e));}
    finally{setGirando(false);}
  }
  const emEspera=estado?.proximo_em&&Date.parse(String(estado.proximo_em))>agora;
  const pesoTotal=estado?.premios.reduce((s,p)=>s+p.peso,0)??0;
  let inicio=0;
  const setores=estado?.premios.map(p=>{
    const antes=inicio;
    inicio+=p.peso;
    return cores[p.tipo]+' '+100*antes/pesoTotal+'% '+100*inicio/pesoTotal+'%';
  });
  return <section className="panel stack section" aria-labelledby="roleta-titulo">
    <h2 id="roleta-titulo">Roleta diária</h2>
    {!estado&&<p>{erro?'Roleta indisponível.':'Consultando elegibilidade…'}</p>}
    {estado&&!estado.ativa&&<p>Roleta pausada.</p>}
    {estado?.ativa&&!estado.elegivel&&<p>Disponível após sua primeira cartela paga confirmada.</p>}
    {estado?.ativa&&!!pesoTotal&&<div className="row roleta-premios">
      <div className={'roleta-disco'+(girando?' girando':'')} aria-hidden="true" style={{backgroundImage:'conic-gradient('+setores?.join(',')+')'}}/>
      <ul aria-label="Prêmios ativos">{estado.premios.map(p=><li key={p.tipo}>{rotulo(p)}</li>)}</ul>
    </div>}
    {estado?.ativa&&estado.elegivel&&<div>
      <button type="button" disabled={girando||!!emEspera} onClick={()=>void girar()}>{girando?'Girando…':'Girar roleta'}</button>
      {emEspera&&<p className="muted">Próximo giro em {new Date(String(estado.proximo_em)).toLocaleString('pt-BR')}.</p>}
    </div>}
    {estado?.ultimo&&<p role="status">Último resultado · <strong>{rotulo(estado.ultimo)}</strong></p>}
    {!!estado?.beneficios.length&&<p>Benefícios disponíveis · {estado.beneficios.map(rotulo).join(', ')}. Um benefício é aplicado automaticamente por compra paga.</p>}
    {erro&&<p className="error" role="alert">{erro}</p>}
  </section>;
}
