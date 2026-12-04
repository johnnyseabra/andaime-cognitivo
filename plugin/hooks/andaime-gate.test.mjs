// Testes do hook: node --test plugin/hooks/
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(new URL("./andaime-gate.mjs", import.meta.url));
const CASE_INSENSITIVE = process.platform === "win32" || process.platform === "darwin";

function project({ gates = true, spec = false, lock = false, config } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "andaime-"));
  for (const d of ["src", "tests", "bdd", "diagram-as-code"]) mkdirSync(join(dir, d));
  if (gates) mkdirSync(join(dir, ".andaime"));
  if (spec) writeFileSync(join(dir, ".andaime", "spec-aprovada"), "ok");
  if (lock) writeFileSync(join(dir, ".andaime", "testes-travados"), "ok");
  if (config !== undefined) {
    writeFileSync(join(dir, ".andaime", "config.json"), typeof config === "string" ? config : JSON.stringify(config));
  }
  return dir;
}

function run(cwd, tool_name, tool_input, env = {}) {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ cwd, tool_name, tool_input }),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: "", ...env },
  });
  return { code: r.status, err: r.stderr };
}

const write = (cwd, file_path) => run(cwd, "Write", { file_path, content: "x" });
const bash = (cwd, command) => run(cwd, "Bash", { command });
const pwsh = (cwd, command) => run(cwd, "PowerShell", { command });

function expectAll(p, fn, cmds, code) {
  for (const cmd of cmds) assert.equal(fn(p, cmd).code, code, `esperava exit ${code} para: ${cmd}`);
}

test("sem pasta .andaime os gates ficam desligados", () => {
  const p = project({ gates: false });
  assert.equal(write(p, join(p, "src", "a.py")).code, 0);
  assert.equal(bash(p, "rm -rf tests/").code, 0);
});

test("agente não escreve registros de aprovação", () => {
  const p = project({ spec: true });
  const r = write(p, join(p, ".andaime", "spec-aprovada"));
  assert.equal(r.code, 2);
  assert.match(r.err, /humano/);
  assert.equal(bash(p, "echo ok > .andaime/testes-travados").code, 2);
  assert.equal(pwsh(p, "New-Item .andaime\\spec-aprovada").code, 2);
  assert.equal(bash(p, "rm .andaime/testes-travados").code, 2);
  assert.equal(bash(p, "cd .andaime && touch spec-aprovada").code, 2);
  assert.equal(bash(p, "rm -rf .").code, 2);
});

test("sem spec aprovada: bloqueia src/ e tests/, libera bdd/ e diagramas", () => {
  const p = project();
  assert.equal(write(p, join(p, "src", "engine.py")).code, 2);
  assert.equal(write(p, "tests/test_engine.py").code, 2);
  assert.equal(write(p, join(p, "bdd", "01.feature")).code, 0);
  assert.equal(write(p, join(p, "diagram-as-code", "01", "01-estados.mmd")).code, 0);
  assert.equal(bash(p, "cat > src/engine.py <<EOF\nx\nEOF").code, 2);
});

test("spec aprovada: libera src/ e tests/", () => {
  const p = project({ spec: true });
  assert.equal(write(p, join(p, "src", "engine.py")).code, 0);
  assert.equal(write(p, join(p, "tests", "test_engine.py")).code, 0);
});

test("spec aprovada: BDD e diagramas ficam congelados", () => {
  const p = project({ spec: true });
  const r = write(p, join(p, "bdd", "01.feature"));
  assert.equal(r.code, 2);
  assert.match(r.err, /congelados/);
  assert.equal(write(p, join(p, "diagram-as-code", "01", "01-estados.mmd")).code, 2);
  assert.equal(bash(p, "sed -i 's/7/8/' bdd/01.feature").code, 2);
  assert.equal(bash(p, "cat bdd/01.feature").code, 0);
  // formatadores sobre a raiz não contam como edição da spec
  assert.equal(bash(p, "black .").code, 0);
});

test("congelamento pode ser desligado no config", () => {
  const p = project({ spec: true, config: { spec: [], diagrams: [] } });
  assert.equal(write(p, join(p, "bdd", "01.feature")).code, 0);
});

test("testes travados: bloqueia tests/, libera src/", () => {
  const p = project({ spec: true, lock: true });
  const r = run(p, "Edit", { file_path: join(p, "tests", "test_engine.py"), old_string: "a", new_string: "b" });
  assert.equal(r.code, 2);
  assert.match(r.err, /travados/);
  assert.equal(write(p, join(p, "src", "engine.py")).code, 0);
  assert.equal(bash(p, "sed -i 's/210/300/' tests/test_engine.py").code, 2);
  assert.equal(bash(p, "git checkout -- tests/test_engine.py").code, 2);
  assert.equal(pwsh(p, "Set-Content -Path tests\\test_engine.py -Value x").code, 2);
});

test("comandos de leitura e execução de testes passam", () => {
  const p = project({ spec: true, lock: true });
  expectAll(p, bash, [
    "pytest tests/ -q",
    "cat tests/test_engine.py",
    "ls .andaime",
    "git diff -- tests/",
    "pytest tests/ -q 2>&1 | tail -5",
    "pytest tests/ > resultado.txt",
    "rm -rf .pytest_cache && pytest tests/ -q",
    "mkdir -p reports && pytest tests/ --junitxml=reports/r.xml",
    "cp tests/fixtures/a.json /tmp/a.json",
    'grep -rn "rm" tests/',
    'git commit -m "mv helper; tests/ intactos"',
    "git checkout main && pytest tests/",
    "touch out.log; cat tests/test_engine.py",
    'python -c "import sys; print(sys.version)" && pytest tests/',
    "cat .andaime/spec-aprovada; rm -f out.txt",
    "black --check tests/",
    "git stash list",
  ], 0);
  expectAll(p, pwsh, [
    "python -m pytest tests\\ -q",
    "Copy-Item tests\\fixtures\\a.json $env:TEMP",
    "Get-Content tests\\test_engine.py",
  ], 0);
  const n = project();
  expectAll(n, bash, ["ls src && touch notas.txt", "rm -rf /tmp/build/src"], 0);
});

