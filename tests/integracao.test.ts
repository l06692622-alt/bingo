import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

const url=process.env.TEST_DATABASE_URL?.trim();
if(url) {
  process.env.DATABASE_URL_POOLED=url;
  process.env.DATABASE_URL=url;
  process.env.APP_URL='https://example.test';
  process.env.INFINITEPAY_API_KEY='integracao-teste';
  process.env.INFINITEPAY_HANDLE='integracao-teste';
  delete process.env.VERCEL;
}
const skip=!url;

type Linha=Record<string,unknown>;
type Consulta=<T extends Linha = Linha>(sql:string,params?:unknown[])=>Promise<{rows:T[]}>;

async function limpar(q:Consulta,salas:string[],usuarios:string[]) {
  const tentar=async(sql:string,params:unknown[])=>{try { await q(sql,params); } catch { /* banco de teste descartável */ }};
  for(const sala of salas) {
    await tentar('delete from ganhadores where sala_id=$1',[sala]);
    await tentar('delete from cartelas where sala_id=$1',[sala]);
    await tentar('delete from pedidos_cartelas where sala_id=$1',[sala]);
    await tentar('delete from pagamentos_tardios where sala_id=$1',[sala]);
    await tentar('delete from reservas_expiradas where sala_id=$1',[sala]);
    await tentar('delete from atualizacoes where sala_id=$1',[sala]);
    await tentar('delete from sorteios_sala where sala_id=$1',[sala]);
    await tentar('delete from cartelas_modelo where sala_id=$1',[sala]);
    await tentar('delete from salas where id=$1',[sala]);
  }
  for(const usuario of usuarios) {
    await tentar('delete from roleta_giros where usuario_id=$1',[usuario]);
    await tentar('delete from movimentacoes_credito where usuario_id=$1',[usuario]);
    await tentar('delete from jogador_sessoes where usuario_id=$1',[usuario]);
    await tentar('delete from reservas_expiradas where usuario_id=$1',[usuario]);
    await tentar('delete from usuarios where id=$1',[usuario]);
  }
}

async function criarSala(q:Consulta,capacidade=2,valor=100) {
  const {rows:[sala]}=await q(`insert into salas(titulo,codigo_grupo,capacidade,valor_cartela_centavos,
    modo_vitoria,intervalo_pedra_ms,contagem_segundos,reserva_segundos,teto_premio_centavos,premios_json)
    values($1,'TESTE',$2,$3,'CARTELA_CHEIA',1000,0,120,0,'[{"valor":0,"bonus":0}]'::jsonb)
    returning id`,[`Sala de integração ${randomUUID()}`,capacidade,valor]);
  return sala.id as string;
}

after(async()=>{
  if(!url) return;
  const {fecharBanco}=await import('../lib/db');
  await fecharBanco();
});

test('pedido misto expira, devolve crédito e libera a mesma chave para novo pedido',{skip},async()=>{
  if(!url) return;
  const {query}=await import('../lib/db');
  const {cotarLote,reservarLote}=await import('../lib/lotes');
  const {expirarReservas}=await import('../lib/operacoes');
  const q:Consulta=(sql,params=[])=>query(sql,params);
  const usuario=randomUUID();
  const sala=await criarSala(q);
  const chave=randomUUID();
  try {
    await q(`insert into usuarios(id,nome,email_declarado,creditos_cartela)
      values($1,'Jogador de integração',$2,1)`,[usuario,`${usuario}@example.test`]);

    const cotacao=await cotarLote(usuario,{sala,cotas:[1,2],credito:true});
    assert.equal(cotacao.total,100);
    assert.equal(cotacao.creditos,1);
    assert.equal(cotacao.itens.some(item=>item.credito),true);

    const pedido=await reservarLote(usuario,{sala,cotas:[1,2],credito:true,total:cotacao.total,aceite:true,chave});
    assert.equal(pedido.status,'PENDENTE');

    await q(`update cartelas set expira_em=clock_timestamp()-interval '1 second' where pedido_id=$1`,[pedido.id]);
    await q(`update pedidos_cartelas set expira_em=clock_timestamp()-interval '1 second' where id=$1`,[pedido.id]);
    assert.ok(await expirarReservas()>=2);

    const {rows:[ordem]}=await q<{status:string}>('select status from pedidos_cartelas where id=$1',[pedido.id]);
    assert.equal(ordem.status,'EXPIRADO');
    const {rows:[cartelas]}=await q<{total:number}>('select count(*)::int as total from cartelas where pedido_id=$1',[pedido.id]);
    assert.equal(cartelas.total,0);
    const {rows:[conta]}=await q<{creditos_cartela:number}>('select creditos_cartela from usuarios where id=$1',[usuario]);
    assert.equal(conta.creditos_cartela,1);
    const {rows:[reserva]}=await q<{total:number}>('select count(*)::int as total from reservas_expiradas where sala_id=$1',[sala]);
    assert.equal(reserva.total,1);
    const {rows:[estorno]}=await q<{total:number}>(`select count(*)::int as total from movimentacoes_credito
      where usuario_id=$1 and origem='AJUSTE_ADMIN' and referencia_id like 'expiracao:%'`,[usuario]);
    assert.equal(estorno.total,1);

    const novaCotacao=await cotarLote(usuario,{sala,cotas:[1],credito:false});
    const novo=await reservarLote(usuario,{sala,cotas:[1],credito:false,total:novaCotacao.total,aceite:true,chave});
    assert.notEqual(novo.id,pedido.id);
    assert.equal(novo.status,'PENDENTE');
    const {rows:[chaves]}=await q<{expiradas:number;pendentes:number}>(`select
      count(*) filter (where status='EXPIRADO')::int as expiradas,
      count(*) filter (where status='PENDENTE')::int as pendentes
      from pedidos_cartelas where usuario_id=$1 and chave=$2`,[usuario,chave]);
    assert.deepEqual(chaves,{expiradas:1,pendentes:1});
  } finally {
    await limpar(q,[sala],[usuario]);
  }
});

