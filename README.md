# Bingo da Sorte

Next.js App Router com interface e API no mesmo repositório. PostgreSQL no Neon é a fonte de verdade. O jogador pode entrar com uma conta verificada do Neon Auth ou, como alternativa, abrir uma sessão por nome e e-mail no navegador. O Neon Realtime informa alterações nas salas.

## Executar

1. Use Node.js 22 ou mais recente. Instale com `npm install`.
2. Copie `env.example` para `.env.local`. Configure a URI direta e a URI pooled da mesma branch, a URL do Neon Auth e os segredos. Use a mesma role PostgreSQL para a migration e para a aplicação.
3. Ative Neon Auth na branch e aplique as migrations com `npm run db:migrate`. O comando usa a conexão direta e registra as migrations concluídas. A migration `009_correcoes_operacionais.sql` é obrigatória para o sorteio verificável, a chave de pedido reutilizável e os agendamentos idempotentes.
   Execute `npm run db:seed` para cadastrar as cinco salas oficiais. Repetir o comando preserva o status e as alterações feitas no painel.
4. Adicione a origem do aplicativo aos domínios confiáveis do Neon Auth. A entrada verificada tem prioridade; a sessão de navegador continua disponível como alternativa e pode ser vinculada explicitamente à conta verificada em `/minha-conta`. O e-mail declarado, por si só, não recupera cartelas ou créditos em outro navegador.
5. Execute `npm run dev` e abra `http://localhost:3000/admin`. Entre com `ADMIN_SECRET` e configure a primeira sala. Capacidade, preço, prêmios, teto, modo, contagem para o início e validade da reserva são definidos no formulário.
6. Execute `npm run worker` em um processo separado para testar fora da Vercel. Use `WORKER_URL=http://localhost:3000` para apontar ao Next local. As rotas `GET`/`POST /api/cron/sorteio` e `/api/cron/expirar-reservas`, protegidas por `Authorization: Bearer <CRON_SECRET>`, avançam as rodadas, expiram reservas e executam a retenção.
7. Monitore `GET /api/health`. A rota retorna 503 quando o banco está indisponível ou quando falta a migration que cria `sorteios_sala`/`agendamentos_workflow`.

## Checkout e operação

- A roleta diária exige uma cartela paga confirmada e aguarda 24 horas entre giros. As chances são proporcionais aos pesos configurados no painel. Um benefício é usado por reserva paga em ordem de obtenção, sem acumular com crédito avulso. A liberação de uma reserva vencida disponibiliza o benefício novamente.
- O teto dos prêmios é limitado à arrecadação máxima da sala. A margem projetada usa vagas e preço de tabela. O resumo de caixa é calculado com os valores efetivamente confirmados e reembolsados.
- Para pedidos pagos, configure `INFINITEPAY_API_KEY` e `APP_URL` pública HTTPS. A chave identifica a conta e habilita as opções do link. Se a conta exigir InfiniteTag na consulta, configure `INFINITEPAY_HANDLE` sem o `$`.
- Cada novo pedido pago expira conforme `reserva_segundos` da sala (padrão de 120 segundos). O checkout do Bingo mostra o prazo e o status. O QR Code e o código copia e cola ficam na página hospedada pela InfinitePay. O servidor cria o link somente com Pix, exige Pix e valida o valor junto ao provedor antes de confirmar. Pagamentos por cartão não são oferecidos no link; pagamentos tardios entram em conciliação.
- O payload do `payment_check` é normalizado entre versões do provedor (`capture_method`, `payment_method`, `method`, `payment_type`, `paid_amount` e `amount`). O `paid_amount` pode ser maior que o `amount` em parcelamento com taxa repassada, então só pagamentos a menor ou com valor original divergente são recusados. A InfinitePay não oferece sandbox: a validação real exige uma compra de R$ 1,00 e posterior estorno pela conta do provedor.
- Reservas vencidas liberam a cota e deixam um registro de auditoria. Se um pedido misto (parte paga, parte cortesia) expirar, as cartelas de cortesia são removidas e os créditos/giros usados são devolvidos. Pagamentos tardios e entradas pagas de rodadas encerradas manualmente entram na fila de conciliação. O operador faz o estorno na conta do provedor e registra o comprovante no painel.
- No encerramento manual, reservas pendentes são canceladas, créditos usados são devolvidos, o segredo do sorteio é revelado e as pedras e prêmios registrados são preservados. Depois da primeira reserva ativa ou confirmada, o título e o grupo continuam editáveis.
- Cotas simultaneamente vencedoras são ordenadas pelo número da cota. Uma cartela recebe no máximo uma posição. Cada posição usa o modo configurado da sala. Em linha, valem linhas, colunas e diagonais.
- Para saída Pix, o operador realiza o pagamento e registra a referência do comprovante. O saldo deduz os prêmios registrados e os reembolsos confirmados das entradas da rodada, antes de taxas e despesas.
- O mural publica grade, hash, carimbo, ordem das pedras, status de Pix e depoimentos aprovados. Chaves Pix, telefones, referências de comprovantes e dados de checkout ficam restritos aos fluxos autorizados.

## Sorteio verificável

As salas novas publicam um compromisso SHA-256 antes do sorteio e revelam o segredo apenas no encerramento. A sequência é determinística por HMAC-SHA256 e pode ser reproduzida por qualquer pessoa. Salas que já tinham pedras sorteadas ou estavam encerradas antes da migration 009 são marcadas como legado e usam o sorteio anterior.

