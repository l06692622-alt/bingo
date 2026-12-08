import {query} from './db';
import {erroResumido,logEvento} from './log';

function dias(nome:string,padrao:number) {
  const valor=Number(process.env[nome]);
  return Number.isInteger(valor)&&valor>0?valor:padrao;
}

/** Rotina diária de retenção de dados operacionais. O log de auditoria é
 * imutável por trigger e não é apagado por aqui; sua retenção é documentada
 * em docs/LGPD.md e deve seguir a obrigação legal aplicável. */
export async function limparDadosOperacionais() {
  const reservas=dias('RETENCAO_RESERVAS_DIAS',180);
  const pagamentos=dias('RETENCAO_PAGAMENTOS_DIAS',1825);
  const agendamentos=dias('RETENCAO_AGENDAMENTOS_DIAS',30);
  try {
    const [r,p,a]=await Promise.all([
      query(`delete from reservas_expiradas where expirada_em < clock_timestamp()-$1::int*interval '1 day'`,[reservas]),
      query(`delete from pagamentos_tardios where conciliado_em is not null
        and criado_em < clock_timestamp()-$1::int*interval '1 day'`,[pagamentos]),
      query(`delete from agendamentos_workflow where criado_em < clock_timestamp()-$1::int*interval '1 day'`,[agendamentos]),
    ]);
    const resultado={reservas:r.rowCount??0,pagamentos:p.rowCount??0,agendamentos:a.rowCount??0};
    logEvento('info','retencao_aplicada',resultado);
    return resultado;
  } catch(error) {
    logEvento('error','retencao_falhou',erroResumido(error));
    throw error;
  }
}
