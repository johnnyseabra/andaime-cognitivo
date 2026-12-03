#!/usr/bin/env node
// Gate do andaime cognitivo (hook PreToolUse do Claude Code).
//
// Só age em projetos que têm a pasta `.andaime/` (opt-in). Regras:
//   1. Arquivos em `.andaime/` são registros de aprovação humana: o agente não escreve neles.
//   2. Sem `.andaime/spec-aprovada`, o agente não escreve em `src/` nem em `tests/`.
//   3. Com `.andaime/spec-aprovada`, o BDD (`bdd/`) e os diagramas (`diagram-as-code/`) ficam
//      congelados: mudar a spec exige que o humano retire a aprovação.
//   4. Com `.andaime/testes-travados`, o agente não edita `tests/`.
//
// Os diretórios podem ser trocados em `.andaime/config.json`, com um texto ou uma lista:
//   {"src": "app", "tests": ["spec", "e2e"], "spec": "features", "diagrams": "docs/diagramas"}
// `spec` e `diagrams` aceitam lista vazia para desligar o congelamento.
//
// Bloqueio = exit 2 com o motivo no stderr (o Claude Code devolve o texto ao agente).
// O gate falha fechado: com `.andaime/` presente, config inválido ou erro interno bloqueiam.
//
// A raiz do projeto é a pasta mais próxima, subindo a partir do diretório corrente, que tem
// `.andaime/` (o agente pode ter feito `cd src`). Se não achar, tenta CLAUDE_PROJECT_DIR.
//
// Limite conhecido: para Bash/PowerShell a verificação é uma análise aproximada do comando
// (segmentos, redirecionamentos, verbos de escrita, `cd`, git, formatadores e código inline).
// Ela não enxerga o que um script em arquivo faz (`python gera.py`) nem caminhos montados em
// tempo de execução. A garantia forte continua sendo a revisão humana e a CI.

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";

const GATE_DIR = ".andaime";
const SPEC_OK = "spec-aprovada";
const TESTS_LOCK = "testes-travados";
const DEFAULTS = { src: ["src"], tests: ["tests"], spec: ["bdd"], diagrams: ["diagram-as-code"] };
const CASE_INSENSITIVE = process.platform === "win32" || process.platform === "darwin";

const FILE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);
const SHELL_TOOLS = new Set(["Bash", "PowerShell"]);

const MSG = {
  gate: "aprovações em .andaime/ são registradas pelo humano, não pelo agente. Peça ao humano para revisar e registrar.",
  spec: `a spec ainda não foi aprovada (falta .andaime/${SPEC_OK}). Termine as fases 1 e 2 (BDD e diagramas) e peça ao humano para revisá-las e registrar a aprovação.`,
  frozen: `a spec já foi aprovada (.andaime/${SPEC_OK}): o BDD e os diagramas estão congelados. Se a spec precisa mudar, pare e explique ao humano; ele retira a aprovação e vocês voltam à fase 1 ou 2.`,
  lock: `os testes estão travados (.andaime/${TESTS_LOCK}). Na fase GREEN não se edita teste: se um teste parece errado, pare e explique ao humano.`,
};

function deny(reason) {
  process.stderr.write(`[andaime-gate] BLOQUEADO: ${reason}\n`);
  process.exit(2);
}

// ---------------------------------------------------------------- caminhos

function findUp(start, name) {
  if (!start) return null;
  let d = resolve(start);
  for (;;) {
    if (existsSync(join(d, name))) return d;
    const up = dirname(d);
    if (up === d) return null;
    d = up;
  }
}

function norm(p) {
  const s = resolve(p).replace(/\\/g, "/").replace(/\/+$/, "");
  return CASE_INSENSITIVE ? s.toLowerCase() : s;
}

function isUnder(t, p) {
  return t === p || t.startsWith(p + "/");
}

// ---------------------------------------------------------------- config