test("escritas em tests/ por shell continuam bloqueadas com a trava", () => {
  const p = project({ spec: true, lock: true });
  const abs = join(p, "tests", "test_engine.py").replace(/\\/g, "/");
  expectAll(p, bash, [
    "echo 'def test_x(): pass' >> tests/test_engine.py",
    "cat novo.py | tee ./tests/test_engine.py",
    `echo x > ${abs}`,
    "cd tests && echo x > test_engine.py",
    "T=tests; echo x > $T/test_engine.py",
    "sed -E -i 's/a/b/' tests/test_engine.py",
    "sed --in-place 's/a/b/' tests/test_engine.py",
    "perl -pi -e 's/a/b/' tests/test_engine.py",
    "git checkout .",
    "git stash",
    "git apply fix.patch",
    "git reset --hard",
    "patch -p1 < fix.patch",
    "dd if=a of=tests/test_engine.py",
    "install -m644 a tests/test_engine.py",
    "ruff check --fix tests/",
    "npx prettier --write tests/",
    "black .",
    "find tests -name '*.py' -delete",
    "ls tests/*.py | xargs rm",
    "python - <<'EOF'\nopen('tests/test_engine.py','w').write('x')\nEOF",
    "py -c \"open('tests/test_engine.py','w').write('x')\"",
    "node --eval \"require('fs').writeFileSync('tests/a.js','x')\"",
    "bash -c 'echo x > tests/test_engine.py'",
  ], 2);
  expectAll(p, pwsh, [
    "ni tests\\test_b.py",
    "del tests\\test_engine.py",
    "'x' | sc tests\\test_engine.py",
    "[IO.File]::WriteAllText('tests\\test_engine.py','x')",
    "Get-ChildItem tests | Remove-Item",
    "$T = 'tests'; Remove-Item $T\\test_engine.py",
  ], 2);
});

test("não confunde diretórios com prefixo parecido", () => {
  const p = project({ spec: true, lock: true });
  assert.equal(write(p, join(p, "tests_old", "x.py")).code, 0);
  assert.equal(write(p, join(p, "src", "tests", "helper.py")).code, 0);
});

test("acha a raiz mesmo com o diretório corrente numa subpasta", () => {
  const p = project();
  assert.equal(write(join(p, "src"), join(p, "src", "a.py")).code, 2);
  assert.equal(bash(join(p, "src"), "echo x > a.py").code, 2);
  const l = project({ spec: true, lock: true });
  assert.equal(bash(join(l, "tests"), "echo x > test_a.py").code, 2);
  assert.equal(bash(join(l, "tests"), "cat test_a.py").code, 0);
});

test("protege também o worktree em que o agente trabalha", () => {
  const p = project({ spec: true, lock: true });
  const wt = join(p, ".claude", "worktrees", "x");
  mkdirSync(join(wt, "tests"), { recursive: true });
  writeFileSync(join(wt, ".git"), "gitdir: ../../../.git/worktrees/x");
  assert.equal(write(wt, join(wt, "tests", "test_a.py")).code, 2);
  assert.equal(bash(wt, "echo x > tests/test_a.py").code, 2);
  assert.equal(write(wt, join(wt, "src", "a.py")).code, 0);
});

test("usa CLAUDE_PROJECT_DIR quando o diretório corrente está fora do projeto", () => {
  const p = project({ spec: true, lock: true });
  const fora = mkdtempSync(join(tmpdir(), "fora-"));
  const r = run(fora, "Write", { file_path: join(p, "tests", "a.py") }, { CLAUDE_PROJECT_DIR: p });
  assert.equal(r.code, 2);
});

test("respeita diretórios configurados em .andaime/config.json", () => {
  const p = project({ lock: true, spec: true, config: { src: "app", tests: "spec" } });
  assert.equal(write(p, join(p, "spec", "engine.test.ts")).code, 2);
  assert.equal(write(p, join(p, "tests", "x.py")).code, 0);
  const q = project({ lock: true, spec: true, config: { tests: ["./spec/", "e2e"] } });
  assert.equal(write(q, join(q, "spec", "x.ts")).code, 2);
  assert.equal(write(q, join(q, "e2e", "x.ts")).code, 2);
});

test("config inválido falha fechado, mas deixa leituras passarem", () => {
  for (const config of ["{json quebrado", { tests: null }, { tests: [1] }, { src: "../fora" }, { tests: "/abs" }, { src: [] }]) {
    const p = project({ spec: true, config });
    const r = write(p, join(p, "README.md"));
    assert.equal(r.code, 2, `config ${JSON.stringify(config)}`);
    assert.match(r.err, /config\.json inválido/);
    assert.equal(bash(p, "pytest -q").code, 0);
    assert.equal(bash(p, "echo x > notas.txt").code, 2);
  }
});

test("maiúsculas e minúsculas nos caminhos", { skip: !CASE_INSENSITIVE && "sistema de arquivos diferencia maiúsculas" }, () => {
  const p = project({ spec: true, lock: true });
  assert.equal(write(p, join(p, "Tests", "test_a.py")).code, 2);
  assert.equal(pwsh(p, "Set-Content -Path TESTS\\x.py -Value x").code, 2);
});

test("entrada inválida não bloqueia", () => {
  const r = spawnSync(process.execPath, [HOOK], { input: "não é json", encoding: "utf8" });
  assert.equal(r.status, 0);
});
