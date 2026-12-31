/**
 * Packs the embryo viewer into one HTML file that opens straight from disk.
 * Browsers refuse to load local module files from a file:// page, so the
 * local modules are joined into one inline script. three.js still comes from
 * the pinned CDN address in the page's import map.
 *
 *   node lab/build-single.mjs <output.html>
 *
 * The join is deliberately simple: it only understands whole-line
 * `import ... from "..."` statements and `export` in front of a declaration,
 * and it stops if two files declare the same top-level name.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pagePath = resolve(here, "embryo/index.html");
const entry = resolve(here, "embryo/main.mjs");
const target = process.argv[2];
if (!target) {
  console.error("usage: node lab/build-single.mjs <output.html>");
  process.exit(1);
}

const seen = new Set();
const outside = new Set();
const parts = [];
const owners = new Map();

function load(file) {
  if (seen.has(file)) return;
  seen.add(file);
  let code = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  code = code.replace(/^import\s+([\s\S]*?)\s+from\s+"([^"]+)";?[ \t]*$/gm, (line, what, from) => {
    if (from.startsWith(".")) load(resolve(dirname(file), from));
    else outside.add(`import ${what} from "${from}";`);
    return "";
  });
  code = code.replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|class)\b)/gm, "");
  if (/^\s*(?:import|export)\b/m.test(code)) {
    throw new Error(`${file}: an import or export form this script does not handle`);
  }
  const name = relative(resolve(here, ".."), file).replace(/\\/g, "/");
  for (const [, declared] of code.matchAll(/^(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm)) {
    if (owners.has(declared)) throw new Error(`"${declared}" is declared in both ${owners.get(declared)} and ${name}`);
    owners.set(declared, name);
  }
  parts.push(`// ---- ${name} ----\n${code.trim()}\n`);
}

load(entry);
const script = [...outside].join("\n") + "\n\n" + parts.join("\n");
if (script.includes("</script")) throw new Error("the joined script would close its own tag");
const page = readFileSync(pagePath, "utf8");
const tag = '<script type="module" src="./main.mjs"></script>';
if (!page.includes(tag)) throw new Error("index.html no longer has the module tag this script replaces");
writeFileSync(target, page.replace(tag, () => `<script type="module">\n${script}</script>`));
console.log(`wrote ${target} (${parts.length} modules joined)`);
