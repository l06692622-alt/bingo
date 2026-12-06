import {randomInt} from 'node:crypto';
import type {PoolClient} from 'pg';
import {Falha,query,transaction} from './db';
import {configRoleta,precoComPremio,type ConfigRoleta,type PremioRoleta} from './premios-roleta';

const acessoSql=`select
  exists(select 1 from usuarios where id=$1) as tem_perfil,
  exists(select 1 from cartelas c join salas s on s.id=c.sala_id
    where c.usuario_id=$1 and c.status_pagamento='PAGO' and c.valor_centavos>0 and not s.encerramento_manual) as elegivel,
  (select max(criado_em)+interval '24 hours' from roleta_giros where usuario_id=$1) as proximo_em,
  clock_timestamp() as agora`;

type Acesso={tem_perfil:boolean;elegivel:boolean;proximo_em:Date|null;agora:Date};
type Giro=PremioRoleta & {id:string;criado_em:Date};
export type EstadoRoleta={ativa:boolean;elegivel:boolean;proximo_em:Date|null;ultimo:Giro|null;beneficios:PremioRoleta[];premios:ConfigRoleta['premios']};

export async function lerConfigRoleta(){
  const {rows:[c]}=await query<ConfigRoleta>('select ativa,premios from roleta_config where id=1');
  return configRoleta.parse(c);
}

export async function estadoRoleta(uid:string):Promise<EstadoRoleta>{
  const [config,a,ultimo,beneficios]=await Promise.all([
    lerConfigRoleta(),query<Acesso>(acessoSql,[uid]),
    query<Giro>('select id,tipo,valor,criado_em from roleta_giros where usuario_id=$1 order by criado_em desc limit 1',[uid]),
    query<PremioRoleta>(`select tipo,valor from roleta_giros where usuario_id=$1
      and tipo<>'NADA' and cartela_resgatada_id is null order by criado_em,id`,[uid]),
  ]);
  return {ativa:config.ativa,elegivel:a.rows[0].elegivel,proximo_em:a.rows[0].proximo_em,
    ultimo:ultimo.rows[0]??null,beneficios:beneficios.rows,premios:config.premios.filter(p=>p.peso>0)};
}

export async function girarRoleta(uid:string) {
  return transaction(async db=>{
    await db.query('select id from usuarios where id=$1 for update',[uid]);
    const {rows:[a]}=await db.query<Acesso>(acessoSql,[uid]);
    if(!a.tem_perfil||!a.elegivel) throw new Falha('A roleta exige pelo menos uma cartela paga confirmada.',403);
    if(a.proximo_em&&a.proximo_em>a.agora) throw new Falha('Você já girou a roleta. Aguarde o próximo horário.',409);
    const {rows:[c]}=await db.query('select ativa,premios from roleta_config where id=1');
    const configuracao=configRoleta.parse(c);
    if(!configuracao.ativa) throw new Falha('A roleta está desativada.',409);
    let sorteado=randomInt(configuracao.premios.reduce((total,p)=>total+p.peso,0));
    const premio=configuracao.premios.find(p=>(sorteado-=p.peso)<0);
    if(!premio) throw new Error('Prêmio indisponível');
    const {rows:[giro]}=await db.query<Giro>(`insert into roleta_giros(usuario_id,tipo,valor) values($1,$2,$3)
      returning id,tipo,valor,criado_em`,[uid,premio.tipo,premio.valor]);
    await db.query(`insert into logs_auditoria(tipo_evento,payload_json) values('ROLETA_GIRADA',$1)`,
      [{giro:giro.id,tipo:giro.tipo,valor:giro.valor}]);
    return giro;
  });
}

export async function beneficioNaReserva(db:PoolClient,uid:string,preco:number){
  const {rows}=await db.query<PremioRoleta & {id:string}>(`select id,tipo,valor from roleta_giros
    where usuario_id=$1 and tipo<>'NADA' and cartela_resgatada_id is null order by criado_em,id`,[uid]);
  return rows.find(p=>precoComPremio(preco,p)<preco);
}
