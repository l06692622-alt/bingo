'use client';

import {useEffect,useState,type ComponentType} from 'react';
import styles from './globo-sorteio.module.css';

type CenaProps={pedras:number[];onFalha?:()=>void};

function GloboCss(){
  return <div className={styles.maquina} aria-hidden="true">
    <div className={styles.globo} aria-hidden="true">
      <div className={styles.giro}>
        {Array.from({length:5},(_,i)=><span key={i} className={styles.bolinha}/>)}
      </div>
    </div>
    <div className={styles.suporte}/>
  </div>;
}

export default function GloboSorteio({pedras}:{pedras:number[]}){
  const [Cena,setCena]=useState<ComponentType<CenaProps>|null>(null);
  const [modo,setModo]=useState<'3d'|'css'>('css');
  const ultima=pedras.at(-1);

  useEffect(()=>{
    const movimento=window.matchMedia('(prefers-reduced-motion: reduce)');
    let ativo=true;
    const carregar=()=>{
      if(movimento.matches){setModo('css');return;}
      void import('./globo-sorteio-3d').then(modulo=>{
        if(ativo&&!movimento.matches){setCena(()=>modulo.default);setModo('3d');}
      }).catch(()=>{});
    };
    carregar();
    movimento.addEventListener('change',carregar);
    return ()=>{ativo=false;movimento.removeEventListener('change',carregar);};
  },[]);

  const usando3d=Boolean(Cena)&&modo==='3d';

  return <div className={styles.arena}>
    <div className={styles.palco}>
      <div className={styles.cena} aria-hidden="true">
        {usando3d&&Cena?<Cena pedras={pedras} onFalha={()=>setModo('css')}/>:<GloboCss/>}
      </div>
      <div className={styles.painelPedra} role="status" aria-live="polite">
        <span>Pedra da vez</span>
        <strong className={styles.pedra} key={ultima}>{ultima??'–'}</strong>
        <small>{ultima?`${pedras.length}ª chamada`:'Aguardando o sorteio'}</small>
      </div>
    </div>
    <h3>Pedras sorteadas · {pedras.length}/75</h3>
    <ol className={styles.historico} aria-label="Pedras em ordem de saída">
      {pedras.map((pedra,i)=><li key={pedra} aria-current={i===pedras.length-1?'true':undefined}>{pedra}</li>)}
    </ol>
  </div>;
}
