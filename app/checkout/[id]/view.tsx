'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {api,mensagem,reais,useAtualizacoes} from '@/lib/browser';
import {tempoRestante} from '@/lib/tempo';

type Pedido={sala_id:string;status:'PENDENTE'|'PAGO'|'EXPIRADO'|'CORTESIA'|'CONCILIACAO';expira_em:string|null;valor_centavos:number;agora:string};
const aviso='Tempo esgotado! Sua reserva foi cancelada e as cartelas voltaram a ficar disponíveis.';

export default function CheckoutView({id}:{id:string}){
  const [pedido,setPedido]=useState<Pedido>();
  const [segundos,setSegundos]=useState(120);
  const [erro,setErro]=useState('');
  const [link,setLink]=useState('');
  const [tentativa,setTentativa]=useState(0);
  const [falhouPix,setFalhouPix]=useState(false);
  const prazo=useRef<number|null>(null);
  const revisao=useRef(0);
  const modal=useRef<HTMLDialogElement>(null);
  const mostrou=useRef(false);
  const carregar=useCallback(()=>{
    const consulta=++revisao.current;
    void api<Pedido>('/api/bingo?pedido='+id).then(p=>{
      if(consulta!==revisao.current) return;
      prazo.current=p.expira_em?Date.now()+Date.parse(p.expira_em)-Date.parse(p.agora):null;
      setSegundos(tempoRestante(prazo.current,Date.now()));
      setPedido(p);
    }).catch(e=>{if(consulta===revisao.current) setErro(mensagem(e));});
  },[id]);
  useAtualizacoes(carregar,pedido?.sala_id);
  useEffect(()=>{carregar();},[carregar]);
  useEffect(()=>{
    if(pedido?.status!=='PENDENTE') return;
    const timer=window.setInterval(()=>setSegundos(tempoRestante(prazo.current,Date.now())),250);
    return ()=>window.clearInterval(timer);
  },[pedido?.status]);
  useEffect(()=>{if(pedido?.status==='PENDENTE'&&segundos===0) carregar();},[pedido?.status,segundos,carregar]);
  useEffect(()=>{
    if(pedido?.status==='EXPIRADO'&&!mostrou.current){
      mostrou.current=true;
      modal.current?.showModal();
    }
  },[pedido?.status]);
  useEffect(()=>{
    const url=new URL(location.href);
    if(url.searchParams.get('order_nsu')!==id) return;
    const transaction_nsu=url.searchParams.get('transaction_nsu');
    const invoice_slug=url.searchParams.get('slug');
    if(!transaction_nsu||!invoice_slug) return;
    void api<{status:string}>('/api/bingo',null,{acao:'pagamento',dados:{order_nsu:id,transaction_nsu,invoice_slug}})
      .then(({status})=>{
        history.replaceState(null,'',url.pathname);
        if(status!=='PAGO') setErro('Pagamento encaminhado para conciliação. As cartelas não foram confirmadas.');
        carregar();
      }).catch(e=>setErro(mensagem(e)));
  },[id,carregar]);
  useEffect(()=>{
    if(pedido?.status!=='PENDENTE') return;
    let ativo=true;
    void api<{url:string}>('/api/bingo',null,{acao:'checkout',id}).then(({url})=>{
      if(ativo) setLink(url);
    }).catch(e=>{if(ativo){setErro(mensagem(e));setFalhouPix(true);}});
    return ()=>{ativo=false;};
  },[id,pedido?.status,tentativa]);
  const sala=pedido?'/sala/'+pedido.sala_id:'/';
  const confirmado=pedido?.status==='PAGO'||pedido?.status==='CORTESIA';
  return <main className="section panel pix-checkout stack">
    <h1>{pedido?.status==='CORTESIA'?'CARTELAS CONFIRMADAS':pedido?.status==='PAGO'?'PAGAMENTO CONFIRMADO':pedido?.status==='EXPIRADO'?'RESERVA EXPIRADA':pedido?.status==='CONCILIACAO'?'PAGAMENTO EM CONCILIAÇÃO':'AGUARDANDO PAGAMENTO - PIX'}</h1>
    {erro&&<p className="error" role="alert">{erro}</p>}
    {!pedido&&!erro&&<p role="status">Consultando pedido…</p>}
    {pedido?.status==='PENDENTE'&&<>
      <strong className="pix-tempo" role="timer">{String(Math.floor(segundos/60)).padStart(2,'0')}:{String(segundos%60).padStart(2,'0')}</strong>
      <p>Atenção! Conclua o pagamento antes do fim do cronômetro. Após esse tempo, sua reserva será cancelada e as cartelas voltarão a ficar disponíveis para outros participantes.</p>
      <p>A cartela só será liberada e confirmada após a notificação de pagamento pelo banco.</p>
      <strong className="money">{reais(pedido.valor_centavos)}</strong>
      <p>Abra o checkout da InfinitePay e selecione Pix para acessar o QR Code ou copiar o código.</p>
      {segundos>0&&(link?<a className="btn" href={link} target="_blank" rel="noopener noreferrer">Abrir QR Code e Pix copia e cola</a>:
        falhouPix?<button onClick={()=>{setErro('');setFalhouPix(false);setTentativa(n=>n+1);}}>Tentar novamente</button>:<p role="status">Preparando Pix…</p>)}
    </>}
    {pedido?.status==='PAGO'&&<p role="status">Pagamento confirmado. Suas cartelas estão disponíveis na sala.</p>}
    {pedido?.status==='EXPIRADO'&&<p role="status">{aviso}</p>}
    {pedido?.status==='CONCILIACAO'&&<p role="status">O pagamento foi encaminhado para conferência do operador. Este pedido não liberou as cartelas.</p>}
    <a className="btn secondary" href={sala}>{confirmado?'Ver minhas cartelas':'Voltar para a sala'}</a>
    <dialog ref={modal} aria-labelledby="aviso-expirado"><div className="stack"><p id="aviso-expirado">{aviso}</p>
      <a className="btn" href={sala}>Voltar para a sala</a><form method="dialog"><button className="secondary">Fechar</button></form></div></dialog>
  </main>;
}
