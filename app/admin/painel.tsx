'use client';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import type {Admin,Sala} from '@/lib/model';
import {ApiErro,api,mensagem,reais,useAtualizacoes} from '@/lib/browser';
import {configSala} from '@/lib/validacao';
import {modelosSala} from '@/lib/modelos-sala';
import Depoimento from '../components/depoimento';
import RoletaForm from './roleta-form';

function Margem({capacidade,preco,premios}:{capacidade:number;preco:number;premios:number}){
  if(!Number.isSafeInteger(capacidade)||!Number.isSafeInteger(preco)||!Number.isSafeInteger(premios)) return null;
  const arrecadacao=BigInt(capacidade)*BigInt(preco);
  return <dl className="fields">
    <div><dt>Arrecadação máxima</dt><dd className="money">{reais(arrecadacao)}</dd></div>
    <div><dt>Prêmios em dinheiro</dt><dd className="money">{reais(premios)}</dd></div>
    <div><dt>Margem projetada antes de taxas e descontos</dt><dd className="money">{reais(arrecadacao-BigInt(premios))}</dd></div>
  </dl>;
}

function FormSala({sala,onSave}:{sala?:Sala;onSave:(a:object)=>void}) {
  const formulario=useRef<HTMLFormElement>(null);
  const [premios,setPremios]=useState(sala?.premios_json??[{valor:0,bonus:0}]);
  const [projecao,setProjecao]=useState({capacidade:sala?.capacidade??0,preco:sala?.valor_cartela_centavos??0});
  const bloqueada=sala?.configuracao_bloqueada??false;
  const campos=[
    ['capacidade','Capacidade'],['valor_cartela_centavos','Preço em centavos'],
    ['intervalo_pedra_ms','Intervalo entre pedras em ms'],['contagem_segundos','Contagem para o início em s'],
    ['reserva_segundos','Validade da reserva em s'],['teto_premio_centavos','Teto total em centavos'],
  ] as const;
  function salvar(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const regras=bloqueada && sala ? sala : {modo_vitoria:f.get('modo_vitoria'),
      ...Object.fromEntries(campos.map(([k])=>[k,Number(f.get(k))])),premios_json:premios};
    const dados={...regras,titulo:f.get('titulo'),codigo_grupo:f.get('codigo_grupo')};
    onSave({acao:'salvar',id:sala?.id,sala:dados});
  }
  return <form ref={formulario} className="panel stack" onSubmit={salvar} onInput={e=>{
    const campo=e.target;
    if(campo instanceof HTMLInputElement&&(campo.name==='capacidade'||campo.name==='valor_cartela_centavos')){
      const dados=new FormData(e.currentTarget);
      setProjecao({capacidade:Number(dados.get('capacidade')),preco:Number(dados.get('valor_cartela_centavos'))});
    }
  }}>
    <h3>{sala?'Editar '+sala.titulo:'Criar sala'}</h3>
    <p className="muted">A contagem para o início e a validade da reserva Pix são configuradas em segundos nos campos abaixo.</p>
    {!sala&&<fieldset className="stack">
      <legend>Preenchimento rápido</legend>
      <div className="row">{modelosSala.map(modelo=><button className="secondary" type="button" key={modelo.titulo} onClick={()=>{
        const {premios_json,...valores}=modelo;
        for(const [campo,valor] of Object.entries(valores)){
          const input=formulario.current?.elements.namedItem(campo);
          if(input instanceof HTMLInputElement||input instanceof HTMLSelectElement) input.value=String(valor);
        }
        setPremios(premios_json.map(p=>({...p})));
        setProjecao({capacidade:valores.capacidade,preco:valores.valor_cartela_centavos});
      }} data-modelo={modelo.codigo_modelo}>{modelo.titulo}{modelo.valor_cartela_centavos>0&&' · '+reais(modelo.valor_cartela_centavos)}</button>)}</div>
    </fieldset>}
    <div className="fields">
      <label>Título<input name="titulo" required maxLength={120} defaultValue={sala?.titulo}/></label>
      <label>Código do grupo<input name="codigo_grupo" maxLength={80} defaultValue={sala?.codigo_grupo}/></label>
      <label>Modo de vitória<select name="modo_vitoria" disabled={bloqueada} defaultValue={sala?.modo_vitoria}><option value="CARTELA_CHEIA">Cartela cheia</option><option value="LINHA_OU_CHEIA">Linha, coluna, diagonal ou cartela cheia</option></select></label>
      {campos.map(([k,nome]) => <label key={k}>{nome}<input name={k} type="number" disabled={bloqueada} required min={0} max={999999999} defaultValue={sala?.[k]}/></label>)}
    </div>
    <h3>Prêmios por posição</h3>
    {bloqueada&&<p className="muted">Nesta rodada, você pode editar o título e o código do grupo.</p>}
    {premios.map((p,i)=><fieldset key={i} className="fields" disabled={bloqueada}>
      <legend>{i+1}º lugar</legend>
      <label>Valor em centavos<input type="number" required min={0} value={p.valor} onChange={e=>{
        const valor=Number(e.target.value);setPremios(list=>list.map((item,k)=>k===i?{...item,valor}:item));
      }}/></label>
      <label>Cartelas bônus<input type="number" required min={0} value={p.bonus} onChange={e=>{
        const bonus=Number(e.target.value);setPremios(list=>list.map((item,k)=>k===i?{...item,bonus}:item));
      }}/></label>
      <button type="button" className="secondary self-end" disabled={premios.length===1} onClick={()=>setPremios(list=>list.filter((_,k)=>k!==i))}>Remover posição</button>
    </fieldset>)}
    <Margem {...projecao} premios={premios.reduce((s,p)=>s+p.valor,0)}/>
    <div className="row"><button type="button" className="secondary" disabled={bloqueada} onClick={()=>setPremios(list=>[...list,{valor:0,bonus:0}])}>Adicionar posição</button><button>Salvar sala</button></div>
  </form>;
}

