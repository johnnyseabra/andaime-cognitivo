// Testes do hook: node --test plugin/hooks/
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const HOOK = fileURLToPath(new URL("./andaime-gate.mjs", import.meta.url));

function project({ gates = true, spec = false, lock = false, config } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "andaime-"));
  if (gates) mkdirSync(join(dir, ".andaime"));
  if (spec) writeFileSync(join(dir, ".andaime", "spec-aprovada"), "ok");
  if (lock) writeFileSync(join(dir, ".andaime", "testes-travados"), "ok");
  if (config) writeFileSync(join(dir, ".andaime", "config.json"), JSON.stringify(config));
  return dir;
}

function run(cwd, tool_name, tool_input) {
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ cwd, tool_name, tool_input }),
    encoding: "utf8",
  });
  return { code: r.status, err: r.stderr };
}

const write = (cwd, file_path) => run(cwd, "Write", { file_path, content: "x" });
const bash = (cwd, command) => run(cwd, "Bash", { command });
const pwsh = (cwd, command) => run(cwd, "PowerShell", { command });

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
  assert.equal(bash(p, 'echo ok > .andaime/testes-travados').code, 2);
  assert.equal(pwsh(p, "New-Item .andaime\\spec-aprovada").code, 2);
  assert.equal(bash(p, "rm .andaime/testes-travados").code, 2);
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
  assert.equal(bash(p, "pytest tests/ -q").code, 0);
  assert.equal(bash(p, "cat tests/test_engine.py").code, 0);
  assert.equal(bash(p, "ls .andaime").code, 0);
  assert.equal(bash(p, "git diff -- tests/").code, 0);
  assert.equal(bash(p, "pytest tests/ -q 2>&1 | tail -5").code, 0);
  assert.equal(bash(p, "pytest tests/ > resultado.txt").code, 0);
  assert.equal(pwsh(p, "python -m pytest tests\\ -q").code, 0);
});

test("redirecionamento para tests/ continua bloqueado com a trava", () => {
  const p = project({ spec: true, lock: true });
  assert.equal(bash(p, "echo 'def test_x(): pass' >> tests/test_engine.py").code, 2);
  assert.equal(bash(p, "cat novo.py | tee ./tests/test_engine.py").code, 2);
});

test("não confunde diretórios com prefixo parecido", () => {
  const p = project({ spec: true, lock: true });
  assert.equal(write(p, join(p, "tests_old", "x.py")).code, 0);
  assert.equal(write(p, join(p, "src", "tests", "helper.py")).code, 0);
});

test("respeita diretórios configurados em .andaime/config.json", () => {
  const p = project({ lock: true, spec: true, config: { src: "app", tests: "spec" } });
  assert.equal(write(p, join(p, "spec", "engine.test.ts")).code, 2);
  assert.equal(write(p, join(p, "tests", "x.py")).code, 0);
});

test("entrada inválida não bloqueia", () => {
  const r = spawnSync(process.execPath, [HOOK], { input: "não é json", encoding: "utf8" });
  assert.equal(r.status, 0);
});
