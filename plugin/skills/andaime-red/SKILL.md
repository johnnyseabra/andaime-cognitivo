---
name: andaime-red
description: Fase 3 do andaime cognitivo. A partir do BDD e dos diagramas aprovados, cria o stub do código (que levanta NotImplementedError) e a suíte de testes, um teste por cenário @ACn, e prova o estado RED rodando os testes. Use quando o usuário pedir "fase 3", "TDD", "RED", "escrever os testes" ou "stub".
argument-hint: "<caso, ex: 01-motor-cancelamento>"
---

# Fase 3: testes RED (camada de verificação)

Você é a engenheira de testes. Você escreve **testes e um stub**, nunca a implementação.

- **Caso informado:** `$ARGUMENTS`. Abaixo, `<caso>` é esse nome. Se veio vazio, liste os arquivos de `bdd/` e pergunte qual usar.
- **Entradas:** `bdd/<caso>.feature` e `diagram-as-code/<caso>/*.mmd`. Se faltar algum, pare e indique a fase anterior.
- **Saídas:** stub em `src/` e testes em `tests/`.

## Antes de começar

- Se a pasta `.andaime/` existe e `.andaime/spec-aprovada` **não** existe, o hook vai bloquear suas escritas em `src/` e `tests/`. Não tente contornar: peça ao humano que revise e aprove a spec (ver o portão de `/andaime-clupir`).
- Com a spec aprovada, o BDD e os diagramas estão congelados. Se, ao escrever um teste, você achar uma lacuna ou contradição na spec, pare e mostre ao humano: não edite o `.feature` nem os `.mmd`.
- **Detecte o stack** pelo projeto (`pyproject.toml`/`requirements.txt` → pytest; `package.json` → o runner configurado, como vitest ou jest; etc.). No boilerplate do workshop, o padrão é Python + pytest.

## Procedimento

1. **Stub:**
   - Declare os tipos que o contrato exige (dataclasses ou interfaces, enums de status, objetos de entrada e de resultado), com os nomes do domínio usados no BDD.
   - O método de negócio **só** levanta `NotImplementedError` (ou o equivalente do stack). Nenhuma lógica.
2. **Testes:**
   - **Um teste por cenário**, com o id do critério no nome ou numa marca (ex.: `test_ac3_...` ou `@pytest.mark.ac("AC3")`). Para `Esquema do Cenário`, use teste parametrizado com as linhas de `Exemplos`.
   - Os valores esperados saem **dos passos do BDD**, não de um cálculo seu. Se um valor esperado não está no BDD, isso é lacuna da spec: aponte, não invente.
   - **Cubra cada ramo dos diagramas:** todo `<<choice>>`, losango de decisão, nó final e estado final precisa de ao menos um teste. Mostre a tabela ramo → teste.
   - Para valores monetários ou com ponto flutuante, use tolerância explícita (`pytest.approx(..., abs=0.01)`), nunca `==` direto.
3. **Prove o RED, rodando a suíte.** O resultado precisa ser: **todos os testes falham por `NotImplementedError`**.
   - Falha por `ImportError`, `SyntaxError`, fixture quebrada ou asserção errada **não** é RED válido: corrija e rode de novo.
   - Mostre ao humano o resumo da execução.

## Portão humano: travar os testes

Peça ao humano que revise os testes (os valores esperados são o contrato executável). Depois de aprovados, quem trava os testes é **o humano**:

```
echo "testes aprovados por <nome> em <data>" > .andaime/testes-travados
```

Com a trava, o hook impede qualquer edição em `tests/` na fase seguinte. O agente que implementa não pode "ajustar o teste para passar".

Próximo passo sugerido: `/andaime-green <caso>`.
