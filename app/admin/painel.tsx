'use client';
import {useCallback,useState,type FormEvent} from 'react';
import type {Admin,Sala} from '@/lib/model';
import {api,mensagem,reais,useAtualizacoes} from '@/lib/browser';
import {configSala} from '@/lib/validacao';

function FormSala({sala,onSave}:{sala?:Sala;onSave:(a:object)=>void}) {
  const [premios,setPremios]=useState(sala?.premios_json??[{valor:0,bonus:0}]);
  const campos=[
    ['capacidade','Capacidade'],['valor_cartela_centavos','Preço em centavos'],
    ['intervalo_pedra_ms','Intervalo entre pedras em ms'],['contagem_segundos','Contagem em segundos'],
    ['reserva_segundos','Duração da reserva em segundos'],['teto_premio_centavos','Teto total em centavos'],
  ] as const;
  function salvar(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const dados={titulo:f.get('titulo'),codigo_grupo:f.get('codigo_grupo'),modo_vitoria:f.get('modo_vitoria'),
      ...Object.fromEntries(campos.map(([k])=>[k,Number(f.get(k))])),premios_json:premios};
    onSave({acao:'salvar',id:sala?.id,sala:dados});
  }
  return <form className="panel stack" onSubmit={salvar}>
    <h3>{sala?'Editar '+sala.titulo:'Criar sala'}</h3>
    <div className="fields">
      <label>Título<input name="titulo" required maxLength={120} defaultValue={sala?.titulo}/></label>
      <label>Código do grupo<input name="codigo_grupo" maxLength={80} defaultValue={sala?.codigo_grupo}/></label>
      <label>Modo de vitória<select name="modo_vitoria" defaultValue={sala?.modo_vitoria}><option value="CARTELA_CHEIA">Cartela cheia</option><option value="LINHA_OU_CHEIA">Linha, coluna, diagonal ou cartela cheia</option></select></label>
      {campos.map(([k,nome]) => <label key={k}>{nome}<input name={k} type="number" required min={0} max={999999999} defaultValue={sala?.[k]}/></label>)}
    </div>
    <h3>Prêmios por posição</h3>
    {premios.map((p,i)=><fieldset key={i} className="fields">
      <legend>{i+1}º lugar</legend>
      <label>Valor em centavos<input type="number" required min={0} value={p.valor} onChange={e=>{
        const valor=Number(e.target.value);setPremios(list=>list.map((item,k)=>k===i?{...item,valor}:item));
      }}/></label>
      <label>Cartelas bônus<input type="number" required min={0} value={p.bonus} onChange={e=>{
        const bonus=Number(e.target.value);setPremios(list=>list.map((item,k)=>k===i?{...item,bonus}:item));
      }}/></label>
      <button type="button" className="secondary self-end" disabled={premios.length===1} onClick={()=>setPremios(list=>list.filter((_,k)=>k!==i))}>Remover posição</button>
    </fieldset>)}
    <div className="row"><button type="button" className="secondary" onClick={()=>setPremios(list=>[...list,{valor:0,bonus:0}])}>Adicionar posição</button><button>Salvar sala</button></div>
  </form>;
}

export default function Painel(){
  const [token,setToken]=useState('');
  const [dados,setDados]=useState<Admin>();
  const [erro,setErro]=useState('');
  const [status,setStatus]=useState('');
  const [ocupado,setOcupado]=useState(false);
  const [edicao,setEdicao]=useState<Sala>();
  const carregar=useCallback(()=>{
    if(token) void api<Admin>('/api/admin',token).then(setDados).catch(e=>setErro(mensagem(e)));
  },[token]);
  useAtualizacoes(carregar);
  async function entrar(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setErro('');
    const segredo=String(new FormData(e.currentTarget).get('segredo'));
    try{setDados(await api<Admin>('/api/admin',segredo));setToken(segredo);}catch(e){setErro(mensagem(e));}
  }
  async function fazer(a:object){
    if(ocupado) return;
    setOcupado(true);setErro('');setStatus('');
    try{
      const resultado=await api<unknown>('/api/admin',token,a);
      setDados(await api<Admin>('/api/admin',token));
      if('acao' in a&&a.acao==='salvar') setEdicao(undefined);
      setStatus(resultado==='CONCILIACAO'?'Pagamento registrado para conciliação.':'Alteração registrada.');
    }catch(e){setErro(mensagem(e));}finally{setOcupado(false);}
  }
  return <>
    <h1 className="room-title">Administração</h1>
    {erro&&<p className="error" role="alert">{erro}</p>}
    {status&&<p className="notice" role="status">{status}</p>}
    {!dados?<form className="panel stack" onSubmit={entrar}><label>Token de administração<input name="segredo" type="password" required autoComplete="current-password"/></label><div><button>Entrar</button></div></form>:<>
      <button className="secondary" onClick={()=>{setToken('');setDados(undefined);setEdicao(undefined);}}>Sair</button>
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
            <div className="row spread"><dt>Saldo bruto após prêmios</dt><dd>{reais(f.saldo)}</dd></div>
          </dl>}
          <div className="row">
            {s.status==='ABERTA'&&<button className="secondary" onClick={()=>{setEdicao(s);window.scrollTo({top:0,behavior:'smooth'});}}>Editar</button>}
            <button className="secondary" disabled={ocupado} onClick={()=>void fazer({acao:'clonar',id:s.id})}>Clonar</button>
            {s.status!=='ENCERRADA'&&<button className="secondary" disabled={ocupado} onClick={()=>void fazer({acao:s.status==='PAUSADA'?'retomar':'pausar',id:s.id})}>{s.status==='PAUSADA'?'Retomar':'Pausar'}</button>}
          </div>
        </article>;
      })}</div></section>
      <section className="section"><h2>Pagamentos de entrada</h2>
        {!dados.pendentes.length&&<p className="muted">Nenhuma reserva pendente.</p>}
        {dados.pendentes.map(p=><form className="panel stack" key={p.id} onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget);
          void fazer({acao:'confirmar',pagamento:{order_nsu:p.id,transaction_nsu:f.get('transacao'),invoice_slug:f.get('fatura')}});
        }}><h3>{dados.salas.find(s=>s.id===p.sala_id)?.titulo} · Cota {p.numero_cota} · {reais(p.valor_centavos)}</h3>
          <code className="selo">{p.id}</code>
          <div className="fields"><label>ID da transação InfinitePay<input required name="transacao"/></label>
          <label>Código da fatura<input required name="fatura"/></label></div>
          <div><button disabled={ocupado}>Verificar e confirmar pagamento</button></div></form>)}
        {!!dados.tardios.length&&<div className="panel"><h3>Pagamentos para conciliar</h3>
          {dados.tardios.map(p=><p className="selo" key={p.transacao_ref}>{p.id} · {reais(p.valor_centavos)} · {p.transacao_ref}</p>)}</div>}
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
          {g.video_url_ou_nota&&<p>{/^https?:\/\//i.test(g.video_url_ou_nota)?<a className="selo" href={g.video_url_ou_nota} target="_blank" rel="noreferrer">Abrir depoimento</a>:g.video_url_ou_nota}</p>}
          {g.video_url_ou_nota&&(g.video_aprovado?<span className="status justify-self-start">Depoimento aprovado</span>:
            <div><button disabled={ocupado} onClick={()=>void fazer({acao:'aprovar-video',id:g.id})}>Aprovar vídeo e creditar cartela</button></div>)}
        </article>)}
      </section>
    </>}
  </>;
}
