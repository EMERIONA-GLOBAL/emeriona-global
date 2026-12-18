import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { auditHtmlLinks } from "./audit-html-links.js";

function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), "emeriona-html-audit-"));
  try { run(root); } finally { rmSync(root, { recursive: true, force: true }); }
}

test("accepts valid same-document fragment links", () => {
  fixture((root) => {
    writeFileSync(join(root, "index.html"), '<main id="target"><a href="#target">Go</a></main>');
    const result = auditHtmlLinks(root);
    assert.equal(result.htmlFiles.length, 1);
    assert.deepEqual(result.issues, []);
  });
});

test("detects duplicate IDs and missing fragment targets", () => {
  fixture((root) => {
    writeFileSync(join(root, "index.html"), '<div id="repeat"></div><div id="repeat"></div><a href="#missing">Broken</a>');
    const result = auditHtmlLinks(root);
    assert.deepEqual(result.issues.map((issue) => issue.type).sort(), ["duplicate-id", "missing-fragment"]);
  });
});

test("fails when no HTML files are present", () => {
  fixture((root) => {
    mkdirSync(join(root, "assets"));
    const result = auditHtmlLinks(root);
    assert.equal(result.htmlFiles.length, 0);
    assert.equal(result.issues[0]?.type, "no-html-files");
  });
});

test("scans nested HTML documents", () => {
  fixture((root) => {
    const nested = join(root, "nested");
    mkdirSync(nested);
    writeFileSync(join(nested, "page.html"), '<section id="nested"></section><a href="#nested">Go</a>');
    const result = auditHtmlLinks(root);
    assert.equal(result.htmlFiles.length, 1);
    assert.deepEqual(result.issues, []);
  });
});
