# Plugin `andaime-cognitivo` para Claude Code

As 4 fases da Engenharia de Contexto viram skills, e as aprovações humanas viram gates executáveis.

```
case/<caso>.md ─▶ /andaime-bdd ─▶ [humano aprova] ─▶ /andaime-clupir ─▶ /andaime-red ─▶ [humano trava] ─▶ /andaime-green
                   bdd/*.feature                     diagram-as-code/   tests/ + stub     .andaime/          src/
```

| Camada | Skill | O que delimita |
|---|---|---|
| Semântica | `/andaime-bdd <caso>` | o que o agente entende: Gherkin com `@ACn` e `[PROPOSTA]` para tudo que ele deduziu |
| Estrutural | `/andaime-clupir <caso>` | o que o agente desenha: visões Mermaid escolhidas pela matriz CLUPIR estendida, com rastreabilidade cenário → diagrama |
| Verificação | `/andaime-red <caso>` | o que o agente pode declarar pronto: um teste por cenário, RED provado por `NotImplementedError` |
| Implementação | `/andaime-green <caso>` | código mínimo até 100% GREEN, sem editar testes |
| Operacional | hook `andaime-gate` | o que o agente pode executar (ver abaixo) |

## Instalação

No Claude Code:

```
/plugin marketplace add johnnyseabra/agile-trends-2026-context-engineering-boilerplate
/plugin install andaime-cognitivo@andaime-cognitivo
```

Para testar localmente, a partir de um clone, troque o primeiro comando por `/plugin marketplace add ./caminho/do/clone`.

## Gates (opt-in)

Os gates só agem em projetos que têm a pasta `.andaime/`. **Quem cria a pasta e os arquivos de aprovação é o humano.**

```
mkdir .andaime                                              # liga os gates
echo "aprovado por <nome> em <data>" > .andaime/spec-aprovada    # depois de revisar BDD + diagramas
echo "aprovado por <nome> em <data>" > .andaime/testes-travados  # depois de revisar os testes RED
```

| Situação | O hook bloqueia |
|---|---|
| Sempre | o agente escrever ou apagar qualquer coisa em `.andaime/` |
| Sem `spec-aprovada` | escrita em `src/` e `tests/` (BDD e diagramas continuam livres) |
| Com `testes-travados` | qualquer edição em `tests/` |

Para usar outros diretórios, crie `.andaime/config.json`, por exemplo: `{"src": "app", "tests": "spec"}`.

Em Bash e PowerShell, a checagem é **heurística**: pega `sed -i`, `>`, `tee`, `git checkout`, `Set-Content` e similares quando apontam para os caminhos protegidos. Ela barra o desvio comum, não um ataque deliberado. A garantia forte continua sendo a revisão humana e a CI.

Testes do hook (Node 18+):

```
node --test plugin/hooks/
```

## Referência

- Seabra, J.; Silva, L. F. da. *Classifying Software Modeling Languages: The CLUPIR Model Approach*. IEEE Access, v. 13, 2025. DOI 10.1109/ACCESS.2025.3567005.
- Série "Engenharia de Contexto": medium.com/@joaoseabra.
