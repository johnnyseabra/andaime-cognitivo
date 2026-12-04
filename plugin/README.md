# Plugin `andaime-cognitivo` para Claude Code

As 4 fases da Engenharia de Contexto viram skills, e as aprovações humanas viram gates executáveis.

```
case/<caso>.md ─▶ /andaime-bdd ─▶ /andaime-clupir ─▶ [humano aprova a spec] ─▶ /andaime-red ─▶ [humano trava os testes] ─▶ /andaime-green
                   bdd/*.feature   diagram-as-code/   .andaime/spec-aprovada     tests/ + stub   .andaime/testes-travados    src/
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
/plugin marketplace add johnnyseabra/andaime-cognitivo
/plugin install andaime-cognitivo@andaime-cognitivo
```

Variações do primeiro comando:

- a partir de um clone local: `/plugin marketplace add ./caminho/do/clone`;
- a partir de uma branch que ainda não está na `main`: `/plugin marketplace add johnnyseabra/andaime-cognitivo#nome-da-branch`.

Depois de instalado, as skills aparecem no menu `/`. O nome completo de cada uma leva o prefixo do plugin (`/andaime-cognitivo:andaime-bdd`). O nome curto (`/andaime-bdd`) deve funcionar quando nenhum outro comando usa o mesmo nome; se não for reconhecido, use o completo.

