# Bingo da Sorte

Next.js App Router com interface e API no mesmo repositório. O PostgreSQL é a fonte de verdade. O Supabase fornece acesso por e-mail e notificações Realtime de revisão das salas.

## Executar

1. Use Node.js 22 ou mais recente. Instale com `npm install`.
2. Copie `.env.example` para `.env.local`. Preencha URL pública e chave pública do Supabase, URI PostgreSQL e segredos independentes. Use a conexão direta ou pooler de sessão com TLS e mantenha a URI restrita ao servidor.
3. Aplique `supabase/migrations/001_init_bingo_da_sorte.sql` uma vez em um projeto Supabase novo com a publicação `supabase_realtime`. Use o SQL Editor ou uma conexão PostgreSQL administrativa.
4. Configure no Supabase Auth o endereço do aplicativo e as URLs de retorno `/sala/*`. Mantenha o template de acesso com link de confirmação. Para produção, configure SMTP e limites de envio.
5. Execute `npm run dev` e abra `http://localhost:3000/admin`. Entre com `ADMIN_SECRET` e configure a primeira sala. Capacidade, preço, prêmios, teto total, modo e tempos são definidos no próprio formulário.
6. Execute `npm run worker` em um processo separado. Para desenvolvimento gratuito, use `APP_URL=http://localhost:3000`. Em produção configure um supervisor para reiniciar o worker. Um cron externo com a mesma frequência pode chamar as duas rotas POST com `Authorization: Bearer <CRON_SECRET>`. O intervalo do worker limita a resolução de tempo do sorteio.

## Checkout e operação

- Configure `APP_URL` pública HTTPS e `INFINITEPAY_API_KEY` para salas pagas. Cada reserva tem seu próprio pedido, valor e validade. Webhook, retorno autenticado e baixa administrativa verificam o pagamento no provedor. A baixa administrativa usa o código da fatura e a referência da transação.
- Reservas vencidas liberam a cota e deixam um registro de auditoria. Se uma confirmação chegar após a liberação, o painel lista o pagamento para conciliação. A operação de conciliação ou estorno é feita na conta do provedor.
- Cotas simultaneamente vencedoras são ordenadas pelo número da cota. Uma cartela recebe no máximo uma posição. Cada posição usa o modo configurado da sala. Em linha, valem linhas, colunas e diagonais.
- Para saída Pix, o operador realiza o pagamento e registra a referência do comprovante. O saldo exibido deduz os prêmios registrados do valor arrecadado, antes de taxas, despesas e estornos.
- O mural publica grade, hash, carimbo, ordem das pedras, status de Pix e depoimentos aprovados. Chaves Pix, telefones, referências de comprovantes e dados de checkout ficam restritos aos fluxos autorizados.

## Verificação

```sh
npm test
npm run typecheck
npm run build
```

Teste integrado com um Supabase de homologação: crie uma sala grátis, confirme exatamente a capacidade, observe a contagem e as pedras, compare as cartelas no mural e envie/aprove o mesmo depoimento duas vezes para verificar a concessão única. Para homologar o checkout, use a conta InfinitePay e o endereço HTTPS configurado e verifique webhook, retorno e conciliação de atraso.
