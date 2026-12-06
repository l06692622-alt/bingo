'use client';
import {useState} from 'react';
import {configRoleta,tiposRoleta,type ConfigRoleta} from '@/lib/premios-roleta';

const nomes={PERCENTUAL:'Desconto percentual',CARTELA:'Cartela grátis',FIXO:'Desconto em reais',NADA:'Sem prêmio'};

export default function RoletaForm({config,salvar,ocupado}:{config:ConfigRoleta;salvar:(c:ConfigRoleta)=>void;ocupado:boolean}){
  const [erro,setErro]=useState('');
  return <form className="panel stack section" onSubmit={e=>{
    e.preventDefault();
    const dados=new FormData(e.currentTarget);
    const resultado=configRoleta.safeParse({ativa:dados.has('ativa'),premios:tiposRoleta.map(tipo=>({
      tipo,valor:Number(dados.get('valor-'+tipo)),peso:Number(dados.get('peso-'+tipo)),
    }))});
    if(!resultado.success){setErro(resultado.error.issues[0].message);return;}
    setErro('');salvar(resultado.data);
  }}>
    <h2>Configuração da roleta diária</h2>
    <label className="row"><input name="ativa" type="checkbox" defaultChecked={config.ativa}/> Roleta habilitada</label>
    <p className="muted">As chances são proporcionais aos pesos. Peso zero desativa o prêmio.</p>
    {tiposRoleta.map(tipo=>{
      const premio=config.premios.find(p=>p.tipo===tipo);
      return <fieldset className="fields" key={tipo}>
        <legend>{nomes[tipo]}</legend>
        {tipo==='PERCENTUAL'&&<label>Percentual<input name={'valor-'+tipo} defaultValue={premio?.valor??10} type="number" min={1} max={100} required/></label>}
        {tipo==='FIXO'&&<label>Desconto em centavos<input name={'valor-'+tipo} defaultValue={premio?.valor??500} type="number" min={1} max={999999999} required/></label>}
        <label>Peso<input name={'peso-'+tipo} defaultValue={premio?.peso??0} type="number" min={0} max={10000} required/></label>
      </fieldset>;
    })}
    {erro&&<p role="alert" className="error">{erro}</p>}
    <div><button disabled={ocupado}>Salvar roleta</button></div>
  </form>;
}
