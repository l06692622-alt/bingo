import {usuarioObrigatorio} from '@/lib/auth';
import {query} from '@/lib/db';
import {edicaoDemoSql} from '@/lib/demonstracao';
import {endpoint} from '@/lib/http';
import {limitar} from '@/lib/limites';
import type {HistoricoJogador} from '@/lib/model';

export const GET=endpoint(async req=>{
  const uid=await usuarioObrigatorio(req);
  await limitar('historico-jogador',uid,30,60);
  const [perfil,cartelas,premios,pedidos]=await Promise.all([
    query<{creditos_cartela:number}>('select creditos_cartela from usuarios where id=$1',[uid]),
    query<HistoricoJogador['cartelas'][number]>(`select c.id,c.sala_id,c.numero_cota,c.codigo_carimbo,c.status_pagamento,
      s.titulo,${edicaoDemoSql} as edicao from cartelas c join salas s on s.id=c.sala_id
      where c.usuario_id=$1 and c.status_pagamento in ('PAGO','CORTESIA')
      order by c.pago_em desc nulls last,c.id limit 100`,[uid]),
    query<HistoricoJogador['premios'][number]>(`select g.id,g.sala_id,g.posicao,g.valor_premio_centavos,g.cartela_bonus_ganha,
      s.titulo,${edicaoDemoSql} as edicao from ganhadores g join salas s on s.id=g.sala_id
      where g.usuario_id=$1 order by g.criado_em desc,g.id limit 100`,[uid]),
    query<HistoricoJogador['pedidos'][number]>(`select p.id,p.sala_id,s.titulo,p.valor_centavos,
      case when p.status<>'PAGO' and exists(select 1 from pagamentos_tardios t where t.id=p.id and t.conciliado_em is null)
        then 'CONCILIACAO'
        when p.status='PENDENTE' and p.expira_em<=clock_timestamp() then 'EXPIRADO' else p.status end as status
      from pedidos_cartelas p join salas s on s.id=p.sala_id where p.usuario_id=$1 and p.valor_centavos>0
      order by p.criado_em desc,p.id limit 100`,[uid]),
  ]);
  return {creditos:perfil.rows[0]?.creditos_cartela??0,cartelas:cartelas.rows,premios:premios.rows,pedidos:pedidos.rows};
});