```sh
npm run verificar:sorteio -- \
  --sala <uuid> --segredo <64 hex> --compromisso <64 hex> --pedras "1,2,3"
```

O comando é independente da aplicação. O algoritmo, um exemplo em Python e os limites do mecanismo estão em [`docs/SORTEIO_VERIFICAVEL.md`](docs/SORTEIO_VERIFICAVEL.md). A sala também exibe o compromisso e o segredo revelado.

## Privacidade e retenção

- As páginas públicas `/privacidade` e `/termos` resumem o tratamento e as regras de uso. Configure `CONTROLADOR_NOME` e `CONTATO_PRIVACIDADE` antes de publicar.
- A rotina diária remove reservas expiradas, pagamentos tardios já conciliados e agendamentos concluídos. Ajuste os prazos com `RETENCAO_RESERVAS_DIAS` (180), `RETENCAO_PAGAMENTOS_DIAS` (1825) e `RETENCAO_AGENDAMENTOS_DIAS` (30).
- Sessões de jogador duram 30 dias; sessões administrativas, 30 minutos. Registros de limitação expirados são removidos com frequência.
- `logs_auditoria` é imutável por trigger e não é apagado pela rotina. O procedimento de arquivamento, os direitos dos titulares e o checklist de LGPD estão em [`docs/LGPD.md`](docs/LGPD.md).

## Verificação

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

Os testes unitários cobrem checkout, sorteio determinístico, tempos e regras de preço. Os testes de integração são executados apenas quando `TEST_DATABASE_URL` aponta para um PostgreSQL descartável:

```sh
# TEST_DATABASE_URL deve estar definido no ambiente ou em .env.local
node scripts/preparar-teste.mjs
npm run db:migrate:test
npm test
```

Eles verificam a expiração de pedido misto com devolução de crédito, a reutilização da chave depois de `EXPIRADO` e o vínculo entre conta de navegador e conta verificada. O workflow `.github/workflows/security.yml` sobe um PostgreSQL 17 e executa essas verificações.

Teste integrado em uma branch Neon de homologação: crie uma sala grátis, confirme exatamente a capacidade, observe a contagem e as pedras, compare as cartelas no mural e envie/aprove o mesmo depoimento duas vezes para verificar a concessão única. Para homologar o checkout, use a conta InfinitePay e o endereço HTTPS configurado e verifique webhook, retorno e conciliação de atraso.

## Vercel

- Configure `DATABASE_URL_POOLED`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, `ADMIN_SECRET`, `CRON_SECRET` e `APP_URL` (por exemplo, a origem HTTPS pública). Aplique a migration fora da Vercel pelo `DATABASE_URL` direto. Se a Vercel só tiver `DATABASE_URL`, a aplicação aceita esse valor como fallback.
- Configure `INFINITEPAY_API_KEY` para as salas pagas e `NEON_REALTIME_URL` e `NEON_REALTIME_SECRET` para notificações em tempo real. Sem o canal Realtime, o navegador consulta a API periodicamente.
- O `vercel.json` agenda `/api/cron/sorteio` diariamente para manutenção. Os fluxos duráveis cuidam dos sorteios e prazos da operação. A rota também aceita `POST` para o worker externo.
- Os fluxos duráveis agendam a expiração e as pedras sem um navegador aberto. Ao lotar a sala, a contagem configurada é publicada pelo Neon Realtime. O worker HTTP continua disponível para execução fora da Vercel.
- Mantenha o acesso às variáveis de sistema habilitado. O endpoint `/api/health` pode ser usado por monitoramento externo.

## Segurança

- Use segredos aleatórios e independentes de pelo menos 32 caracteres para `ADMIN_SECRET`, `CRON_SECRET` e `NEON_AUTH_COOKIE_SECRET`. O login em `/admin` cria uma sessão revogável de 30 minutos em cookie HttpOnly. O worker usa exclusivamente `CRON_SECRET`.
- Aplique também `003_appsec.sql` antes do deploy. A migration cria as tabelas protegidas de sessões e limites compartilhados. A rotina de expiração remove os registros vencidos.
- A InfinitePay entrega webhooks sem assinatura. O backend confirma pedido, transação e valor com `payment_check` antes de creditar. Registros de pagamento e reembolso têm travas de idempotência no PostgreSQL.
- O rate limit usa o IP encaminhado pela Vercel. Em outro proxy, configure `TRUST_PROXY=1` somente se ele sobrescrever `X-Real-IP`/`X-Forwarded-For`; sem essa confiança explícita, o balde local é compartilhado e não aceita cabeçalhos forjados.
- Use `npm run security:check` para padrões de segredos no código e histórico, avisos de dependências, TypeScript e lint. Depois de `npm run build`, use `npm run security:bundle` para conferir se valores privados disponíveis no ambiente aparecem no bundle do navegador. O workflow de segurança executa essas verificações no GitHub.
- Se encontrar um segredo no Git, revogue ou rotacione a credencial primeiro. Se a remoção do conteúdo histórico for necessária, coordene com os colaboradores e use `git filter-repo --sensitive-data-removal` em um clone novo. Use `--invert-paths --path <arquivo>` para remover um arquivo inteiro ou `--replace-text <arquivo-local-de-substituições>` para substituir trechos. Verifique as refs, coordene a publicação do histórico reescrito e trate forks, clones e referências de PRs separadamente. [Guia do GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)
