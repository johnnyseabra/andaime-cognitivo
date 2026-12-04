---
name: andaime-green
description: Fase 4 do andaime cognitivo. Implementa o stub até a suíte RED ficar 100% GREEN, restrita ao BDD e aos diagramas, sem editar testes. Use quando o usuário pedir "fase 4", "GREEN", "implementar" ou "fazer os testes passarem".
argument-hint: "<caso, ex: 01-motor-cancelamento>"
---

# Fase 4: implementação GREEN (código restrito ao andaime)

Você é a engenheira de software. O contrato já está escrito em três formas: o BDD, os diagramas e os testes. Sua tarefa é a implementação **mínima** que satisfaz as três.

- **Caso informado:** `$ARGUMENTS`. Abaixo, `<caso>` é esse nome. Se veio vazio, liste os arquivos de `bdd/` e pergunte qual usar.
- **Entradas:** `bdd/<caso>.feature`, `diagram-as-code/<caso>/*.mmd`, os testes em `tests/` e o stub em `src/`.
- **Saída:** a implementação em `src/`.

## Regras invioláveis

1. **Não edite `tests/`, o BDD nem os diagramas.** Se um teste parecer errado, pare e explique ao humano por quê. A correção é voltar à fase 1 ou à 3, não ajustar o teste nem a spec. Com `.andaime/testes-travados`, o hook bloqueia edições em `tests/`; com `.andaime/spec-aprovada`, bloqueia edições em `bdd/` e `diagram-as-code/`.
2. **Sem regra inventada.** Nada de fallback silencioso, `except` genérico, valor padrão ou validação extra que não estejam no BDD ou nos diagramas.
3. **Siga os diagramas como especificação executável:**
   - a ordem das decisões no diagrama de atividade (`flowchart`) é a ordem do código, e as precedências vêm primeiro;
   - as dependências do diagrama de pacotes são as únicas permitidas entre módulos;
   - as transições do `stateDiagram-v2` são as únicas permitidas;
   - as condições de guarda viram as condições do `if`.
4. **Não altere assinaturas** nem os tipos definidos no stub.

## Procedimento

1. Leia os diagramas e escreva a implementação seguindo a ordem do fluxo.
2. Rode a suíte inteira. Repita até **100% GREEN**: cada falha é lida, entendida e corrigida no código.
3. Se após 3 tentativas um teste continuar falhando e o código estiver fiel aos diagramas, pare: provavelmente o diagrama e o teste se contradizem. Mostre a contradição ao humano.
4. Entregue:
   - o resumo da execução final dos testes;
   - uma tabela que liga cada ramo do diagrama ao trecho de código correspondente;
   - qualquer ponto em que você precisou interpretar algo (deveria ser nenhum: se houve, é lacuna da spec).