test('vínculo move pedidos, cartelas, prêmios e créditos e revoga sessões antigas',{skip},async t=>{
  if(!url) return;
  const {query}=await import('../lib/db');
  const {vincularContas}=await import('../lib/conta');
  const q:Consulta=(sql,params=[])=>query(sql,params);
  const navegador=randomUUID();
  const verificado=randomUUID();
  const sala=await criarSala(q);
  try {
    try {
      await q('insert into neon_auth."user"(id) values($1) on conflict(id) do nothing',[verificado]);
    } catch {
      t.skip('neon_auth."user" indisponível; teste de vínculo requer o stub do CI.');
      return;
    }
    await q(`insert into usuarios(id,nome,email_declarado,creditos_cartela)
      values($1,'Conta do navegador',$2,2)`,[navegador,`${navegador}@example.test`]);
    await q(`insert into usuarios(id,identidade_neon,nome,creditos_cartela)
      values($1,$1,'Conta verificada',1)`,[verificado]);

    const pedido=randomUUID();
    await q(`insert into pedidos_cartelas(id,sala_id,usuario_id,chave,quantidade,quantidade_paga,
      valor_centavos,status) values($1,$2,$3,$4,1,0,0,'CORTESIA')`,[pedido,sala,navegador,randomUUID()]);
    const cartela=randomUUID();
    await q(`insert into cartelas(id,sala_id,usuario_id,numero_cota,numeros_cartela,codigo_carimbo,
      assinatura_hash,status_pagamento,valor_centavos,pago_em,pedido_id)
      values($1,$2,$3,1,'[[1,2,3,4,5],[6,7,8,9,10],[11,12,13,14,15],[16,17,18,19,20],[21,22,23,24,25]]'::jsonb,
      $5,$6,'CORTESIA',0,clock_timestamp(),$4)`,[cartela,sala,navegador,pedido,randomUUID(),'a'.repeat(64)]);
    await q(`insert into ganhadores(sala_id,cartela_id,usuario_id,posicao,valor_premio_centavos,
      cartela_bonus_ganha,pedra_vitoria,qtd_pedras_no_momento,status_pix_saida)
      values($1,$2,$3,1,0,0,1,1,'NAO_APLICAVEL')`,[sala,cartela,navegador]);
    await q(`insert into movimentacoes_credito(usuario_id,delta_creditos,origem,referencia_id)
      values($1,2,'AJUSTE_ADMIN',$2)`,[navegador,`teste:${navegador}`]);
    await q(`insert into jogador_sessoes(assinatura,usuario_id,expira_em)
      values($1,$2,clock_timestamp()+interval '1 day')`,[ 'b'.repeat(64),navegador]);

    const resultado=await vincularContas(navegador,verificado,'Conta verificada');
    assert.deepEqual(resultado,{vinculada:true,pedidos:1,cartelas:1,premios:1});

    const {rows:[origem]}=await q<{total:number}>('select count(*)::int as total from usuarios where id=$1',[navegador]);
    assert.equal(origem.total,0);
    const {rows:[destino]}=await q<{creditos_cartela:number;email_declarado:string|null}>(
      'select creditos_cartela,email_declarado from usuarios where id=$1',[verificado]);
    assert.equal(destino.creditos_cartela,3);
    assert.equal(destino.email_declarado,`${navegador}@example.test`);

    const {rows:[vinculos]}=await q<{pedidos:number;cartelas:number;premios:number;movimentos:number;sesoes:number}>(`
      select
        (select count(*)::int from pedidos_cartelas where usuario_id=$1) as pedidos,
        (select count(*)::int from cartelas where usuario_id=$1) as cartelas,
        (select count(*)::int from ganhadores where usuario_id=$1) as premios,
        (select count(*)::int from movimentacoes_credito where usuario_id=$1) as movimentos,
        (select count(*)::int from jogador_sessoes where usuario_id=$1) as sesoes`,[verificado]);
    assert.deepEqual(vinculos,{pedidos:1,cartelas:1,premios:1,movimentos:1,sesoes:0});
    const {rows:[sessao]}=await q<{total:number}>('select count(*)::int as total from jogador_sessoes where assinatura=$1',['b'.repeat(64)]);
    assert.equal(sessao.total,0);
  } finally {
    await limpar(q,[sala],[navegador,verificado]);
  }
});
