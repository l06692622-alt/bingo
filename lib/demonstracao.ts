import {transaction} from './db';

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
      and encerrada_em+interval '120 seconds'<=clock_timestamp()
      and ($1::uuid is null or id=$1)
      and not exists(select 1 from salas where codigo_grupo='DEMO' and valor_cartela_centavos=0 and status<>'ENCERRADA')
    on conflict(codigo_modelo) do nothing returning id`,[origem??null]);
    if(nova) await db.query(`insert into logs_auditoria(tipo_evento,sala_id,payload_json)
      values('DEMONSTRACAO_REABERTA',$1,$2)`,[nova.id,{origem:origem??null}]);
    return nova?.id??null;
  });
}
