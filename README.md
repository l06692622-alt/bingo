# Bingo da Sorte

Next.js App Router com interface e API no mesmo repositório. PostgreSQL no Neon é a fonte de verdade. O jogador pode entrar com nome e e-mail numa sessão do navegador, sem envio de código. O Neon Auth continua disponível para sessões verificadas existentes, e o Neon Realtime informa alterações nas salas.

## Executar

1. Use Node.js 22 ou mais recente. Instale com `npm install`.
2. Copie `env.example` para `.env.local`. Configure a URI direta e a URI pooled da mesma branch, a URL do Neon Auth e os segredos. Use a mesma role PostgreSQL para a migration e para a aplicação.
3. Ative Neon Auth na branch e aplique as migrations com `npm run db:migrate`. O comando usa a conexão direta e registra as migrations concluídas.
   Execute `npm run db:seed` para cadastrar as cinco salas oficiais. Repetir o comando preserva o status e as alterações feitas no painel.
4. Adicione a origem do aplicativo aos domínios confiáveis do Neon Auth se usar autenticação verificada. Para a entrada imediata, o servidor cria um perfil separado e emite um cookie por 30 dias. O e-mail declarado, por si só, não recupera cartelas ou créditos em outro navegador.
5. Execute `npm run dev` e abra `http://localhost:3000/admin`. Entre com `ADMIN_SECRET` e configure a primeira sala. Capacidade, preço, prêmios, teto total, modo e tempos são definidos no próprio formulário.
6. Execute `npm run worker` em um processo separado. Para apontá-lo ao Next local, use `WORKER_URL=http://localhost:3000`. Em produção, hospede o worker em um processo supervisionado ou configure um agendador HTTP para chamar `POST /api/cron/sorteio` com `Authorization: Bearer <CRON_SECRET>`. A rota sorteia as pedras que estão no horário e expira reservas em uma chamada. Cada rodada tem trava e próximo horário gravados no banco.

## Checkout e operação

- A roleta diária exige uma cartela paga confirmada e aguarda 24 horas entre giros. As chances são proporcionais aos pesos configurados no painel. Um benefício é usado por reserva paga em ordem de obtenção, sem acumular com crédito avulso. A liberação de uma reserva vencida disponibiliza o benefício novamente.
- O teto dos prêmios é limitado à arrecadação máxima da sala. A margem projetada usa vagas e preço de tabela. O resumo de caixa é calculado com os valores efetivamente confirmados e reembolsados.

- Deixe `INFINITEPAY_API_KEY` em branco para operar manualmente. A reserva paga mostra ao jogador o código, o valor e a validade. Depois de identificar o recebimento no extrato, o operador confirma a reserva no painel com o valor recebido e o identificador único da transação. Uma reserva expirada ou uma transação reaproveitada não libera cartela.
- Para ativar o checkout automático futuramente, configure `INFINITEPAY_API_KEY` e `APP_URL` pública HTTPS. Webhook, retorno autenticado e baixa administrativa verificam o pagamento no provedor. A baixa pelo provedor usa o código da fatura e a referência da transação.
- Reservas vencidas liberam a cota e deixam um registro de auditoria. Pagamentos tardios e entradas pagas de rodadas encerradas manualmente entram na fila de conciliação. O operador faz o estorno na conta do provedor e registra o comprovante no painel.
- No encerramento manual, reservas pendentes são canceladas, créditos usados são devolvidos e as pedras e prêmios registrados são preservados. Depois da primeira reserva ativa ou confirmada, o título e o grupo continuam editáveis.
- Cotas simultaneamente vencedoras são ordenadas pelo número da cota. Uma cartela recebe no máximo uma posição. Cada posição usa o modo configurado da sala. Em linha, valem linhas, colunas e diagonais.
- Para saída Pix, o operador realiza o pagamento e registra a referência do comprovante. O saldo deduz os prêmios registrados e os reembolsos confirmados das entradas da rodada, antes de taxas e despesas.
- O mural publica grade, hash, carimbo, ordem das pedras, status de Pix e depoimentos aprovados. Chaves Pix, telefones, referências de comprovantes e dados de checkout ficam restritos aos fluxos autorizados.

## Verificação

```sh
npm test
npm run typecheck
npm run build
```

Teste integrado em uma branch Neon de homologação: crie uma sala grátis, confirme exatamente a capacidade, observe a contagem e as pedras, compare as cartelas no mural e envie/aprove o mesmo depoimento duas vezes para verificar a concessão única. Para homologar o checkout, use a conta InfinitePay e o endereço HTTPS configurado e verifique webhook, retorno e conciliação de atraso.

## Vercel

- Configure `DATABASE_URL_POOLED`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `ADMIN_SECRET`, `CRON_SECRET` e `APP_URL` (por exemplo, a origem HTTPS pública). Aplique a migration fora da Vercel pelo `DATABASE_URL` direto. Se a Vercel só tiver `DATABASE_URL`, a aplicação aceita esse valor como fallback.
- Configure `INFINITEPAY_API_KEY` para as salas pagas e `NEON_REALTIME_URL` e `NEON_REALTIME_SECRET` para notificações em tempo real. Sem o canal Realtime, o navegador consulta a API periodicamente.
- Deixe Fluid Compute habilitado. Execute `npm run worker` em um processo externo à Vercel com o mesmo `CRON_SECRET` e `APP_URL` do site. Um cron de minutos não sustenta os intervalos de segundos da arena.

## Segurança

- Use segredos aleatórios e independentes de pelo menos 32 caracteres para `ADMIN_SECRET`, `CRON_SECRET` e `NEON_AUTH_COOKIE_SECRET`. O login em `/admin` cria uma sessão revogável de 30 minutos em cookie HttpOnly. O worker usa exclusivamente `CRON_SECRET`.
- Aplique também `003_appsec.sql` antes do deploy. A migration cria as tabelas protegidas de sessões e limites compartilhados. A rotina de expiração remove os registros vencidos.
- A InfinitePay entrega webhooks sem assinatura. O backend confirma pedido, transação e valor com `payment_check` antes de creditar. Registros de pagamento e reembolso têm travas de idempotência no PostgreSQL.
- Use `npm run security:check` para padrões de segredos no código e histórico, avisos de dependências, TypeScript e lint. Depois de `npm run build`, use `npm run security:bundle` para conferir se valores privados disponíveis no ambiente aparecem no bundle do navegador. O workflow de segurança executa essas verificações no GitHub.
- Se encontrar um segredo no Git, revogue ou rotacione a credencial primeiro. Se a remoção do conteúdo histórico for necessária, coordene com os colaboradores e use `git filter-repo --sensitive-data-removal` em um clone novo. Use `--invert-paths --path <arquivo>` para remover um arquivo inteiro ou `--replace-text <arquivo-local-de-substituições>` para substituir trechos. Verifique as refs, coordene a publicação do histórico reescrito e trate forks, clones e referências de PRs separadamente. [Guia do GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
