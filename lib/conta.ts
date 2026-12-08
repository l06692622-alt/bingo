import {transaction} from './db';
import {auditoria} from './operacoes';

type Conta={id:string;creditos_cartela:number;email_declarado:string|null};

/**
 * Importa a conta anônima do navegador para a conta verificada por e-mail.
 * A operação é explícita (o jogador precisa provar as duas identidades),
 * transacional, move o histórico e revoga as sessões da conta de origem.
 * A conta de origem é removida para não deixar dados órfãos.
 */
export async function vincularContas(navegador:string,verificado:string,nomeVerificado:string) {
  if(navegador===verificado) return {vinculada:false};
  return transaction(async db=>{
    const nome=(nomeVerificado.trim()||'Jogador').slice(0,120);
    await db.query(`insert into usuarios(id,identidade_neon,nome) values($1,$1,$2)
      on conflict(id) do nothing`,[verificado,nome]);
    const {rows:contas}=await db.query<Conta>(`select id,creditos_cartela,email_declarado from usuarios
      where id=any($1::uuid[]) order by id for update`,[[navegador,verificado]]);
    const origem=contas.find(c=>c.id===navegador);
    const destino=contas.find(c=>c.id===verificado);
    if(!origem||!destino) return {vinculada:false};

    await db.query(`update usuarios set creditos_cartela=creditos_cartela+$2,
      email_declarado=coalesce(email_declarado,$3) where id=$1`,
      [verificado,origem.creditos_cartela,origem.email_declarado]);
    // As três tabelas têm FKs compostas entre si. Atualizar tudo no mesmo
    // comando evita que a checagem de FK veja um estado intermediário.
    const {rows:[movidas]}=await db.query<{pedidos:number;cartelas:number;premios:number}>(`
      with p as (update pedidos_cartelas set usuario_id=$2 where usuario_id=$1 returning 1),
           c as (update cartelas set usuario_id=$2 where usuario_id=$1 returning 1),
           g as (update ganhadores set usuario_id=$2 where usuario_id=$1 returning 1)
      select (select count(*) from p)::int as pedidos,
             (select count(*) from c)::int as cartelas,
             (select count(*) from g)::int as premios`,[navegador,verificado]);
    await db.query('update movimentacoes_credito set usuario_id=$2 where usuario_id=$1',[navegador,verificado]);
    await db.query('update roleta_giros set usuario_id=$2 where usuario_id=$1',[navegador,verificado]);
    await db.query('update reservas_expiradas set usuario_id=$2 where usuario_id=$1',[navegador,verificado]);
    await db.query('delete from jogador_sessoes where usuario_id=$1',[navegador]);
    await db.query('delete from usuarios where id=$1',[navegador]);
    await auditoria(db,'CONTAS_VINCULADAS',null,{origem:navegador,destino:verificado,...movidas});
    return {vinculada:true,...movidas};
  });
}
