# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); o projeto segue [versionamento semântico](https://semver.org/lang/pt-BR/).

## [1.0.0] - 2026-12-05

Primeira versão pública.

- Skills `andaime-bdd`, `andaime-clupir`, `andaime-red` e `andaime-green`: as 4 fases da Engenharia de Contexto, agnósticas de caso.
- Referência da matriz CLUPIR estendida (23 aspectos em 4 grupos) usada pela fase 2.
- Hook `andaime-gate` (PreToolUse, opt-in por `.andaime/`):
  - o agente não escreve em `.andaime/`;
  - sem `spec-aprovada`, bloqueia escrita em `src/` e `tests/`;
  - com `spec-aprovada`, congela `bdd/` e `diagram-as-code/`;
  - com `testes-travados`, bloqueia escrita em `tests/`;
  - diretórios configuráveis em `.andaime/config.json`; falha fechada com config inválido ou erro interno.
