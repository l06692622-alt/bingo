# Sorteio verificável

As salas criadas a partir da migration `009_correcoes_operacionais.sql` usam um
sorteio por compromisso (commit-reveal). O objetivo é permitir que qualquer
pessoa confira, depois do encerramento, que a sequência de pedras não foi
alterada pelo operador.

## Garantia e limite

Antes do início da rodada, o servidor gera um segredo aleatório de 32 bytes e
publica o compromisso:

```text
compromisso = SHA-256( segredo_hex + sala_id )
```

O segredo só é exposto depois que a rodada termina. Se qualquer pedra fosse
trocada, a sequência recalculada a partir do segredo não bateria com as pedras
publicadas. Como o compromisso foi exibido antes, o operador não consegue
escolher um segredo novo sem quebrar o compromisso.

Esse mecanismo garante integridade da sequência dentro de uma sala. Ele não
impede que o operador crie várias salas e escolha qual divulgar; a auditoria e
as regras comerciais continuam sendo responsabilidade do operador.

Salas que já tinham pedras sorteadas antes da migration são marcadas com
`legado = true` e continuam usando o sorteio aleatório antigo. Essas salas não
são verificáveis pelo procedimento abaixo.

## Algoritmo exato

1. `segredo` tem 64 caracteres hexadecimais minúsculos (32 bytes). A migration
   gera o valor a partir de dois UUIDs, sem hífens.
2. `compromisso` é o SHA-256 dos bytes UTF-8 de `segredo + sala_id`, em
   hexadecimal minúsculo.
3. Para a posição `k` (começando em zero), seja `restantes` a lista crescente
   dos números de 1 a 75 que ainda não foram sorteados.
4. Calcule `digest = HMAC-SHA256(chave = bytes(segredo), mensagem = sala_id + ":" + k)`.
5. O índice é `digest.readUInt32BE(0) % restantes.length` e a pedra é
   `restantes[indice]`.
6. Repita até acabarem os prêmios ou as 75 pedras.

O `sala_id` usado é o UUID no formato canônico com hífens, em minúsculas. A
mensagem do HMAC usa os dois-pontos literais.

## Como conferir

A página da sala mostra o compromisso e, após o encerramento, o segredo
revelado. Com esses dados e a lista de pedras publicada:

```sh
npm run verificar:sorteio -- \
  --sala 00000000-0000-4000-8000-000000000001 \
  --segredo <64 caracteres hex> \
  --compromisso <compromisso exibido> \
  --pedras "20,58,38,31,11,22,8,48,12,18"
```

O comando:

- recalcula o compromisso e compara com o valor publicado;
- recalcula a sequência completa e compara posição por posição com `--pedras`;
- sai com código 1 se houver divergência.

Sem `--pedras`, o comando imprime a sequência completa de 75 pedras. Sem
`--compromisso`, ele apenas calcula o compromisso.

### Verificação independente em Python

```python
import hashlib
import hmac

SALA = "00000000-0000-4000-8000-000000000001"
SEGREDO = "ab" * 32
PEDRAS_PUBLICADAS = [20, 58, 38, 31, 11, 22, 8, 48, 12, 18]

COMPROMISSO_PUBLICADO = "d9801fda1a459ef9d3b4cc3d0128e118e8162406a0f5add9ef18f987888bb372"
compromisso = hashlib.sha256((SEGREDO + SALA).encode()).hexdigest()
assert compromisso == COMPROMISSO_PUBLICADO

restantes = list(range(1, 76))
sequencia = []
for k in range(75):
    digest = hmac.new(bytes.fromhex(SEGREDO), f"{SALA}:{k}".encode(), hashlib.sha256).digest()
    indice = int.from_bytes(digest[:4], "big") % len(restantes)
    sequencia.append(restantes.pop(indice))

assert sequencia[:len(PEDRAS_PUBLICADAS)] == PEDRAS_PUBLICADAS
print("sequência verificada:", sequencia)
```

## Onde os dados ficam

- `sorteios_sala.segredo`: segredo em hexadecimal; não é exposto pela API antes
  de `revelado_em`.
- `sorteios_sala.compromisso`: valor público exibido na sala.
- `sorteios_sala.legado`: `true` para salas anteriores ao mecanismo.
- `sorteios_sala.revelado_em`: preenchido no encerramento natural ou manual.

O segredo não é dado pessoal e não deve ser incluído em logs de aplicação antes
da revelação. A API pública só retorna o segredo quando `revelado_em` está
preenchido.

## Testes automatizados

`tests/sorteio.test.ts` fixa um vetor conhecido e verifica compromisso,
determinismo, exclusão das pedras já sorteadas e cobertura das 75 pedras. O
script `scripts/verificar-sorteio.mjs` é independente do código da aplicação,
para que a conferência não dependa da mesma implementação que gerou o
resultado.
