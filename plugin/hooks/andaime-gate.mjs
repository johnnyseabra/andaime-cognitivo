#!/usr/bin/env node
// Gate do andaime cognitivo (hook PreToolUse do Claude Code).
//
// Só age em projetos que têm a pasta `.andaime/` (opt-in). Regras:
//   1. Arquivos em `.andaime/` são registros de aprovação humana: o agente não escreve neles.
//   2. Sem `.andaime/spec-aprovada`, o agente não escreve em `src/` nem em `tests/`.
//   3. Com `.andaime/testes-travados`, o agente não edita `tests/`.
//
// Os diretórios podem ser trocados em `.andaime/config.json`: {"src": "app", "tests": "spec"}.
// Bloqueio = exit 2 com o motivo no stderr (o Claude Code devolve o texto ao agente).
//
// Limite conhecido: para Bash/PowerShell a verificação é heurística (procura comandos
// de escrita que citem os caminhos protegidos). A garantia forte continua sendo a revisão
// humana e a CI; este hook pega o desvio comum, não um ataque deliberado.

import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

const GATE_DIR = ".andaime";
const SPEC_OK = "spec-aprovada";
const TESTS_LOCK = "testes-travados";

const FILE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);
const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);

// Comandos que escrevem, movem ou apagam arquivos (bash e PowerShell). O redirecionamento
// (`>`, `>>`, `tee`) é tratado à parte: só conta quando o destino é o diretório protegido,
// para não bloquear `pytest tests/ 2>&1` ou `pytest tests/ > saida.txt`.
const WRITE_VERBS =
  String.raw`(\bsed\s+-i|\bperl\s+-i|\bcp\b|\bmv\b|\brm\b|\bmkdir\b|\btouch\b|\btruncate\b|\bln\b|\bgit\s+(checkout|restore|rm|mv)\b|\bSet-Content\b|\bAdd-Content\b|\bOut-File\b|\bNew-Item\b|\bRemove-Item\b|\bMove-Item\b|\bCopy-Item\b|\bClear-Content\b|\bRename-Item\b|\bpython[0-9.]*\s+-c\b|\bnode\s+-e\b)`;

function deny(reason) {
  process.stderr.write(`[andaime-gate] BLOQUEADO: ${reason}\n`);
  process.exit(2);
}

function loadConfig(root) {
  const defaults = { src: "src", tests: "tests" };
  const file = resolve(root, GATE_DIR, "config.json");
  if (!existsSync(file)) return defaults;
  try {
    return { ...defaults, ...JSON.parse(readFileSync(file, "utf8")) };
  } catch {
    return defaults;
  }
}

function toRel(root, p) {
  const abs = isAbsolute(p) ? p : resolve(root, p);
  return relative(root, abs).split(sep).join("/");
}

function under(rel, dir) {
  const d = dir.replace(/\\/g, "/").replace(/\/+$/, "");
  return rel === d || rel.startsWith(d + "/");
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function shellTouches(cmd, dir) {
  const d = escapeRe(dir.replace(/\/+$/, "")).replace(/\//g, "[\\\\/]");
  // Redirecionamento cujo destino está no diretório: `> tests/x`, `>> ./tests/x`, `tee -a tests/x`.
  const redirect = new RegExp(String.raw`(\d?>>?|\btee(\s+-a)?)\s*["']?(\.[\\/])?${d}([\\/]|["'\s;|&)]|$)`);
  if (redirect.test(cmd)) return true;
  // Verbo de escrita + o diretório citado em algum lugar do comando.
  const mentions = new RegExp(String.raw`(^|[\s"'=(/\\])(\.[\\/])?${d}([\\/]|["'\s;|&)]|$)`);
  return new RegExp(WRITE_VERBS).test(cmd) && mentions.test(cmd);
}

function main(raw) {
  let input;
  try {
    input = JSON.parse(raw || "{}");
  } catch {
    process.exit(0); // entrada ilegível: não bloqueia
  }

  const root = input.cwd || process.cwd();
  if (!existsSync(resolve(root, GATE_DIR))) process.exit(0); // gates desligados

  const cfg = loadConfig(root);
  const specOk = existsSync(resolve(root, GATE_DIR, SPEC_OK));
  const testsLocked = existsSync(resolve(root, GATE_DIR, TESTS_LOCK));
  const tool = input.tool_name || "";
  const ti = input.tool_input || {};

  const msgGate = "aprovações em .andaime/ são registradas pelo humano, não pelo agente. Peça ao humano para revisar e registrar.";
  const msgSpec = `a spec ainda não foi aprovada (falta .andaime/${SPEC_OK}). Termine a fase 1/2 e peça ao humano para revisar o BDD e os diagramas.`;
  const msgLock = `os testes estão travados (.andaime/${TESTS_LOCK}). Na fase GREEN não se edita teste: se um teste parece errado, pare e explique ao humano.`;

  if (FILE_TOOLS.has(tool)) {
    const target = ti.file_path || ti.notebook_path;
    if (!target) process.exit(0);
    const rel = toRel(root, target);
    if (under(rel, GATE_DIR)) deny(msgGate);
    const inSrc = under(rel, cfg.src);
    const inTests = under(rel, cfg.tests);
    if ((inSrc || inTests) && !specOk) deny(msgSpec);
    if (inTests && testsLocked) deny(msgLock);
    process.exit(0);
  }

  if (SHELL_TOOLS.has(tool)) {
    const cmd = String(ti.command || "");
    if (shellTouches(cmd, GATE_DIR)) deny(msgGate);
    const touchesSrc = shellTouches(cmd, cfg.src);
    const touchesTests = shellTouches(cmd, cfg.tests);
    if ((touchesSrc || touchesTests) && !specOk) deny(msgSpec);
    if (touchesTests && testsLocked) deny(msgLock);
    process.exit(0);
  }

  process.exit(0);
}

let data = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (data += c));
process.stdin.on("end", () => main(data));
