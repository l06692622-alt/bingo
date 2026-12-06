import type {z} from 'zod';
import {Falha,query,transaction} from './db';
import {alternarSala,aprovarVideo,auditoria,confirmarPagamento,salasSql,travarSala} from './operacoes';
import type {configSala,adminAcao} from './validacao';
import type {Admin,Sala,Financeiro,Pendente,PagamentoTardio} from './model';

export async function painel():Promise<Admin> {
  const [salas,financeiro,pendentes,ganhadores,tardios] = await Promise.all([
    query<Sala>(salasSql+' order by s.criado_em desc'),
    query<Financeiro>(`select id,bruto,premios,bruto-premios as saldo from
      (select s.id,coalesce((select sum(valor_centavos) from cartelas where sala_id=s.id and status_pagamento='PAGO'),0)::float8 bruto,
      coalesce((select sum(valor_premio_centavos) from ganhadores where sala_id=s.id),0)::float8 premios from salas s) t`),
    query<Pendente>(`select id,sala_id,numero_cota,valor_centavos,expira_em from cartelas
      where status_pagamento='PENDENTE' and expira_em>now() order by expira_em`),
    query<Admin['ganhadores'][number]>(`select g.*,u.chave_pix,u.tipo_chave_pix,c.codigo_carimbo
      from ganhadores g join usuarios u on u.id=g.usuario_id join cartelas c on c.id=g.cartela_id order by g.criado_em desc`),
    query<PagamentoTardio>('select id,sala_id,valor_centavos,transacao_ref from pagamentos_tardios order by criado_em desc'),
  ]);
  return {salas:salas.rows,financeiro:financeiro.rows,pendentes:pendentes.rows,ganhadores:ganhadores.rows,tardios:tardios.rows};
}

const campos = ['titulo','codigo_grupo','capacidade','valor_cartela_centavos','modo_vitoria','intervalo_pedra_ms',
  'contagem_segundos','reserva_segundos','teto_premio_centavos','premios_json'] as const;

export async function administrar(a:z.infer<typeof adminAcao>) {
  if(a.acao==='confirmar') return confirmarPagamento(a.pagamento,'ADMIN');
  return transaction(async db=>{
    switch(a.acao) {
      case 'salvar':
      case 'clonar': {
        const sala:z.infer<typeof configSala> = a.acao==='clonar' ? await travarSala(db,a.id) : a.sala;
        const valores = campos.map(k=>k==='premios_json'?JSON.stringify(sala[k]):sala[k]);
        const parametros = campos.map((_,i)=>'$'+(i+1));
        if(a.acao==='salvar' && a.id) {
          const anterior=await travarSala(db,a.id);
          const cartelas=await db.query('select 1 from cartelas where sala_id=$1 limit 1',[a.id]);
          if(anterior.status!=='ABERTA' || cartelas.rowCount) throw new Falha('A configuração fica bloqueada após a primeira reserva ativa ou confirmada.',409);
          await db.query('update salas set '+campos.map((k,i)=>k+'='+parametros[i]).join(',')+' where id=$'+(campos.length+1),[...valores,a.id]);
          await auditoria(db,'SALA_EDITADA',a.id,{configuracao:a.sala});
          return a.id;
        }
        if(a.acao==='clonar') valores[0]=sala.titulo.slice(0,112)+' (cópia)';
        const {rows:[nova]}=await db.query<{id:string}>('insert into salas('+campos.join(',')+') values('+parametros.join(',')+') returning id',valores);
        await auditoria(db,a.acao==='clonar'?'SALA_CLONADA':'SALA_CRIADA',nova.id,{origem:a.id??null});
        return nova.id;
      }
      case 'pausar':
      case 'retomar':
        return alternarSala(db,a.id,a.acao);
      case 'aprovar-video':
        return aprovarVideo(db,a.id);
      case 'premio-pago': {
        const {rows:[g]}=await db.query<{sala_id:string}>(`update ganhadores set status_pix_saida='PAGO',
          comprovante_ref=$2 where id=$1 and status_pix_saida in ('PENDENTE','FALHA') returning sala_id`,[a.id,a.comprovante]);
        if(!g) throw new Falha('Prêmio indisponível para baixa.',409);
        await auditoria(db,'PIX_SAIDA_PAGO',g.sala_id,{ganhador:a.id});
      }
    }
  });
}
