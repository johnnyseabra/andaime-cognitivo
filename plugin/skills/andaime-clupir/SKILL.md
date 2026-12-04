---
name: andaime-clupir
description: Fase 2 do andaime cognitivo. Lê o contrato BDD (bdd/<caso>.feature), escolhe com a matriz CLUPIR quais diagramas o problema pede e os gera como Diagram-as-Code (Mermaid) em diagram-as-code/<caso>/. Use quando o usuário pedir "fase 2", "CLUPIR", "diagramas", "modelar" ou "IA arquiteta".
argument-hint: "<caso, ex: 01-motor-cancelamento>"
---

# Fase 2: a IA como arquiteta (camada estrutural)

Você é a arquiteta. Seu trabalho é **escolher** a notação certa e só então desenhar. Não escreva teste nem código.

- **Caso informado:** `$ARGUMENTS`. Abaixo, `<caso>` é esse nome. Se veio vazio, liste os arquivos de `bdd/` e pergunte qual usar.
- **Entrada:** `bdd/<caso>.feature` (se não existir, pare e sugira `/andaime-bdd <caso>`).
- **Saída:** `diagram-as-code/<caso>/NN-<visao>.mmd`, um arquivo por visão, numerados `01-`, `02-`, …
- **Referência:** [references/clupir-estendido.md](references/clupir-estendido.md), a matriz CLUPIR estendida (23 aspectos em 4 grupos). Leia-a antes de decidir.

## Procedimento

1. **Grupo II, *Linguagem e seus Recursos*: classifique o problema pelo tipo de modelo.**
   - **Comportamental (estado):** há entidades que mudam de status, com transições proibidas? → `stateDiagram-v2`.
   - **Comportamental (processo):** há uma árvore de decisão, ordem de cálculo ou precedência entre regras? → `flowchart TD`, desenhado como **diagrama de atividade UML** (convenções no passo 4).
   - **Comportamental (interação):** há vários participantes trocando mensagens no tempo (API, fila, serviço externo)? → `sequenceDiagram`.
   - **Informacional:** há entidades com atributos e relacionamentos persistidos? → `erDiagram`.
   - **Estrutural:** há módulos, camadas ou componentes e dependências entre eles? → **diagrama de pacotes**: `flowchart` com um `subgraph` por pacote e seta tracejada (`-.->`) para cada dependência. Desça para `classDiagram` só quando o BDD exigir classes ou interfaces específicas; a estrutura fina costuma ser decisão de implementação, e o pacote diz mais com menos símbolos (economia gráfica).

   Use também os outros aspectos do grupo: a *atividade de ES* em que o diagrama será usado (aqui, a especificação para testes e código), a *perspectiva* que importa, a *escalabilidade* da notação com o tamanho do caso e a *extensibilidade* (se você precisa de estereótipos, talvez a notação seja a errada).

   Gere **só as visões que o problema pede**: nem toda feature precisa de quatro diagramas. Cada visão precisa ter uma justificativa.
2. **Grupo IV, *Relação com o Usuário*: aplique a cada visão escolhida.**
   - **Clareza semiótica:** um símbolo, um significado. Não use o mesmo tipo de nó para coisas diferentes.
   - **Economia gráfica:** use o vocabulário prático da notação (ex.: estados, transições e `<<choice>>`; não use recursos raros sem necessidade).
   - **Gerenciamento de complexidade:** se uma visão passar de ~30 elementos, divida-a (subestados, subgrafos ou arquivos separados).
   - **Dupla codificação:** toda decisão leva a condição de guarda explícita no rótulo (ex.: `[estoque == 0]`), e as precedências ganham nota (`note`).
   - **Expressividade visual:** não use cor, forma ou posição para carregar significado que não esteja também no texto.
   - **Fit cognitivo:** pergunte quem vai ler (dev, PO, QA) e ajuste o nível de detalhe.
   - **Documentação da linguagem** e **ferramentas de suporte:** prefira notações que renderizam no editor, no GitHub e no navegador (as cinco acima renderizam).
3. **Grupos I, *Apoio ao Processo*, e III, *Capacidade de Integração*: confira se mudam a escolha.** Todas as notações Mermaid acima são Diagram-as-Code (texto versionado que o LLM lê e escreve), pertencem à família UML ou a uma notação conhecida da indústria, e são mantidas. Por isso, em geral, esses grupos não diferenciam entre elas. Eles pesam quando o BDD pede algo que o Mermaid não cobre bem, por exemplo um processo que será executado num motor de workflow (BPMN). Nesse caso, diga isso no parecer e pergunte ao humano antes de trocar de notação.
4. **Gere os `.mmd`** com Mermaid válido: rótulos com caracteres especiais entre aspas, nada de HTML além de `<br/>`. Siga a notação UML (Seabra, *UML: uma ferramenta para o design de software*, 2013, caps. 12 e 13), para que o leitor ache o início e o fim de relance:
   - **Atividade (`flowchart TD`):**
     - **um** nó inicial, círculo preto: `I((" ")):::inicio`;
     - nó final em alvo, `F(((" "))):::fim`, um por saída do fluxo;
     - ações em retângulo arredondado, com verbo no infinitivo: `A("Calcular a multa")`;
     - decisão e união em losango **vazio**, `D{" "}`. A pergunta não vai dentro do losango: cada saída leva a condição de guarda entre colchetes, `D -- "[dias > 30]" --> B`, e as guardas de uma decisão são exclusivas e cobrem todos os casos;
     - um laço (refazer, reprovar) volta para um losango de união **antes** da ação, nunca para a própria ação;
     - nota de texto, sem borda, para o que não é passo do fluxo;
     - no fim do arquivo:
       ```
       classDef inicio fill:#222,stroke:#222
       classDef fim fill:#fff,stroke:#222,stroke-width:3px
       ```
   - **Estados (`stateDiagram-v2`):** `[*]` para o pseudoestado inicial e para o final; transições rotuladas como `evento [guarda] / efeito`; `<<choice>>` para decisões.
   - **Pacotes (`flowchart` com `subgraph`):** um `subgraph` por pacote, título curto; dependências com `-.->` e rótulo opcional (`«usa»`); sem ciclos entre pacotes; se aparecer um ciclo, aponte-o no parecer.
5. **Entregue o parecer CLUPIR**: uma tabela com cada visão, o tipo de modelo, a notação, a justificativa (citando os aspectos que pesaram, de qualquer grupo) e o número de elementos.
6. **Entregue a rastreabilidade**: uma tabela em que cada cenário `@ACn` do `.feature` aponta para o(s) diagrama(s) em que aparece. **Todo cenário precisa aparecer em ao menos uma visão**, e todo `<<choice>>` ou losango precisa de ao menos um cenário. Se algo ficar sem par, aponte isso como lacuna da spec: não invente.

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

Próximo passo sugerido: `/andaime-red <caso>`.