function parseDirs(key, value, allowEmpty) {
  const list = typeof value === "string" ? [value] : value;
  if (!Array.isArray(list) || (!allowEmpty && list.length === 0)) {
    throw new Error(`"${key}" deve ser um texto ou uma lista de textos`);
  }
  return list.map((v) => {
    if (typeof v !== "string") throw new Error(`"${key}" deve conter só textos`);
    const s = v.trim().replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/\/+$/, "");
    if (!s || s === "." || s.startsWith("/") || /^[a-zA-Z]:/.test(s) || s.split("/").includes("..")) {
      throw new Error(`"${key}": caminho inválido "${v}" (use um caminho relativo à raiz do projeto)`);
    }
    return s;
  });
}

function loadConfig(root) {
  const file = join(root, GATE_DIR, "config.json");
  if (!existsSync(file)) return DEFAULTS;
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`JSON inválido (${e.message})`);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("o arquivo deve conter um objeto JSON");
  const cfg = {};
  for (const key of Object.keys(DEFAULTS)) {
    cfg[key] = key in raw ? parseDirs(key, raw[key], key === "spec" || key === "diagrams") : DEFAULTS[key];
  }
  return cfg;
}

// ---------------------------------------------------------------- análise de shell

// Quebra o comando em segmentos (separados por ; && || | & ( ) e quebras de linha), com as
// palavras sem aspas, os destinos de redirecionamento de saída e o corpo de heredocs.
function lex(cmd) {
  const segs = [];
  const pending = [];
  let seg = { words: [], redirects: [], heredoc: "", piped: false };
  let word = null;
  let mode = null; // "redir" | "skip" | "heredoc" | "heredoc-strip"
  let nextPiped = false;

  const endWord = () => {
    if (word === null) return;
    if (mode === "redir") seg.redirects.push(word);
    else if (mode === "heredoc" || mode === "heredoc-strip") pending.push({ delim: word, strip: mode === "heredoc-strip", seg });
    else if (mode !== "skip") seg.words.push(word);
    word = null;
    mode = null;
  };
  const endSeg = (piped = false) => {
    endWord();
    mode = null;
    if (seg.words.length || seg.redirects.length) segs.push(seg);
    seg = { words: [], redirects: [], heredoc: "", piped: nextPiped };
    nextPiped = false;
    if (piped) seg.piped = true;
  };
  const consumeHeredocs = (start) => {
    let pos = start;
    while (pending.length) {
      const h = pending.shift();
      const body = [];
      while (pos < cmd.length) {
        let nl = cmd.indexOf("\n", pos);
        if (nl < 0) nl = cmd.length;
        const line = cmd.slice(pos, nl).replace(/\r$/, "");
        pos = nl + 1;
        if ((h.strip ? line.replace(/^\t+/, "") : line) === h.delim) break;
        body.push(line);
      }
      h.seg.heredoc += body.join("\n") + "\n";
    }
    return pos;
  };

  const n = cmd.length;
  for (let i = 0; i < n; i++) {
    const c = cmd[i];
    if (c === "'") {
      const j = cmd.indexOf("'", i + 1);
      const end = j < 0 ? n : j;
      word = (word ?? "") + cmd.slice(i + 1, end);
      i = end;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < n && cmd[j] !== '"') {
        if ((cmd[j] === "\\" || cmd[j] === "`") && cmd[j + 1] === '"') j++;
        j++;
      }
      word = (word ?? "") + cmd.slice(i + 1, j).replace(/[\\`]"/g, '"');
      i = j;
      continue;
    }
    if (c === "\n") {
      endSeg();
      if (pending.length) i = consumeHeredocs(i + 1) - 1;
      continue;
    }
    if ((c === "\\" || c === "`") && (cmd[i + 1] === "\n" || (cmd[i + 1] === "\r" && cmd[i + 2] === "\n"))) {
      i += cmd[i + 1] === "\r" ? 2 : 1; // continuação de linha
      continue;
    }
    if (c === "$" && cmd[i + 1] === "{") {
      const j = cmd.indexOf("}", i);
      const end = j < 0 ? n - 1 : j;
      word = (word ?? "") + cmd.slice(i, end + 1);
      i = end;
      continue;
    }
    if (c === "#" && word === null) {
      const j = cmd.indexOf("\n", i);
      i = (j < 0 ? n : j) - 1; // comentário até o fim da linha
      continue;
    }
    if (c === ";" || c === "(" || c === ")" || ((c === "{" || c === "}") && word === null)) {
      endSeg();
      continue;
    }
    if (c === "|") {
      if (cmd[i + 1] === "|") {
        i++;
        endSeg();
      } else {
        endSeg(true);
      }
      continue;
    }
    if (c === "&") {
      if (cmd[i + 1] === "&") {
        i++;
        endSeg();
        continue;
      }
      if (cmd[i + 1] === ">") {
        endWord();
        i++;
        if (cmd[i + 1] === ">") i++;
        mode = "redir";
        continue;
      }
      endSeg();
      continue;
    }
    if (c === ">") {
      if (word !== null && /^(\d+|\*)$/.test(word)) word = null;
      else endWord();
      if (cmd[i + 1] === ">" || cmd[i + 1] === "|") i++;
      if (cmd[i + 1] === "&") {
        i++;
        let j = i + 1;
        while (j < n && /[\d-]/.test(cmd[j])) j++;
        if (j > i + 1) {
          i = j - 1; // duplicação de descritor: 2>&1
          continue;
        }
      }
      mode = "redir";
      continue;
    }
    if (c === "<") {
      if (word !== null && /^\d+$/.test(word)) word = null;
      else endWord();
      if (cmd[i + 1] === "<") {
        if (cmd[i + 2] === "<") {
          i += 2;
          mode = "skip"; // here-string
          continue;
        }
        i++;
        let strip = false;
        if (cmd[i + 1] === "-") {
          i++;
          strip = true;
        }
        mode = strip ? "heredoc-strip" : "heredoc";
        continue;
      }
      if (cmd[i + 1] === "(") continue; // substituição de processo
      mode = "skip"; // entrada: só leitura
      continue;
    }
    if (c === " " || c === "\t" || c === "\r") {
      endWord();
      continue;
    }
    word = (word ?? "") + c;
  }
  endSeg();
  return segs;
}

function cmdName(s) {
  return s
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    .toLowerCase()
    .replace(/\.(exe|cmd|bat|ps1)$/, "");
}

const isOption = (a) => /^--?[A-Za-z]/.test(a);
const positional = (args) => args.filter((a) => !isOption(a));

function optValue(args, names) {
  const lower = names.map((x) => x.toLowerCase());
  for (let i = 0; i < args.length; i++) {
    const a = args[i].toLowerCase();
    for (const nm of lower) {
      if (a === nm && i + 1 < args.length) return args[i + 1];
      if (a.startsWith(nm + "=") || a.startsWith(nm + ":")) return args[i].slice(nm.length + 1);
    }
  }
  return null;
}

const WRAPPERS = new Set(["sudo", "command", "builtin", "exec", "nohup", "time", "env", "nice"]);
const CD = new Set(["cd", "pushd", "chdir", "set-location", "sl"]);
const DELETE = new Set(["rm", "rmdir", "rd", "unlink", "del", "erase", "remove-item", "ri", "shred"]);
const CREATE = new Set([
  "touch", "mkdir", "md", "truncate", "tee", "new-item", "ni", "set-content", "sc",
  "add-content", "ac", "out-file", "clear-content", "clc",
]);
const MOVE = new Set(["mv", "move", "move-item", "mi", "rename-item", "ren", "rni"]);
const COPY = new Set(["cp", "copy", "copy-item", "cpi", "install", "ln", "rsync"]);
const SHELLS = new Set(["bash", "sh", "zsh", "dash", "ksh"]);
const PWSH = new Set(["pwsh", "powershell"]);
const INTERPRETERS = /^(python[0-9.]*|py|node|deno|bun|perl|ruby|php)$/;
const INLINE_FLAGS = new Set(["-c", "-e", "-E", "--eval", "-p", "--print", "-r"]);

// Escritas em código inline (python -c, node -e, heredoc, [IO.File]::...).
const CODE_WRITES =
  /(\bopen\s*\([^)]*["'][rbt+]*[wax][rbt+]*["']|\bwrite\w*\s*\(|\bappend\w*\s*\(|\bunlink\w*|\bremove\w*\s*\(|\brmtree|\brmdir\w*|\brm(Sync)?\s*\(|\bmkdir\w*|\brename\w*\s*\(|\breplace\s*\(|\bcopy\w*\s*\(|\bmove\w*\s*\(|\btruncate|\btouch\s*\(|\bos\.system|\bsubprocess|\bexecSync|\bspawnSync|\bSet-Content|\bOut-File|\bdelete\s*\()/i;

function isFixer(name, args) {
  const has = (...f) => args.some((a) => f.includes(a));
  if (has("--check", "--diff", "--dry-run")) return false;
  if (args.some((a) => /^--(fix|fix-only|write|in-place|apply|autocorrect(-all)?)(=|$)/.test(a))) return true;
  if (name === "black" || name === "isort") return true;
  if (name === "ruff" && args[0] === "format") return true;
  if (["prettier", "gofmt", "goimports"].includes(name) && has("-w")) return true;
  if (["yapf", "autopep8", "clang-format"].includes(name) && has("-i")) return true;
  if (name === "rubocop" && has("-a", "-A")) return true;
  return false;
}

function expand(t, ctx) {
  let s = t.replace(/^~(?=$|[\\/])/, homedir());
  s = s.replace(/\$\{(\w+)\}|\$(?:env:)?(\w+)/gi, (m, a, b) => {
    const k = a || b;
    if (/^pwd$/i.test(k) && ctx.cwd) return ctx.cwd;
    if (/^(home|userprofile)$/i.test(k)) return homedir();
    if (k === "CLAUDE_PROJECT_DIR" && process.env.CLAUDE_PROJECT_DIR) return process.env.CLAUDE_PROJECT_DIR;
    if (Object.prototype.hasOwnProperty.call(ctx.vars, k)) return ctx.vars[k];
    return m;
  });
  if (/[$`]/.test(s) || s === "") return null; // não dá para resolver
  if (process.platform === "win32") s = s.replace(/^\/(?:mnt\/|cygdrive\/)?([a-zA-Z])(?=\/|$)/, "$1:");
  if (!isAbsolute(s) && !ctx.cwd) return null;
  return resolve(ctx.cwd || "", s);
}

// Devolve a lista de alvos de escrita do comando:
//   {type: "path", abs, ancestor, codeOnly}  escreve em abs (ancestor: apagar/mover abs afeta o que há dentro)
//   {type: "whole", base}                    reescreve a árvore de trabalho (git stash, patch…)
//   {type: "code", text, cwd}                código inline que escreve arquivos
function collectTargets(cmd, ctx, depth = 0) {
  const targets = [];
  if (depth > 3) return targets;
  const segs = lex(cmd);
  let prev = null;

  const addPath = (p, ancestor = false, codeOnly = false, c = ctx) => {
    const abs = expand(p, c);
    if (abs) targets.push({ type: "path", abs, ancestor, codeOnly });
  };
  const whole = (c = ctx) => targets.push({ type: "whole", base: c.cwd || ctx.root });

  if (/\[(System\.)?IO\.(File|Directory|FileInfo|DirectoryInfo)\]/i.test(cmd)) {
    targets.push({ type: "code", text: cmd, cwd: ctx.cwd });
  }

  const analyze = (seg, words) => {
    // Atribuições: `T=tests` (bash) e `$T = "tests"` (PowerShell).
    let w = words.slice();
    if (w.length === 3 && /^\$\w+$/.test(w[0]) && w[1] === "=") {
      ctx.vars[w[0].slice(1)] = w[2];
      return;
    }
    for (;;) {
      while (w.length && /^[A-Za-z_]\w*=/.test(w[0])) {
        const k = w[0].indexOf("=");
        ctx.vars[w[0].slice(0, k)] = w[0].slice(k + 1);
        w.shift();
      }
      if (w.length && WRAPPERS.has(cmdName(w[0]))) {
        w.shift();
        while (w.length && isOption(w[0])) w.shift();
        continue;
      }
      break;
    }
    if (!w.length) return;

    let name = cmdName(w[0]);
    let args = w.slice(1);
    if (/^(npx|bunx|pnpx)$/.test(name)) {
      while (args.length && isOption(args[0])) args.shift();
      if (!args.length) return;
      name = cmdName(args[0]);
      args = args.slice(1);
    }
    if (/^(uv|poetry|pipenv|pdm|hatch)$/.test(name) && args[0] === "run" && args[1]) {
      name = cmdName(args[1]);
      args = args.slice(2);
    }
    if (/^(python[0-9.]*|py)$/.test(name) && args[0] === "-m" && args[1]) {
      name = cmdName(args[1]);
      args = args.slice(2);
    }

    if (CD.has(name)) {
      const dest = optValue(args, ["-Path", "-LiteralPath"]) ?? positional(args)[0];
      if (!dest) ctx.cwd = homedir();
      else if (dest !== "-") ctx.cwd = expand(dest, ctx);
      return;
    }
    if (name === "xargs") {
      let i = 0;
      while (i < args.length && isOption(args[i])) i += /^-[nILPdsE]$/.test(args[i]) ? 2 : 1;
      const inner = args.slice(i);
      if (inner.length) analyze({ ...seg, words: inner }, inner);
      return;
    }
    if (DELETE.has(name) || CREATE.has(name) || MOVE.has(name) || COPY.has(name)) {
      let pos = positional(args);
      // `ls tests | xargs rm`, `Get-ChildItem tests | Remove-Item`: o alvo vem do segmento anterior.
      if (!pos.length && seg.piped && prev) pos = positional(prev.words.slice(1));
      if (DELETE.has(name)) pos.forEach((p) => addPath(p, true));
      else if (CREATE.has(name)) pos.forEach((p) => addPath(p));
      else if (MOVE.has(name)) {
        const dest = optValue(args, ["-Destination", "-t", "--target-directory"]) ?? (pos.length > 1 ? pos[pos.length - 1] : null);
        pos.forEach((p) => addPath(p, p !== dest));
      } else {
        const dest = optValue(args, ["-Destination", "-t", "--target-directory"]) ?? (pos.length > 1 ? pos[pos.length - 1] : null);
        if (dest) addPath(dest);
      }
      return;
    }
    if (name === "sed") {
      if (args.some((a) => /^-[a-zA-Z]*i/.test(a) || a.startsWith("--in-place"))) positional(args).forEach((p) => addPath(p));
      return;
    }
    if (name === "perl" && args.some((a) => /^-[a-zA-Z0-9]*i/.test(a))) {
      positional(args).forEach((p) => addPath(p));
      return;
    }
    if (name === "dd") {
      args.filter((a) => a.startsWith("of=")).forEach((a) => addPath(a.slice(3)));
      return;
    }
    if (/^(curl|wget|invoke-webrequest|iwr|invoke-restmethod|irm)$/.test(name)) {
      const out = optValue(args, ["-o", "--output", "--output-document", "-OutFile"]);
      if (out) addPath(out);
      return;
    }
    if (name === "find") {
      if (args.some((a) => /^-(delete|exec|execdir|ok|okdir)$/.test(a))) {
        const starts = [];
        for (const a of args) {
          if (a.startsWith("-") || a === "(" || a === "!") break;
          starts.push(a);
        }
        (starts.length ? starts : ["."]).forEach((p) => addPath(p, true));
      }
      return;
    }
    if (name === "patch") {
      if (!args.includes("--dry-run")) {
        const pos = positional(args);
        if (pos.length) addPath(pos[0]);
        else whole();
      }
      return;
    }
    if (name === "git") {
      let i = 0;
      const gctx = { ...ctx };
      while (i < args.length && args[i].startsWith("-")) {
        if (args[i] === "-C") {
          gctx.cwd = expand(args[i + 1] || "", ctx);
          i += 2;
        } else if (args[i] === "-c") i += 2;
        else i++;
      }
      const sub = args[i];
      const rest = args.slice(i + 1);
      if (sub === "rm" || sub === "mv") {
        positional(rest).forEach((p) => addPath(p, true, false, gctx));
      } else if (sub === "checkout" || sub === "restore") {
        if (sub === "restore" && rest.includes("--staged") && !rest.includes("--worktree") && !rest.includes("-W")) return;
        const dd = rest.indexOf("--");
        const paths = dd >= 0 ? rest.slice(dd + 1) : positional(rest);
        for (const p of paths) {
          if (p === "." || p === ":/" || p === "*") whole(gctx);
          else addPath(p, true, false, gctx);
        }
      } else if (sub === "stash") {
        const s2 = rest.find((a) => !a.startsWith("-"));
        if (!s2 || ["push", "save", "pop", "apply"].includes(s2)) whole(gctx);
      } else if (sub === "reset") {
        if (rest.some((a) => ["--hard", "--merge", "--keep"].includes(a))) whole(gctx);
      } else if (sub === "clean") {
        const force = rest.some((a) => /^-[a-zA-Z]*f/.test(a) || a === "--force");
        const dry = rest.some((a) => /^-[a-zA-Z]*n/.test(a) || a === "--dry-run");
        if (force && !dry) {
          const dd = rest.indexOf("--");
          const paths = dd >= 0 ? rest.slice(dd + 1) : positional(rest);
          if (paths.length) paths.forEach((p) => addPath(p, true, false, gctx));
          else whole(gctx);
        }
      } else if (sub === "apply") {
        if (!rest.some((a) => ["--check", "--stat", "--numstat", "--summary", "--cached"].includes(a))) whole(gctx);
      } else if (["am", "cherry-pick", "revert"].includes(sub)) {
        whole(gctx);
      }
      return;
    }
    if (SHELLS.has(name)) {
      const k = args.findIndex((a) => /^-[a-z]*c$/.test(a));
      if (k >= 0 && args[k + 1]) targets.push(...collectTargets(args[k + 1], ctx, depth + 1));
      return;
    }
    if (PWSH.has(name)) {
      const k = args.findIndex((a) => /^-(c|com\w*)$/i.test(a));
      if (k >= 0) targets.push(...collectTargets(args.slice(k + 1).join(" "), ctx, depth + 1));
      return;
    }
    if (name === "cmd") {
      const k = args.findIndex((a) => /^\/[ck]$/i.test(a));
      if (k >= 0) targets.push(...collectTargets(args.slice(k + 1).join(" "), ctx, depth + 1));
      return;
    }
    if (name === "eval" || name === "iex" || name === "invoke-expression") {
      targets.push(...collectTargets(args.join(" "), ctx, depth + 1));
      return;
    }
    if (INTERPRETERS.test(name)) {
      const k = args.findIndex((a) => INLINE_FLAGS.has(a));
      let text = k >= 0 ? args.slice(k + 1).join(" ") : "";
      if (seg.heredoc) text += "\n" + seg.heredoc;
      if (text) targets.push({ type: "code", text, cwd: ctx.cwd });
      return;
    }
    if (isFixer(name, args)) {
      const pos = positional(args).filter((a) => !(name === "ruff" && (a === "check" || a === "format")));
      (pos.length ? pos : ["."]).forEach((p) => addPath(p, true, true));
    }
  };

  for (const seg of segs) {
    for (const r of seg.redirects) addPath(r);
    analyze(seg, seg.words);
    prev = seg;
  }
  return targets;
}

// ---------------------------------------------------------------- classificação

function mentionRe(dir) {
  const d = dir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\//g, "[\\\\/]");
  return new RegExp(String.raw`(^|[^\w.-])(\.[\\/])?${d}(?=[\\/'"\s,)]|$)`, CASE_INSENSITIVE ? "i" : "");
}

function classify(targets, prot) {
  const hit = new Set();
  for (const t of targets) {
    for (const p of prot) {
      if (t.type === "path") {
        const a = norm(t.abs);
        const ancestor = t.ancestor && (!t.codeOnly || p.kind === "src" || p.kind === "tests");
        if (isUnder(a, p.abs) || (ancestor && isUnder(p.abs, a))) hit.add(p.kind);
      } else if (t.type === "whole") {
        if (p.kind !== "src" && p.kind !== "tests") continue;
        const b = norm(t.base);
        if (isUnder(p.abs, b) || isUnder(b, p.abs)) hit.add(p.kind);
      } else if (t.type === "code" && CODE_WRITES.test(t.text)) {
        if (mentionRe(p.rel).test(t.text)) hit.add(p.kind);
        else if (t.cwd && isUnder(norm(t.cwd), p.abs)) hit.add(p.kind);
      }
    }
  }
  return hit;
}

// ---------------------------------------------------------------- main

function main(raw) {
  let input;
  try {
    input = JSON.parse(raw || "{}");
  } catch {
    process.exit(0); // entrada ilegível: não dá para saber o projeto
  }

  const cwd = input.cwd || process.cwd();
  const root = findUp(cwd, GATE_DIR) || findUp(process.env.CLAUDE_PROJECT_DIR, GATE_DIR);
  if (!root) process.exit(0); // gates desligados

  const tool = input.tool_name || "";
  if (!FILE_TOOLS.has(tool) && !SHELL_TOOLS.has(tool)) process.exit(0);
  const ti = input.tool_input || {};

  try {
    let cfg = null;
    let cfgError = null;
    try {
      cfg = loadConfig(root);
    } catch (e) {
      cfgError = `.andaime/config.json inválido: ${e.message}. Peça ao humano para corrigir o arquivo; até lá, nenhuma escrita é liberada.`;
    }

    let targets;
    if (FILE_TOOLS.has(tool)) {
      const target = ti.file_path || ti.notebook_path;
      if (!target) process.exit(0);
      targets = [{ type: "path", abs: resolve(cwd, target), ancestor: false, codeOnly: false }];
    } else {
      targets = collectTargets(String(ti.command || ""), { cwd: resolve(cwd), root, vars: {} });
    }

    if (cfgError) {
      if (targets.length) deny(cfgError);
      process.exit(0);
    }

    // A raiz do gate e, se for outra, a raiz do worktree em que o agente está trabalhando
    // (ex.: .claude/worktrees/x, onde `.andaime/` não existe por estar no .gitignore).
    // Um repositório acima da raiz do gate não conta.
    const bases = [root];
    const work = findUp(cwd, ".git");
    if (work && !isUnder(norm(root), norm(work))) bases.push(work);
    const prot = [];
    for (const base of bases) {
      prot.push({ kind: "gate", rel: GATE_DIR, abs: norm(join(base, GATE_DIR)) });
      for (const kind of ["src", "tests", "spec", "diagrams"]) {
        for (const rel of cfg[kind]) prot.push({ kind, rel, abs: norm(join(base, rel)) });
      }
    }

    const specOk = existsSync(join(root, GATE_DIR, SPEC_OK));
    const testsLocked = existsSync(join(root, GATE_DIR, TESTS_LOCK));
    const hit = classify(targets, prot);

    if (hit.has("gate")) deny(MSG.gate);
    if ((hit.has("src") || hit.has("tests")) && !specOk) deny(MSG.spec);
    if (hit.has("tests") && testsLocked) deny(MSG.lock);
    if ((hit.has("spec") || hit.has("diagrams")) && specOk) deny(MSG.frozen);
    process.exit(0);
  } catch (e) {
    deny(`erro interno do gate (${e && e.message}). Por segurança a ação foi bloqueada; avise o humano.`);
  }
}

let data = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (data += c));
process.stdin.on("end", () => main(data));
