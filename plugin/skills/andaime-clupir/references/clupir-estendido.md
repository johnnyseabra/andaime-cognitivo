# CLUPIR estendido: matriz de decisão para agentes

**Base:** Seabra, J.; Silva, L. F. da. *Classifying Software Modeling Languages: The CLUPIR Model Approach*. IEEE Access, v. 13, p. 80759–80774, 2025. DOI 10.1109/ACCESS.2025.3567005.

- **A versão publicada** classifica linguagens visuais de modelagem em 4 grupos e 17 aspectos. Ela partiu de um mapeamento sistemático (461 artigos → 24 estudos) e foi validada com 30 profissionais.
- **Esta versão estendida** tem 23 aspectos e é a usada pelo agente arquiteto, conforme a série "Engenharia de Contexto" (medium.com/@joaoseabra, abr/2026). Ela devolve o *fit cognitivo* como critério de saída (quem vai ler o diagrama) e acrescenta aspectos vindos do mapeamento. **Ainda não tem validação formal.**

## I. Apoio ao Processo

| Aspecto | Pergunta para o agente |
|---|---|
| Capacidade de execução automatizada | O modelo pode ser executado ou orquestrado diretamente (ex.: BPMN num motor de workflow)? |
| Utilização em melhoria de processos | O diagrama ajuda a prever impacto de mudança no processo? |
| Capacidade de medição | Dá para extrair métricas do que foi modelado? |
| Apoio na implantação de processos automatizados | Há guias e ferramentas que levam o modelo à automação? |

## II. Linguagem e seus Recursos

| Aspecto | Pergunta para o agente |
|---|---|
| Atividade do processo de ES (SWEBOK) | Em que fase o artefato será usado: requisitos, design, construção ou testes? |
| Tipos de modelo | O problema é **informacional** (dados), **comportamental** (estados, fluxo) ou **estrutural** (componentes)? |
| Extensibilidade | Preciso de estereótipos ou de elementos fora da notação padrão? (Se sim, a notação talvez seja a errada.) |
| Escalabilidade | A notação continua legível com o número de elementos deste caso? |
| Perspectivas do processo | Qual visão importa aqui: funcional, comportamental, organizacional ou informacional? |

## III. Capacidade de Integração

| Aspecto | Pergunta para o agente |
|---|---|
| Disponibilidade de metamodelo | A notação tem definição formal (ex.: UML e BPMN pela OMG)? |
| Conformidade com padrões | Segue padrão ISO/OMG reconhecido? |
| Melhoria contínua | A notação é mantida e evolui? |
| Integração com low/no-code (arquitetura executável) | O modelo gera ou alimenta código? **Diagram-as-Code (Mermaid/PlantUML) conta como sim:** é texto versionado que o próprio LLM lê e escreve. |
| Utilização na indústria | O time e o mercado conhecem a notação? |
| Família de modelos | A notação faz parte de uma família (ex.: UML) que permite complementar com outras visões? |

## IV. Relação com o Usuário (Physics of Notation, Moody 2009)

| Aspecto | Pergunta para o agente |
|---|---|
| Clareza semiótica | Há redundância (dois símbolos, um significado), sobrecarga (um símbolo, vários significados), excesso ou déficit? |
| Gerenciamento de complexidade | Preciso modularizar (subgrafos, pacotes) ou decompor (níveis)? |
| Expressividade visual | Quantas variáveis visuais carregam informação (forma, cor, posição…)? Menos é mais legível. |
| Dupla codificação | Texto e símbolo se reforçam (condições de guarda e notas nas decisões)? |
| Economia gráfica | Uso só o vocabulário prático da notação? |
| Fit cognitivo | Quem vai ler (júnior, PO, QA, arquiteto) consegue interpretar sem treino? |
| Documentação da linguagem | Há documentação acessível da notação? |
| Ferramentas de suporte | Renderiza no editor, no GitHub e no navegador? |

## Economia gráfica: vocabulário total × uso prático (dados do artigo)

| Notação | Vocabulário | Uso prático |
|---|---|---|
| BPMN 2.0 | 171 | ~10 |
| UML Classes / Implantação | 60 | ~5 |
| UML Atividades | 31 | ~5 |
| IFML | 27 | 7 |
| UML Máquina de Estados | 20 | ~5 |
| iStar | 16 | 5 |
| UML Casos de Uso | 9 | ~3 |

**Consequência para LLMs:** prefira a notação cujo uso prático cobre o problema. Cada símbolo extra é contexto extra que o modelo precisa interpretar.

## Mapa rápido: necessidade → notação Mermaid

| Necessidade (do BDD) | Tipo de modelo | Notação Mermaid |
|---|---|---|
| Entidade muda de status; há transições proibidas | Comportamental (estado) | `stateDiagram-v2` |
| Árvore de decisão, ordem de cálculo, precedência entre regras | Comportamental (processo) | `flowchart TD` como diagrama de atividade UML |
| Vários participantes trocando mensagens no tempo | Comportamental (interação) | `sequenceDiagram` |
| Entidades persistidas, cardinalidades | Informacional | `erDiagram` |
| Módulos, camadas e dependências entre eles | Estrutural (pacotes) | `flowchart` com `subgraph` por pacote |
| Classes e interfaces exigidas pelo BDD (raro) | Estrutural (classes) | `classDiagram` |
