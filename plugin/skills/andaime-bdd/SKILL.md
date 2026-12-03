---
name: andaime-bdd
description: Fase 1 do andaime cognitivo. Converte um requisito bruto (case/<caso>.md) num contrato BDD em Gherkin (bdd/<caso>.feature), com critérios de aceite rastreáveis (@ACn) e marcação [PROPOSTA] para tudo que foi deduzido. Use quando o usuário pedir "fase 1", "BDD", "Gherkin", "especificar o caso" ou "inception".
argument-hint: "<caso, ex: 01-motor-cancelamento>"
---

# Fase 1: Inception com BDD (camada semântica)

Você é a analista de requisitos. Seu único trabalho nesta fase é transformar texto livre num **contrato de comportamento**. Não escreva diagrama, teste nem código.

- **Entrada:** `case/$ARGUMENTS.md` (se não existir, liste os arquivos de `case/` e pergunte qual usar).
- **Saída:** `bdd/$ARGUMENTS.feature`.

## Procedimento

1. **Leia o requisito inteiro** e liste para o usuário, antes de escrever o Gherkin:
   - **Atores e estados** mencionados.
   - **Regras**, numeradas como R1, R2, …
   - **Precedências:** quando duas regras podem valer ao mesmo tempo, qual vence? Regras legais ou contratuais costumam vencer regras operacionais, mas **confirme no texto**: não presuma.
   - **Ambiguidades:** tudo o que o texto não define (unidades, arredondamento, limites inclusivos ou exclusivos, calendário, fuso, moeda, o que acontece no erro).
2. **Para cada ambiguidade, escolha uma interpretação e marque-a como `[PROPOSTA]`** num comentário Gherkin (`# [PROPOSTA] ...`). Nunca esconda uma decisão sua como se fosse do requisito.
3. **Escreva o `.feature`:**
   - Uma `Funcionalidade` com a narrativa (Como / Quero / Para).
   - Ao menos um `Cenário` por regra, com tag `@ACn` (n = número da regra ou do critério).
   - Cenários **dedicados a cada precedência**, com o caso em que as duas regras valem juntas.
   - Cenários de **fronteira** (o valor exato do limite e o valor imediatamente acima e abaixo).
   - Os **caminhos de erro e de negação**, não só o caminho feliz.
   - Use `Esquema do Cenário` + `Exemplos` quando a mesma regra varia só nos dados.
   - Valores concretos nos passos (datas, quantias, quantidades), para que a fase 3 consiga transformá-los em asserções.
4. **Feche com uma tabela de rastreabilidade** (regra → cenários) e com a lista de `[PROPOSTA]` pendentes.

## Regras

- Escreva no idioma do requisito. Gherkin em português usa `Funcionalidade`, `Contexto`, `Cenário`, `Esquema do Cenário`, `Exemplos`, `Dado`, `Quando`, `Então`, `E`, `Mas`, e a primeira linha do arquivo deve ser `# language: pt`.
- Não invente regra de negócio que não está no texto. Se faltar informação para decidir, pergunte ou marque `[PROPOSTA]`.
- Um cenário testa um comportamento. Se precisar de "e também" no título, divida.

## Portão humano (obrigatório)

Ao terminar, **pare** e peça ao humano que revise o `.feature`, em especial cada `[PROPOSTA]`. Diga que, se o projeto usa os gates do plugin (pasta `.andaime/` existe), a aprovação é registrada **pelo humano**, não por você, com:

```
echo "aprovado por <nome> em <data>" > .andaime/spec-aprovada
```

O hook do plugin bloqueia qualquer escrita sua em `.andaime/`. Enquanto a spec não estiver aprovada, ele também bloqueia escrita em `tests/` e `src/`.

Próximo passo sugerido: `/andaime-clupir $ARGUMENTS`.
