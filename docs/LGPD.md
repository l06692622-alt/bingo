# LGPD e retenção de dados

Este documento descreve a operação de privacidade do Bingo da Sorte. Ele é um
roteiro técnico e operacional, não substitui a revisão jurídica do controlador.

## Papéis

- **Controlador:** o operador do Bingo da Sorte. Configure a identificação em
  `CONTROLADOR_NOME` e o canal de atendimento em `CONTATO_PRIVACIDADE`; esses
  valores aparecem nas páginas `/privacidade` e `/termos`.
- **Operadores:** Neon (PostgreSQL, Neon Auth e Realtime), Vercel (hospedagem e
  workflows) e InfinitePay (checkout e confirmação de pagamento).
- **Encarregado (DPO):** deve ser indicado publicamente pelo controlador. O
  canal de privacidade pode ser o mesmo do atendimento, desde que haja registro
  das solicitações.

Antes da publicação, o controlador deve revisar os contratos de tratamento, a
região dos serviços, a transferência internacional e os suboperadores de cada
fornecedor.

## Inventário de dados

| Tabela / local | Dados | Finalidade | Base principal |
| --- | --- | --- | --- |
| `usuarios` | nome, e-mail declarado, WhatsApp, chave Pix, créditos | conta, contato, premiação | execução de contrato |
| `jogador_sessoes` | hash do token, usuário, expiração | sessão do navegador | execução de contrato e segurança |
| `pedidos_cartelas`, `cartelas` | cotas, cartelas, valores, status, referências de pagamento | reserva e participação | execução de contrato |
| `pagamentos_tardios`, `transacoes_pagamento` | valor, referência da transação, conciliação | financeiro e prevenção a fraude | obrigação legal e legítimo interesse |
| `ganhadores`, `movimentacoes_credito` | prêmios, Pix de saída, depoimentos, créditos | premiação e auditoria | execução de contrato e obrigação legal |
| `roleta_giros` | prêmio sorteado e cartela resgatada | benefício da roleta | execução de contrato |
| `logs_auditoria` | eventos operacionais e identificadores | segurança, auditoria e defesa | obrigação legal e legítimo interesse |
| `limites_requisicao` | hash de IP/identidade e contador | limitação de abuso | legítimo interesse |
| logs de aplicação | request id, rota, status, erro resumido | operação e segurança | legítimo interesse |

Não registre em logs: corpo de requisição, cookies, chaves Pix completas,
telefones, segredo do sorteio antes da revelação, chave da InfinitePay ou
credenciais. O helper `lib/log.ts` remove campos sensíveis conhecidos, mas a
principal proteção é não enviá-los.

## Retenção

A rotina `limparDadosOperacionais()` roda no cron diário e usa estes padrões,
configuráveis por ambiente:

| Dado | Padrão | Variável |
| --- | --- | --- |
| reservas expiradas | 180 dias | `RETENCAO_RESERVAS_DIAS` |
| pagamentos tardios conciliados | 1.825 dias (5 anos) | `RETENCAO_PAGAMENTOS_DIAS` |
| agendamentos de workflow concluídos | 30 dias | `RETENCAO_AGENDAMENTOS_DIAS` |

Além disso, `limparRegistrosExpirados()` remove sessões de jogador e
administrativas vencidas e registros de limitação expirados. Sessões de jogador
duram 30 dias; sessões administrativas, 30 minutos. Pagamentos tardios ainda
não conciliados não são apagados pela rotina; eles devem ser resolvidos pelo
operador e então entram no prazo de retenção.

Os prazos de 5 anos para registros financeiros e a conservação de auditoria
devem ser confirmados pelo jurídico. A retenção não pode ser usada para apagar
dados necessários a uma solicitação em andamento, a uma obrigação fiscal ou ao
exercício regular de direitos.

### Auditoria imutável

`logs_auditoria` tem um trigger que rejeita `UPDATE`, `DELETE` e `TRUNCATE`.
Isso protege a trilha de auditoria, mas impede a purga automática. O operador
deve definir uma política de arquivamento e expiração fora da aplicação,
preferencialmente com partições por período e exportação para armazenamento
seguro. Não desative o trigger sem procedimento aprovado, registro da
justificativa e autorização do controlador.

## Direitos dos titulares

Procedimento mínimo:

1. Receber a solicitação pelo canal de privacidade e registrar protocolo, data
   e identidade do solicitante.
2. Confirmar a identidade. Para conta de navegador, peça a sessão ativa; para
   conta verificada, valide pelo Neon Auth. Não envie dados para um e-mail não
   verificado.
3. Localizar o titular:

   ```sql
   select id,nome,email_declarado,whatsapp,criado_em
   from usuarios
   where id=$1 or lower(email_declarado)=lower($2);
   ```

4. Para acesso/portabilidade, exporte apenas os dados do titular e os vínculos
   de participação. Evite expor dados de outros jogadores.
5. Para correção, atualize os campos cadastrais.
6. Para eliminação ou anonimização, remova os dados que não precisem ser
   conservados. Pedidos, cartelas, prêmios e auditoria podem precisar de
   retenção legal; nesse caso, anonimize os campos de contato e documente a
   retenção remanescente.
7. Responda nos prazos aplicáveis e registre a conclusão.

A exclusão da conta de navegador deve considerar que `pedidos_cartelas`,
`cartelas` e `ganhadores` têm chaves estrangeiras entre si. Faça a operação em
transação e preserve os registros financeiros exigidos. Não apague
`logs_auditoria` por SQL comum: o trigger bloqueará a operação.

## Segurança

- TLS em trânsito; RLS e revogação de acesso público nas tabelas sensíveis.
- Segredos independentes para `ADMIN_SECRET`, `CRON_SECRET` e
  `NEON_AUTH_COOKIE_SECRET`.
- Sessões HttpOnly, SameSite Lax e `Secure` em produção.
- Limitação de tentativas por IP/identidade, com hash do IP.
- Menor privilégio para a role do banco e para os operadores.
- Backups com retenção definida e acesso restrito; teste de restauração.
- Revisão periódica de dependências e do bundle para evitar vazamento de
  segredos.

## Incidentes

Em caso de incidente com dados pessoais:

1. Conter o incidente e preservar evidências.
2. Revogar e rotacionar credenciais e sessões afetadas.
3. Avaliar risco ou dano relevante aos titulares.
4. Comunicar a ANPD e os titulares afetados quando exigido, com descrição do
   incidente, dados envolvidos, medidas e canal de contato.
5. Registrar o ocorrido, as decisões e as ações de remediação.

## Checklist antes de publicar

- [ ] Preencher `CONTROLADOR_NOME` e `CONTATO_PRIVACIDADE`.
- [ ] Publicar `/privacidade` e `/termos` com revisão jurídica.
- [ ] Indicar encarregado e canal de solicitações.
- [ ] Revisar contratos e regiões de Neon, Vercel e InfinitePay.
- [ ] Definir prazos de retenção e política de auditoria/backups.
- [ ] Aplicar a migration `009_correcoes_operacionais.sql`.
- [ ] Configurar o cron e testar a rotina de retenção.
- [ ] Remover dados de teste antes de produção.
- [ ] Testar o fluxo de acesso, correção e eliminação com um titular fictício.
