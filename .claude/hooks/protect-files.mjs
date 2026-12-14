// PreToolUse hook: stop Claude from reading or printing files that hold secrets.
//
// Claude Code sends the tool call as JSON on stdin. This script looks at:
//   - Read tool:              tool_input.file_path
//   - Bash / PowerShell tool: tool_input.command, when it uses a "print the file" command
// Exit 2 = block the tool call (stderr is shown to Claude as the reason).
// Exit 0 = no objection.
//
// It is a guardrail against accidents, not a sandbox: a command that reads a
// file some other way (for example a script) is not caught.
import { readFileSync } from "node:fs";

// Commands that print a file's contents.
const PRINT_COMMANDS = /(^|[\s;|&(])(cat|type|head|tail|less|more|bat|strings|get-content|gc)(\s|$)/i;

function isSecretPath(raw) {
  const p = raw.replace(/\\/g, "/").replace(/^["']+|["']+$/g, "").toLowerCase();
  const name = p.split("/").pop();
  if (name === ".env.example") return false;                    // template, holds no key
  if (name === ".env" || name.startsWith(".env.")) return true; // .env, .env.local, ...
  if (p.startsWith(".netlify/") || p.includes("/.netlify/")) return true; // local Netlify state
  if (name.includes("token") || name.includes("secret")) return true;
  return false;
}

function block(what) {
  console.error(
    `Blocked by .claude/hooks/protect-files.mjs: "${what}" looks like a secrets file ` +
    `(.env, .env.*, .netlify/, *token*, *secret*). Do not read or print it. ` +
    `The Gemini key is only ever read by the Netlify function from process.env.GEMINI_API_KEY.`
  );
  process.exit(2);
}

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  console.error("protect-files.mjs: could not read the hook input, so the tool call is blocked to be safe.");
  process.exit(2);
}

const tool = input.tool_name;
const args = input.tool_input || {};

if (tool === "Read" && typeof args.file_path === "string") {
  if (isSecretPath(args.file_path)) block(args.file_path);
}

if ((tool === "Bash" || tool === "PowerShell") && typeof args.command === "string") {
  if (PRINT_COMMANDS.test(args.command)) {
    const words = args.command.split(/[\s;|&<>()]+/).filter(Boolean);
    const hit = words.find(isSecretPath);
    if (hit) block(hit);
  }
}

process.exit(0);
