import {query,transaction} from './db';
import type {ProximaDemo,Sala} from './model';

export const edicaoDemoSql=`case when s.codigo_grupo='DEMO' and s.valor_cartela_centavos=0 then
  (select count(*)::int from salas ed where ed.codigo_grupo='DEMO' and ed.valor_cartela_centavos=0
    and (ed.criado_em,ed.id)<=(s.criado_em,s.id)) end`;

export async function proximaDemonstracao(sala:Sala):Promise<ProximaDemo|null>{
  if(sala.status!=='ENCERRADA'||!sala.edicao||sala.encerramento_manual||!sala.encerrada_em) return null;
  const {rows:[nova]}=await query<{id:string;status:string;edicao:number}>(`select s.id,s.status,${edicaoDemoSql} as edicao
    from salas s where s.codigo_grupo='DEMO' and s.valor_cartela_centavos=0 and
    (s.criado_em,s.id)>(select criado_em,id from salas where id=$1)
    order by s.criado_em desc,s.id desc limit 1`,[sala.id]);
  if(nova) return nova.status==='ENCERRADA'?null:{id:nova.id,edicao:nova.edicao,abre_em:null};
  return {id:null,edicao:sala.edicao+1,
    abre_em:new Date(Date.parse(sala.encerrada_em)+sala.contagem_segundos*1000).toISOString()};
}

export async function reporDemonstracao(origem?:string) {
  return transaction(async db=>{
    await db.query("select pg_advisory_xact_lock(hashtext('bingo-demonstracao'))");
    const {rows:[nova]}=await db.query<{id:string}>(`with ultima as (
      select * from salas where codigo_grupo='DEMO' and valor_cartela_centavos=0
      order by criado_em desc,id desc limit 1
    )
    insert into salas(titulo,codigo_grupo,codigo_modelo,capacidade,valor_cartela_centavos,modo_vitoria,
      intervalo_pedra_ms,contagem_segundos,reserva_segundos,teto_premio_centavos,premios_json)
    select titulo,codigo_grupo,'demo-rodada:'||id::text,capacidade,0,modo_vitoria,
      intervalo_pedra_ms,contagem_segundos,reserva_segundos,teto_premio_centavos,premios_json
    from ultima where status='ENCERRADA' and not encerramento_manual
      and encerrada_em+contagem_segundos*interval '1 second'<=clock_timestamp()
      and ($1::uuid is null or id=$1)
      and not exists(select 1 from salas where codigo_grupo='DEMO' and valor_cartela_centavos=0 and status<>'ENCERRADA')
    on conflict(codigo_modelo) do nothing returning id`,[origem??null]);
    if(nova) await db.query(`insert into logs_auditoria(tipo_evento,sala_id,payload_json)
      values('DEMONSTRACAO_REABERTA',$1,$2)`,[nova.id,{origem:origem??null}]);
    return nova?.id??null;
  });
}