O hook precisa de `node` (18+) no PATH: veja [Gates](#gates-opt-in).

### Atualizar

O plugin segue versionamento semântico (veja o [CHANGELOG](CHANGELOG.md)). Para trazer a versão mais nova:

```
/plugin marketplace update andaime-cognitivo
/plugin update andaime-cognitivo@andaime-cognitivo
```

Depois, reinicie a sessão do Claude Code.

## Usar no seu projeto

As skills trabalham com esta estrutura na raiz do projeto (as pastas que faltarem são criadas pelo agente):

```
case/              requisitos brutos, um arquivo por caso (você escreve)
bdd/               contratos Gherkin            (fase 1)
diagram-as-code/   diagramas Mermaid por caso   (fase 2)
src/  tests/       stub, testes e implementação (fases 3 e 4)
.andaime/          aprovações humanas           (opcional, liga os gates)
```

Passo a passo num projeto qualquer:

1. Escreva o requisito em texto livre em `case/<caso>.md` (ex.: `case/limite-de-credito.md`). Não precisa de formato: descreva o comportamento, as regras e as exceções como o negócio descreveria.
2. Rode `/andaime-bdd <caso>` e responda às `[PROPOSTA]` que o agente levantar.
3. Rode `/andaime-clupir <caso>` e revise o BDD e os diagramas juntos.
4. Se quiser os gates, crie `.andaime/` (pode ser antes do passo 1) e registre a aprovação da spec (veja [Gates](#gates-opt-in)).
5. Rode `/andaime-red <caso>`, revise os testes e, com gates, trave-os.
6. Rode `/andaime-green <caso>`.

O stack é detectado pelo projeto (`pyproject.toml`/`requirements.txt` → pytest; `package.json` → o runner configurado). Se o seu projeto já usa outros nomes para código e testes (`app/`, `spec/`…), veja o `config.json` em [Gates](#gates-opt-in) e diga ao agente onde fica cada coisa.

## Gates (opt-in)

Os gates só agem em projetos que têm a pasta `.andaime/`. **Quem cria a pasta e os arquivos de aprovação é o humano.**

```
mkdir .andaime                                              # liga os gates
echo "aprovado por <nome> em <data>" > .andaime/spec-aprovada    # fim da fase 2: depois de revisar BDD + diagramas
echo "aprovado por <nome> em <data>" > .andaime/testes-travados  # fim da fase 3: depois de revisar os testes RED
```

Crie esses arquivos num terminal seu, fora da conversa com o agente: o hook bloqueia o agente de escrever em `.andaime/`.

**`.andaime/` no git:** as duas opções funcionam, escolha pelo contexto.

- **Versionar (recomendado em time):** o commit registra quem aprovou o quê e quando, e as aprovações chegam a qualquer clone ou worktree. Revise no PR qualquer mudança em `.andaime/`, como faria com código.
- **Ignorar (`.andaime/` no `.gitignore`, como neste repositório):** bom para uso individual e para workshops, em que cada pessoa aprova o próprio caso. Num git worktree fora da pasta do projeto, os gates ficam desligados, porque a pasta não existe lá.

| Situação | O hook bloqueia |
|---|---|
| Sempre | o agente escrever ou apagar qualquer coisa em `.andaime/` |
| Sem `spec-aprovada` | escrita em `src/` e `tests/` (BDD e diagramas continuam livres) |
| Com `spec-aprovada` | escrita em `bdd/` e `diagram-as-code/`: a spec aprovada fica congelada. Para mudá-la, apague `spec-aprovada`, volte à fase 1 ou 2 e aprove de novo |
| Com `testes-travados` | escrita em `tests/`. Para mexer nos testes de novo, apague `testes-travados`, volte à fase 3 e trave outra vez depois de revisar |

Nas ferramentas de arquivo (Write, Edit, NotebookEdit) o bloqueio é exato. Em Bash e PowerShell ele depende de uma análise aproximada do comando, descrita no fim desta seção.

**Se o gate bloquear algo legítimo** (um falso positivo da análise de comandos), rode o comando você mesmo, num terminal seu: o hook só vale para as ferramentas do agente. Se acontecer com frequência, abra uma issue com o comando que foi bloqueado.

Detalhes:

- **Raiz do projeto:** o hook sobe a partir do diretório corrente até achar `.andaime/` (ou usa `CLAUDE_PROJECT_DIR`), então um `cd src` do agente não desliga os gates. Num git worktree dentro do projeto (ex.: `.claude/worktrees/x`), os diretórios do worktree também são protegidos.
- **Maiúsculas:** no Windows e no macOS, `Tests/` e `tests/` são o mesmo diretório para o gate.
- **Falha fechada:** com `.andaime/` presente, um `config.json` inválido ou um erro interno do hook bloqueiam as escritas (comandos só de leitura continuam passando no caso do config) e a mensagem diz o motivo.
- **Requisito:** o hook roda com `node` (18+), que precisa estar no PATH. Sem Node o Claude Code não consegue executar o hook e **os gates ficam desligados**; confira com `node --version` antes de usar.

Para proteger outros diretórios, crie `.andaime/config.json`. Cada chave aceita um texto ou uma lista de caminhos relativos à raiz; `spec` e `diagrams` aceitam lista vazia para desligar o congelamento. O config muda só o que o hook protege: as skills continuam lendo e escrevendo em `case/`, `bdd/`, `diagram-as-code/`, `src/` e `tests/`, então, se trocar os diretórios, diga ao agente onde fica cada coisa.

```json
{"src": "app", "tests": ["spec", "e2e"], "spec": "features", "diagrams": "docs/diagramas"}
```

Em Bash e PowerShell, a checagem é uma **análise aproximada** do comando: segue `cd`, redirecionamentos (`>`, `>>`, `tee`), verbos que escrevem, movem ou apagam (`rm`, `mv`, `cp`, `sed -i`, `perl -pi`, `Set-Content`, `Remove-Item` e aliases), git que reescreve a árvore (`checkout .`, `stash`, `reset --hard`, `apply`), formatadores com `--fix`/`--write`, e código inline (`python -c`, `node -e`, heredoc). Ela não enxerga o que um script em arquivo faz (`python gera.py`) nem caminhos montados em tempo de execução. Barra o desvio comum, não um ataque deliberado: a garantia forte continua sendo a revisão humana e a CI.

## Para mantenedores

Na raiz do repositório:

```
node --test plugin/hooks/                      # testes do hook (Node 18+)
claude plugin validate ./plugin --strict       # manifesto, skills e hook
claude plugin validate . --strict              # marketplace
```

A CI ([.github/workflows/plugin.yml](../.github/workflows/plugin.yml)) roda os testes no Linux e no Windows e as duas validações a cada push e PR que mexa no plugin.

Para publicar uma versão:

1. Aumente `version` em [.claude-plugin/plugin.json](.claude-plugin/plugin.json) (o Claude Code usa esse número para saber que há atualização; sem aumentar, quem já instalou não recebe a mudança).
2. Registre a mudança no [CHANGELOG](CHANGELOG.md).
3. Depois do merge na `main`, crie a tag: `git tag v<versão> && git push origin v<versão>`.

## Referência

- Seabra, J.; Silva, L. F. da. *Classifying Software Modeling Languages: The CLUPIR Model Approach*. IEEE Access, v. 13, 2025. DOI 10.1109/ACCESS.2025.3567005.
- Série "Engenharia de Contexto", no Medium: [medium.com/@joaoseabra](https://medium.com/@joaoseabra).
