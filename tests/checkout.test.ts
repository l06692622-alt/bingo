import test from 'node:test';
import assert from 'node:assert/strict';
import {checkoutAutomatico,criarCheckout,conferirPagamento,normalizarPagamentoProvedor} from '../lib/checkout';

test('normaliza o pagamento Pix com capture_method e paid_amount',()=>{
  assert.deepEqual(normalizarPagamentoProvedor({
    success:true,paid:true,amount:1000,paid_amount:1000,capture_method:'PIX',
  }),{valor:1000,pago:1000,metodo:'pix',metodoInformado:true});
});

test('aceita payment_method e usa amount apenas quando paid é verdadeiro',()=>{
  assert.deepEqual(normalizarPagamentoProvedor({
    success:true,paid:true,amount:1999,payment_method:'PIX',
  }),{valor:1999,pago:1999,metodo:'pix',metodoInformado:true});
  assert.deepEqual(normalizarPagamentoProvedor({
    success:true,paid:false,amount:1999,
  }),{valor:1999,pago:undefined,metodo:undefined,metodoInformado:false});
});

test('paid_amount prevalece sobre amount e o método é normalizado',()=>{
  assert.deepEqual(normalizarPagamentoProvedor({
    success:true,paid:true,amount:2000,paid_amount:1900,payment_type:' Credit_Card ',
  }),{valor:2000,pago:1900,metodo:'credit_card',metodoInformado:true});
});

test('rejeita resposta sem amount ou fora do schema',()=>{
  assert.equal(normalizarPagamentoProvedor({success:true,paid:true}),null);
  assert.equal(normalizarPagamentoProvedor({success:'sim',amount:1000}),null);
  assert.equal(normalizarPagamentoProvedor(null),null);
});

test('confere valor, valor pago e método Pix',()=>{
  const base={valor:1000,pago:1000,metodo:'pix',metodoInformado:true};
  assert.deepEqual(conferirPagamento(base,1000),{ok:true,valor:1000});
  assert.deepEqual(conferirPagamento({...base,pago:1510},1000),{ok:true,valor:1510});
  assert.deepEqual(conferirPagamento({...base,valor:900,pago:900},1000),{ok:false,motivo:'VALOR',valor:900});
  assert.deepEqual(conferirPagamento({...base,pago:900},1000),{ok:false,motivo:'VALOR_PAGO',valor:900});
  assert.deepEqual(conferirPagamento({...base,metodo:'credit_card'},1000),{ok:false,motivo:'METODO',valor:1000});
});

test('método ausente ou diferente de Pix exige conciliação',()=>{
  assert.deepEqual(conferirPagamento({valor:1000,pago:1000,metodo:undefined,metodoInformado:false},1000),
    {ok:false,valor:1000,motivo:'METODO'});
  assert.deepEqual(conferirPagamento({valor:1000,pago:undefined,metodo:undefined,metodoInformado:false},1000),
    {ok:false,valor:1000,motivo:'METODO'});
  assert.deepEqual(conferirPagamento({valor:1000,pago:1000,metodo:'boleto',metodoInformado:true},1000),
    {ok:false,motivo:'METODO',valor:1000});
});

test('aceita o exemplo oficial de Pix com paid_amount maior que amount',()=>{
  const pago=normalizarPagamentoProvedor({
    success:true,paid:true,amount:1500,paid_amount:1510,installments:1,capture_method:'pix',
  });
  assert.ok(pago);
  assert.deepEqual(conferirPagamento(pago,1500),{ok:true,valor:1510});
});

async function comCheckout(resposta:unknown,executar:(payload:()=>unknown)=>Promise<void>) {
  const fetchOriginal=globalThis.fetch;
  const appOriginal=process.env.APP_URL;
  const chaveOriginal=process.env.INFINITEPAY_API_KEY;
  const handleOriginal=process.env.INFINITEPAY_HANDLE;
  let payload:unknown;
  process.env.APP_URL='https://bingo.example';
  process.env.INFINITEPAY_API_KEY='teste';
  process.env.INFINITEPAY_HANDLE='teste';
  globalThis.fetch=(async (_entrada:RequestInfo|URL,init?:RequestInit)=>{
    payload=JSON.parse(String(init?.body??'{}'));
    return Response.json(resposta);
  }) as typeof fetch;
  try {
    await executar(()=>payload);
  } finally {
    globalThis.fetch=fetchOriginal;
    if(appOriginal===undefined) delete process.env.APP_URL; else process.env.APP_URL=appOriginal;
    if(chaveOriginal===undefined) delete process.env.INFINITEPAY_API_KEY; else process.env.INFINITEPAY_API_KEY=chaveOriginal;
    if(handleOriginal===undefined) delete process.env.INFINITEPAY_HANDLE; else process.env.INFINITEPAY_HANDLE=handleOriginal;
  }
}