export default function Painel(){
  const [dados,setDados]=useState<Admin>();
  const [erro,setErro]=useState('');
  const [status,setStatus]=useState('');
  const [ocupado,setOcupado]=useState(false);
  const [edicao,setEdicao]=useState<Sala>();
  const sessao=useRef(0);
  const conectado=useRef(false);
  const carregar=useCallback((inicial=false)=>{
    if(!inicial&&!conectado.current) return;
    const tentativa=sessao.current;
    void api<Admin>('/api/admin').then(painel=>{
      if(tentativa!==sessao.current) return;
      conectado.current=true;
      setDados(painel);
    }).catch(e=>{
      if(tentativa!==sessao.current) return;
      if(e instanceof ApiErro&&e.status===401) {
        conectado.current=false;
        setDados(undefined);
        setEdicao(undefined);
        if(inicial) return;
      }
      setErro(mensagem(e));
    });
  },[]);
  useEffect(()=>carregar(true),[carregar]);
  useAtualizacoes(carregar);
  async function entrar(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    setErro('');setOcupado(true);
    const form=e.currentTarget;
    const segredo=String(new FormData(form).get('segredo'));
    form.reset();
    ++sessao.current;
    try{
      await api('/api/admin/session',segredo,{});
      setDados(await api<Admin>('/api/admin'));
      conectado.current=true;
    }catch(e){setErro(mensagem(e));}finally{setOcupado(false);}
  }
  async function sair(){
    ++sessao.current;
    conectado.current=false;
    setDados(undefined);setEdicao(undefined);setStatus('');setErro('');setOcupado(true);
    try{
      const resposta=await fetch('/api/admin/session',{method:'DELETE'});
      if(!resposta.ok) throw new Error('Não foi possível revogar a sessão administrativa.');
    }catch(e){setErro(mensagem(e));}finally{setOcupado(false);}
  }
  async function fazer(a:object){
    if(ocupado) return;
    setOcupado(true);setErro('');setStatus('');
    try{
      const resultado=await api<unknown>('/api/admin',null,a);
      setDados(await api<Admin>('/api/admin'));
      if('acao' in a&&a.acao==='salvar') setEdicao(undefined);
      setStatus(resultado==='CONCILIACAO'?'Pagamento registrado para conciliação.':'Alteração registrada.');
    }catch(e){
      if(e instanceof ApiErro&&e.status===401){conectado.current=false;setDados(undefined);setEdicao(undefined);}
      setErro(mensagem(e));
    }finally{setOcupado(false);}
  }
  return <>
    <h1 className="room-title">Administração</h1>
    {erro&&<p className="error" role="alert">{erro}</p>}
    {status&&<p className="notice" role="status">{status}</p>}
    {!dados?<form className="panel stack" onSubmit={entrar}><label>Token de administração<input name="segredo" type="password" required autoComplete="current-password" maxLength={256}/></label><div><button disabled={ocupado}>Entrar</button></div></form>:<>
      <button className="secondary" disabled={ocupado} onClick={()=>void sair()}>Sair</button>
      <section className="section" aria-label="Configuração de salas">
        <FormSala key={edicao?.id??'nova'} sala={edicao} onSave={a=>{
          if('sala' in a){const parse=configSala.safeParse(a.sala);if(!parse.success){setErro(parse.error.issues[0].message);return;}}
          void fazer(a);
        }}/>
        {edicao&&<button className="secondary mt-3" onClick={()=>setEdicao(undefined)}>Cancelar edição</button>}
      </section>
      <section className="section"><h2>Salas e financeiro</h2><div className="grid-cards">{dados.salas.map(s=>{
        const f=dados.financeiro.find(f=>f.id===s.id);
        return <article className="panel stack" key={s.id}>
          <div className="row spread"><h3>{s.titulo}</h3><span className="status">{s.status}</span></div>
          <p>{s.confirmadas}/{s.capacidade} confirmadas</p>
          {f&&<dl>
            <div className="row spread"><dt>Arrecadado bruto</dt><dd>{reais(f.bruto)}</dd></div>
            <div className="row spread"><dt>Prêmios registrados</dt><dd>{reais(f.premios)}</dd></div>
            <div className="row spread"><dt>Reembolsos confirmados</dt><dd>{reais(f.reembolsos)}</dd></div>
            <div className="row spread"><dt>Saldo antes de taxas</dt><dd>{reais(f.saldo)}</dd></div>
          </dl>}
          <div className="row">
            {s.status!=='ENCERRADA'&&<button className="secondary" onClick={()=>{setEdicao(s);window.scrollTo({top:0,behavior:'smooth'});}}>Editar</button>}
            <button className="secondary" disabled={ocupado} onClick={()=>void fazer({acao:'clonar',id:s.id})}>Clonar</button>
            {s.status!=='ENCERRADA'&&<button className="secondary" disabled={ocupado} onClick={()=>void fazer({acao:s.status==='PAUSADA'?'retomar':'pausar',id:s.id})}>{s.status==='PAUSADA'?'Retomar':'Pausar'}</button>}
            {s.status!=='ENCERRADA'&&<button className="secondary" disabled={ocupado} onClick={()=>{
              if(window.confirm('Encerrar '+s.titulo+'? O sorteio será interrompido, reservas pendentes serão canceladas e entradas pagas serão listadas para reembolso.'))
                void fazer({acao:'encerrar',id:s.id});
            }}>Encerrar</button>}
          </div>
        </article>;
      })}</div></section>
      <RoletaForm config={dados.roleta} ocupado={ocupado} salvar={config=>void fazer({acao:'configurar-roleta',config})}/>
      <section className="section"><h2>Pagamentos de entrada</h2>
        {!dados.pendentes.length&&<p className="muted">Nenhuma reserva pendente.</p>}
        {dados.pendentes.map(p=>{
          const manual=!dados.checkoutAutomatico&&!p.tem_checkout;
          return <form className="panel stack" key={p.id} onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget);
          if(manual) {
            if(window.confirm('Você conferiu o recebimento no extrato? Esta ação confirma a cota.'))
              void fazer({acao:'confirmar-manual',id:p.id,valor:Number(f.get('valor')),referencia:f.get('transacao')});
          } else void fazer({acao:'confirmar',pagamento:{order_nsu:p.id,transaction_nsu:f.get('transacao'),invoice_slug:f.get('fatura')}});
        }}><h3>{dados.salas.find(s=>s.id===p.sala_id)?.titulo} · {p.numero_cota===null?`Pedido com ${p.quantidade} cartela(s)`:`Cota ${p.numero_cota}`} · {reais(p.valor_centavos)}</h3>
          <code className="selo">{p.id}</code>
          {manual?<div className="fields"><label>Valor recebido em centavos<input required type="number" min={1} name="valor"/></label>
            <label>ID da transação no extrato<input required name="transacao" minLength={6} maxLength={160}/></label></div>
            :<div className="fields"><label>ID da transação InfinitePay<input required name="transacao"/></label>
            <label>Código da fatura<input required name="fatura"/></label></div>}
          {!manual&&!dados.checkoutAutomatico&&<p className="muted">Esta reserva tem checkout vinculado. Reative a chave e a InfiniteTag do provedor para verificar o pagamento.</p>}
          <div><button disabled={ocupado||(!manual&&!dados.checkoutAutomatico)}>{manual?'Confirmar recebimento manual':'Verificar e confirmar pagamento'}</button></div></form>;
        })}
        {!!dados.tardios.length&&<div className="panel stack"><h3>Reembolsos e pagamentos tardios</h3>
          {dados.tardios.map(p=><form className="stack" key={p.transacao_ref} onSubmit={e=>{
            e.preventDefault();
            const comprovante=new FormData(e.currentTarget).get('comprovante');
            void fazer({acao:'reembolso-confirmado',transacao:p.transacao_ref,comprovante});
          }}>
            <p>{p.origem==='ENCERRAMENTO'?'Rodada encerrada':'Pagamento após liberação da cota'} · {reais(p.valor_centavos)}</p>
            <code className="selo">{p.id} · {p.transacao_ref}</code>
            {p.conciliado_em?<p>Reembolso confirmado · {p.comprovante_ref}</p>:
              <div className="row"><label>Referência do estorno<input name="comprovante" required maxLength={1000}/></label>
              <button className="self-end" disabled={ocupado}>Registrar reembolso efetuado</button></div>}
          </form>)}</div>}
      </section>
      <section className="section"><h2>Prêmios e depoimentos</h2>
        {!dados.ganhadores.length&&<p className="muted">Nenhum prêmio registrado.</p>}
        {dados.ganhadores.map(g=><article className="panel stack" key={g.id}>
          <h3>{dados.salas.find(s=>s.id===g.sala_id)?.titulo} · {g.posicao}º lugar · {reais(g.valor_premio_centavos)}</h3>
          <p>Pix {g.status_pix_saida} · {g.tipo_chave_pix??'Chave ausente'} {g.chave_pix??''}</p>
          {g.comprovante_ref&&<p className="selo">{g.comprovante_ref}</p>}
          {['PENDENTE','FALHA'].includes(g.status_pix_saida)&&<form className="row" onSubmit={e=>{
            e.preventDefault();const comprovante=new FormData(e.currentTarget).get('comprovante');void fazer({acao:'premio-pago',id:g.id,comprovante});
          }}><label>Referência do comprovante<input name="comprovante" required maxLength={1000}/></label><button disabled={ocupado} className="self-end">Marcar Pix pago</button></form>}
          {g.video_url_ou_nota&&<Depoimento valor={g.video_url_ou_nota} label="Abrir depoimento"/>}
          {g.video_url_ou_nota&&(g.video_aprovado?<span className="status justify-self-start">Depoimento aprovado</span>:
            <div><button disabled={ocupado} onClick={()=>void fazer({acao:'aprovar-video',id:g.id})}>Aprovar vídeo e creditar cartela</button></div>)}
        </article>)}
      </section>
    </>}
  </>;
}
