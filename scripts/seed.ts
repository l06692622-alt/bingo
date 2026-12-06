import {Client} from 'pg';
import {modelosSala} from '../lib/modelos-sala';
import {configSala} from '../lib/validacao';

async function seed(){
  const url=process.env.DATABASE_URL;
  if(!url||URL.parse(url)?.hostname.includes('-pooler.')) throw new Error('Use DATABASE_URL direto para rodar o seed.');
  const db=new Client({connectionString:url,enableChannelBinding:true,connectionTimeoutMillis:8000});
  try {
    await db.connect();
    await db.query('begin');
    await db.query("select pg_advisory_xact_lock(hashtext('bingo_da_sorte_seed'))");
    for(const modelo of modelosSala){
      const sala=configSala.parse(modelo);
      const dados=[modelo.codigo_modelo,sala.titulo,sala.codigo_grupo,sala.capacidade,sala.valor_cartela_centavos,
        sala.modo_vitoria,sala.intervalo_pedra_ms,sala.contagem_segundos,sala.reserva_segundos,
        sala.teto_premio_centavos,JSON.stringify(sala.premios_json)];
      const {rows:[anterior]}=await db.query('select id,titulo,status from salas where codigo_modelo=$1',[modelo.codigo_modelo]);
      if(anterior){console.log('Preservada: '+anterior.titulo+' ('+anterior.status+')');continue;}
      const legado=modelo.codigo_modelo==='demo'?await db.query<{id:string}>(`
        select id from salas s where codigo_modelo is null and codigo_grupo='DEMO'
          and titulo='Rodada de demonstração' and capacidade=1 and valor_cartela_centavos=0 and status='ABERTA'
          and not exists(select 1 from cartelas_emitidas c where c.sala_id=s.id)
          order by criado_em limit 1 for update`):null;
      const legadoId=legado?.rows[0]?.id;
      const {rows:[nova]}=legadoId
        ?await db.query<{id:string}>(`update salas set codigo_modelo=$1,titulo=$2,codigo_grupo=$3,capacidade=$4,
          valor_cartela_centavos=$5,modo_vitoria=$6,intervalo_pedra_ms=$7,contagem_segundos=$8,
          reserva_segundos=$9,teto_premio_centavos=$10,premios_json=$11 where id=$12 returning id`,[...dados,legadoId])
        :await db.query<{id:string}>(`insert into salas(codigo_modelo,titulo,codigo_grupo,capacidade,valor_cartela_centavos,
          modo_vitoria,intervalo_pedra_ms,contagem_segundos,reserva_segundos,teto_premio_centavos,premios_json)
          values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,dados);
      await db.query("insert into logs_auditoria(tipo_evento,sala_id,payload_json) values('SALA_OFICIAL_CONFIGURADA',$1,$2)",
        [nova.id,{modelo:modelo.codigo_modelo,reutilizada:!!legadoId}]);
      console.log('Configurada: '+sala.titulo);
    }
    await db.query('commit');
  } catch(error) {
    await db.query('rollback').catch(()=>{});
    throw error;
  } finally {
    await db.end();
  }
}
seed().catch(error=>{
  console.error('Falha no seed:',error instanceof Error?error.name:'Erro');
  process.exitCode=1;
});