test('cria checkout com link direto e envia prazo e itens',async()=>{
  await comCheckout({url:'https://checkout.infinitepay.io/pedido'},async payload=>{
    const link=await criarCheckout({id:'pedido',sala_id:'sala',valor_centavos:1500,
      expira_em:new Date(Date.now()+60_000).toISOString()});
    assert.equal(link,'https://checkout.infinitepay.io/pedido');
    const dados=payload() as {order_nsu:string;items:{price:number}[];options:{valid_until:string;payment_methods_enabled:string[]}};
    assert.equal(dados.order_nsu,'pedido');
    assert.equal(dados.items[0].price,1500);
    assert.deepEqual(dados.options.payment_methods_enabled,['pix']);
    assert.ok(Date.parse(dados.options.valid_until)>Date.now());
  });
});

test('normaliza link oficial sem esquema e recusa HTTP ou host externo',async()=>{
  await comCheckout({url:'checkout.infinitepay.com.br/pedido'},async()=>{
    assert.equal(await criarCheckout({id:'pedido',sala_id:'sala',valor_centavos:100,
      expira_em:new Date(Date.now()+60_000).toISOString()}),'https://checkout.infinitepay.com.br/pedido');
  });
  await comCheckout({url:'http://checkout.infinitepay.com.br/pedido'},async()=>{
    await assert.rejects(
      ()=>criarCheckout({id:'pedido',sala_id:'sala',valor_centavos:100,
        expira_em:new Date(Date.now()+60_000).toISOString()}),
      (erro:unknown)=>erro instanceof Error&&/endereço inválido/.test(erro.message)
    );
  });
});

test('checkout automático aceita a API key sem handle quando a origem usa HTTPS',()=>{
  const appOriginal=process.env.APP_URL;
  const chaveOriginal=process.env.INFINITEPAY_API_KEY;
  const handleOriginal=process.env.INFINITEPAY_HANDLE;
  try {
    process.env.APP_URL='https://bingo.example';
    process.env.INFINITEPAY_API_KEY='teste';
    delete process.env.INFINITEPAY_HANDLE;
    assert.equal(checkoutAutomatico(),true);
    process.env.INFINITEPAY_HANDLE='$teste';
    assert.equal(checkoutAutomatico(),true);
    process.env.APP_URL='http://bingo.example';
    assert.equal(checkoutAutomatico(),false);
  } finally {
    if(appOriginal===undefined) delete process.env.APP_URL; else process.env.APP_URL=appOriginal;
    if(chaveOriginal===undefined) delete process.env.INFINITEPAY_API_KEY; else process.env.INFINITEPAY_API_KEY=chaveOriginal;
    if(handleOriginal===undefined) delete process.env.INFINITEPAY_HANDLE; else process.env.INFINITEPAY_HANDLE=handleOriginal;
  }
});

test('aceita link aninhado em data.url e rejeita host externo',async()=>{
  await comCheckout({data:{url:'https://infinitepay.com.br/checkout/1'}},async()=>{
    assert.equal(await criarCheckout({id:'pedido',sala_id:'sala',valor_centavos:100,
      expira_em:new Date(Date.now()+60_000).toISOString()}),'https://infinitepay.com.br/checkout/1');
  });
  await comCheckout({url:'https://evil.example/phishing'},async()=>{
    await assert.rejects(
      ()=>criarCheckout({id:'pedido',sala_id:'sala',valor_centavos:100,
        expira_em:new Date(Date.now()+60_000).toISOString()}),
      (erro:unknown)=>erro instanceof Error&&/endereço inválido/.test(erro.message)
    );
  });
});
