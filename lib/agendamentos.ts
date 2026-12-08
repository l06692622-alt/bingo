import {aposCommit,query} from './db';
import {erroResumido,logEvento} from './log';

/**
 * Reivindica uma chave de agendamento no banco e só então inicia o workflow.
 * A reivindicação impede que cron, webhook e fluxo durável criem execuções
 * duplicadas. Se o start falhar, a chave é liberada para a próxima tentativa.
 */
export async function agendarWorkflow(chave:string,expiraEm:Date|null,iniciar:()=>Promise<unknown>) {
  if(process.env.VERCEL!=='1') return;
  const executar=async()=>{
    try {
      if(expiraEm) {
        await query('delete from agendamentos_workflow where chave=$1 and expira_em is not null and expira_em<=clock_timestamp()',[chave]);
      }
      const {rowCount}=await query(`insert into agendamentos_workflow(chave,expira_em)
        values($1,$2) on conflict(chave) do nothing`,[chave,expiraEm]);
      if(!rowCount) return;
      await iniciar();
      logEvento('info','workflow_agendado',{chave});
    } catch(error) {
      const resumo=erroResumido(error);
      if(/HookConflict/i.test(resumo.nome)||/HookConflict/i.test(resumo.mensagem??'')) {
        logEvento('info','workflow_ja_agendado',{chave});
        return;
      }
      await query('delete from agendamentos_workflow where chave=$1',[chave]).catch(()=>{});
      logEvento('error','workflow_falhou_ao_agendar',{chave,...resumo});
    }
  };
  await aposCommit(executar);
}

export async function agendarExpiracaoPedido(sala:string,pedido:string,expiraEm:Date) {
  const chave='expirar:'+pedido;
  await agendarWorkflow(chave,new Date(expiraEm.getTime()+60*60*1000),async()=>{
    const [{start},{liberarNoPrazo}]=await Promise.all([import('workflow/api'),import('./workflows-sala')]);
    await start(liberarNoPrazo,[sala,expiraEm.toISOString()],{hook:{token:chave}});
  });
}

export async function agendarRodada(sala:string,prazo:Date) {
  const chave='rodada:'+sala;
  await agendarWorkflow(chave,new Date(prazo.getTime()+60*60*1000),async()=>{
    const [{start},{executarRodada}]=await Promise.all([import('workflow/api'),import('./workflows-sala')]);
    await start(executarRodada,[sala,prazo.toISOString()],{hook:{token:chave}});
  });
}

/** Rede de segurança do cron: garante um fluxo durável para cada sala que
 * está em contagem ou sorteio, sem duplicar um fluxo já ativo. */
export async function garantirFluxosRodada() {
  if(process.env.VERCEL!=='1') return 0;
  const {rows}=await query<{id:string;proxima_pedra_em:Date}>(`select id,proxima_pedra_em from salas
    where status in ('CONTAGEM','SORTEANDO') and proxima_pedra_em is not null order by id`);
  for(const sala of rows) await agendarRodada(sala.id,new Date(sala.proxima_pedra_em));
  return rows.length;
}
