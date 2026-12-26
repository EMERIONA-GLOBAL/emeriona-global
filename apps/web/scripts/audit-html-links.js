import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function auditHtmlLinks(root, budgets = { html: 100_000, singleAsset: 100_000, cssTotal: 250_000, jsTotal: 150_000, market3dBundle: 650_000 }) {
  const files = readdirSync(root, { recursive: true }).filter((name) => typeof name === "string" && !name.includes("node_modules"));
  const htmlFiles = files.filter((name) => name.endsWith(".html"));
  const issues = [];
  let cssBytes = 0;
  let jsBytes = 0;
  let market3dBundleBytes = 0;

  for (const file of htmlFiles) {
    const fullPath = join(root, file);
    const source = readFileSync(fullPath, "utf8");
    const ids = [...source.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]);
    const idSet = new Set(ids);
    const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    const fragments = [...source.matchAll(/href=["']#([^"']+)["']/g)].map((match) => match[1]);
    const missing = [...new Set(fragments.filter((fragment) => !idSet.has(fragment)))];
    const htmlTag = source.match(/<html\b([^>]*)>/i)?.[1] ?? "";
    const title = source.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim();
    const hasDescription = /<meta\b(?=[^>]*\bname=["']description["'])(?=[^>]*\bcontent=["'][^"']+["'])[^>]*>/i.test(source);
    const imagesMissingAlt = [...source.matchAll(/<img\b(?![^>]*\balt=)[^>]*>/gi)].length;
    const bytes = statSync(fullPath).size;

    if (!/\blang=["'][^"']+["']/i.test(htmlTag)) issues.push({ file, type: "missing-html-lang" });
    if (!title) issues.push({ file, type: "missing-title" });
    if (!hasDescription) issues.push({ file, type: "missing-meta-description" });
    if (imagesMissingAlt) issues.push({ file, type: "image-missing-alt", value: String(imagesMissingAlt) });
    if (bytes > budgets.html) issues.push({ file, type: "html-budget-exceeded", value: String(bytes) });
    for (const id of duplicateIds) issues.push({ file, type: "duplicate-id", value: id });
    for (const fragment of missing) issues.push({ file, type: "missing-fragment", value: fragment });
  }

  for (const file of files) {
    if (!/\.(css|js)$/.test(file)) continue;
    const bytes = statSync(join(root, file)).size;
    const isMarket3dBundle = file.replaceAll("\\", "/") === "assets/market-center-3d.bundle.js";
    if (isMarket3dBundle) {
      market3dBundleBytes += bytes;
      if (bytes > budgets.market3dBundle) issues.push({ file, type: "market-3d-bundle-budget-exceeded", value: String(bytes) });
    } else {
      if (bytes > budgets.singleAsset) issues.push({ file, type: "single-asset-budget-exceeded", value: String(bytes) });
      if (file.endsWith(".js")) jsBytes += bytes;
    }
    if (file.endsWith(".css")) cssBytes += bytes;
  }
  if (cssBytes > budgets.cssTotal) issues.push({ file: root, type: "css-total-budget-exceeded", value: String(cssBytes) });
  if (jsBytes > budgets.jsTotal) issues.push({ file: root, type: "js-total-budget-exceeded", value: String(jsBytes) });
  if (htmlFiles.length === 0) issues.push({ file: root, type: "no-html-files" });
  return { htmlFiles, cssBytes, jsBytes, market3dBundleBytes, issues };
}

function main() {
  const root = resolve(process.argv[2] ?? process.cwd());
  const result = auditHtmlLinks(root);
  for (const file of result.htmlFiles) console.log(`SCANNED ${file}`);
  console.log(`STATIC ASSET BUDGET: CSS=${result.cssBytes}B JS=${result.jsBytes}B MARKET_3D=${result.market3dBundleBytes}B`);
  for (const issue of result.issues) {
    console.error(`FAIL ${issue.file}: ${issue.type}${issue.value ? ` (${issue.value})` : ""}`);
  }
  if (result.issues.length) process.exitCode = 1;
  else console.log(`HTML/SEO/accessibility/static-budget audit passed for ${result.htmlFiles.length} file(s).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
