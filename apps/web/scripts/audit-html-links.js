import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function auditHtmlLinks(root) {
  const htmlFiles = readdirSync(root, { recursive: true })
    .filter((name) => typeof name === "string" && name.endsWith(".html") && !name.includes("node_modules"));
  const issues = [];

  for (const file of htmlFiles) {
    const source = readFileSync(join(root, file), "utf8");
    const ids = [...source.matchAll(/\\bid=["']([^"']+)["']/g)].map((match) => match[1]);
    const idSet = new Set(ids);
    const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    const fragments = [...source.matchAll(/href=["']#([^"']+)["']/g)].map((match) => match[1]);
    const missing = [...new Set(fragments.filter((fragment) => !idSet.has(fragment)))];

    for (const id of duplicateIds) issues.push({ file, type: "duplicate-id", value: id });
    for (const fragment of missing) issues.push({ file, type: "missing-fragment", value: fragment });
  }

  if (htmlFiles.length === 0) issues.push({ file: root, type: "no-html-files", value: "" });
  return { htmlFiles, issues };
}

function main() {
  const root = resolve(process.argv[2] ?? process.cwd());
  const result = auditHtmlLinks(root);
  for (const file of result.htmlFiles) console.log(`SCANNED ${file}`);
  for (const issue of result.issues) {
    console.error(`FAIL ${issue.file}: ${issue.type}${issue.value ? ` (${issue.value})` : ""}`);
  }
  if (result.issues.length) process.exitCode = 1;
  else console.log(`HTML link-integrity audit passed for ${result.htmlFiles.length} file(s).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
