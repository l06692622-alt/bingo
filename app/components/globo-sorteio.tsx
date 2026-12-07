import styles from './globo-sorteio.module.css';

export default function GloboSorteio({pedras}:{pedras:number[]}){
  const ultima=pedras.at(-1);
  return <div className={styles.arena}>
    <div className={styles.globo} aria-hidden="true">
      <div className={styles.giro}>
        {Array.from({length:5},(_,i)=><span key={i} className={styles.bolinha}/>)}
      </div>
    </div>
    <div className={styles.saida} role="status" aria-label={ultima?`Última pedra, ${ultima}`:'Aguardando a primeira pedra'}>
      <strong className={styles.pedra} key={ultima}>{ultima??'–'}</strong>
      <span>Última pedra</span>
    </div>
    <h3>Pedras sorteadas · {pedras.length}/75</h3>
    <ol className={styles.historico} aria-label="Pedras em ordem de saída">
      {pedras.map((pedra,i)=><li key={pedra} aria-current={i===pedras.length-1?'true':undefined}>{pedra}</li>)}
    </ol>
  </div>;
}
