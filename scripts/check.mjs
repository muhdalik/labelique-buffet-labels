// Safety check for this repo. Plain Node, no dependencies.
//
//   node scripts/check.mjs          run all checks
//   node scripts/check.mjs --hook   same, but used as a Claude Code PostToolUse hook:
//                                   reads the tool call from stdin and only runs when
//                                   the edited file is .html or .mjs
//
// It fails (exit code 2, problems printed to stderr) when:
//   1. something that looks like an API key or token is in any file git would commit
//   2. a .env file (other than .env.example) is in the files git would commit
//   3. a front-end .html file talks to Gemini directly or mentions the key
//   4. netlify/functions/parse-beo.mjs no longer reads the key from process.env
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

if (process.argv.includes("--hook")) {
  let file = "";
  try { file = JSON.parse(readFileSync(0, "utf8")).tool_input.file_path || ""; } catch { /* run the checks anyway */ }
  if (file && !/\.(html|mjs)$/i.test(file)) process.exit(0);
}

const KEY_PATTERNS = [
  ["Google API key", /AIza[0-9A-Za-z_-]{35}/],
  ["OpenAI/Anthropic-style key", /\bsk-[A-Za-z0-9_-]{20,}/],
  ["Netlify token", /\bnfp_[A-Za-z0-9]{20,}/],
  ["GitHub token", /\b(ghp|gho|ghs)_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/],
  ["Replicate token", /\br8_[A-Za-z0-9]{20,}/],
];
// Things a browser page must never contain: the Gemini endpoint or the key itself.
const FRONTEND_FORBIDDEN = [
  ["the Gemini endpoint", /generativelanguage\.googleapis\.com/i],
  ["the key's name", /GEMINI_API_KEY/],
  ["a Google API key header", /x-goog-api-key/i],
];
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf)$/i;

// Files git tracks, plus new files that are not ignored (so a fresh file is checked too).
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8" })
  .split("\n").filter(Boolean).filter((f) => existsSync(join(ROOT, f)));

const problems = [];

for (const f of files) {
  const name = f.split("/").pop();
  if ((name === ".env" || name.startsWith(".env.")) && name !== ".env.example") {
    problems.push(`${f}: .env files must not be committed`);
    continue;
  }
  if (BINARY.test(f)) continue;
  const text = readFileSync(join(ROOT, f), "utf8");

  for (const [label, re] of KEY_PATTERNS) {
    if (re.test(text)) problems.push(`${f}: contains something that looks like a ${label}`);
  }
  if (f.endsWith(".html")) {
    for (const [label, re] of FRONTEND_FORBIDDEN) {
      if (re.test(text)) problems.push(`${f}: front-end page references ${label}; only the Netlify function may`);
    }
  }
}

const fn = "netlify/functions/parse-beo.mjs";
if (!existsSync(join(ROOT, fn))) {
  problems.push(`${fn}: file is missing`);
} else if (!readFileSync(join(ROOT, fn), "utf8").includes("process.env.GEMINI_API_KEY")) {
  problems.push(`${fn}: must read the key from process.env.GEMINI_API_KEY`);
}

if (problems.length) {
  console.error("check.mjs FAILED:\n- " + problems.join("\n- "));
  process.exit(2);
}
console.log(`check.mjs passed (${files.length} files checked)`);
