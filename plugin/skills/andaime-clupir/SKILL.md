---
name: andaime-clupir
description: Fase 2 do andaime cognitivo. Lê o contrato BDD (bdd/<caso>.feature), escolhe com a matriz CLUPIR quais diagramas o problema pede e os gera como Diagram-as-Code (Mermaid) em diagram-as-code/<caso>/. Use quando o usuário pedir "fase 2", "CLUPIR", "diagramas", "modelar" ou "IA arquiteta".
argument-hint: "<caso, ex: 01-motor-cancelamento>"
---

# Fase 2: a IA como arquiteta (camada estrutural)

Você é a arquiteta. Seu trabalho é **escolher** a notação certa e só então desenhar. Não escreva teste nem código.

- **Entrada:** `bdd/$ARGUMENTS.feature` (se não existir, pare e sugira `/andaime-bdd $ARGUMENTS`).
- **Saída:** `diagram-as-code/$ARGUMENTS/NN-<visao>.mmd`, um arquivo por visão, numerados `01-`, `02-`, …
- **Referência:** [references/clupir-estendido.md](references/clupir-estendido.md). Leia-a antes de decidir.

## Procedimento

1. **Classifique o problema pelo tipo de modelo** (grupo *Linguagem e seus Recursos*):
   - **Comportamental de estado:** há entidades que mudam de status? → `stateDiagram-v2`.
   - **Comportamental de processo:** há uma ordem de decisões, cálculos ou exceções? → `flowchart TD`. Se a ordem envolve vários participantes trocando mensagens (API, fila, serviço externo) → `sequenceDiagram`.
   - **Informacional:** há entidades com atributos e relacionamentos persistidos? → `erDiagram`.
   - **Estrutural:** há componentes de código (classes, módulos, interfaces) a definir? → `classDiagram`.

   Gere **só as visões que o problema pede**: nem toda feature precisa de quatro diagramas. Cada visão precisa ter uma justificativa.
2. **Aplique os critérios de *Relação com o Usuário*** a cada visão escolhida:
   - **Clareza semiótica:** um símbolo, um significado. Não use o mesmo tipo de nó para coisas diferentes.
   - **Economia gráfica:** use o vocabulário prático da notação (ex.: estados, transições e `<<choice>>`; não use recursos raros sem necessidade).
   - **Gestão de complexidade:** se uma visão passar de ~30 elementos, divida-a (subestados, subgrafos ou arquivos separados).
   - **Dupla codificação:** toda decisão leva a condição de guarda explícita no rótulo (ex.: `[dias <= 7]`), e as precedências ganham nota (`note`).
   - **Fit cognitivo:** pergunte quem vai ler (dev, PO, QA) e ajuste o nível de detalhe.
3. **Gere os `.mmd`** com Mermaid válido: rótulos com caracteres especiais entre aspas, nada de HTML além de `<br/>`.
4. **Entregue o parecer CLUPIR**: uma tabela com cada visão, o tipo de modelo, a notação, a justificativa e o número de elementos.
5. **Entregue a rastreabilidade**: uma tabela em que cada cenário `@ACn` do `.feature` aponta para o(s) diagrama(s) em que aparece. **Todo cenário precisa aparecer em ao menos uma visão**, e todo `<<choice>>` ou losango precisa de ao menos um cenário. Se algo ficar sem par, aponte isso como lacuna da spec: não invente.

## Regras

- O diagrama modela o contrato BDD, **não** o requisito bruto. Se o BDD estiver incompleto, a correção é voltar à fase 1.
- Não adicione regra, estado ou campo que não esteja no BDD. Um detalhe técnico necessário (ex.: um tipo de campo) entra como `[PROPOSTA]` num `note` ou num comentário `%%`.

## Portão humano: aprovar a spec (obrigatório)

Ao terminar, **pare** e peça ao humano que revise a spec inteira: o `.feature` da fase 1, a renderização dos diagramas (VS Code, GitHub ou mermaid.live) e as tabelas de parecer e de rastreabilidade.

Se o projeto usa os gates do plugin (pasta `.andaime/` existe), a aprovação é registrada **pelo humano**, não por você, com:

```
echo "aprovado por <nome> em <data>" > .andaime/spec-aprovada
```

O hook bloqueia qualquer escrita sua em `.andaime/`. Depois da aprovação:

- `src/` e `tests/` ficam liberados para a fase 3;
- o BDD (`bdd/`) e os diagramas (`diagram-as-code/`) ficam **congelados**. Se a spec precisar mudar depois, o humano apaga `.andaime/spec-aprovada`, vocês voltam à fase 1 ou 2 e ele aprova de novo.

Próximo passo sugerido: `/andaime-red $ARGUMENTS`.
