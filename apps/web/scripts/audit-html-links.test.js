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

function document(body) {
  return `<!doctype html><html lang="en"><head><title>Test page</title><meta name="description" content="A test page."></head><body>${body}</body></html>`;
}

test("accepts valid same-document fragment links and accessible images", () => {
  fixture((root) => {
    writeFileSync(join(root, "index.html"), document('<main id="target"><img src="hero.png" alt="Test hero"><a href="#target">Go</a></main>'));
    const result = auditHtmlLinks(root);
    assert.equal(result.htmlFiles.length, 1);
    assert.deepEqual(result.issues, []);
  });
});

test("detects duplicate IDs and missing fragment targets", () => {
  fixture((root) => {
    writeFileSync(join(root, "index.html"), document('<div id="repeat"></div><div id="repeat"></div><a href="#missing">Broken</a>'));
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
    writeFileSync(join(nested, "page.html"), document('<section id="nested"></section><a href="#nested">Go</a>'));
    const result = auditHtmlLinks(root);
    assert.equal(result.htmlFiles.length, 1);
    assert.deepEqual(result.issues, []);
  });
});

test("detects missing SEO and accessibility metadata", () => {
  fixture((root) => {
    writeFileSync(join(root, "index.html"), '<html><head><title></title></head><body><img src="hero.png"></body></html>');
    const result = auditHtmlLinks(root);
    assert.deepEqual(result.issues.map((issue) => issue.type).sort(), [
      "image-missing-alt", "missing-html-lang", "missing-meta-description", "missing-title",
    ]);
  });
});

test("enforces static HTML and asset size budgets", () => {
  fixture((root) => {
    writeFileSync(join(root, "index.html"), document(""));
    writeFileSync(join(root, "bundle.js"), "1234567890");
    const result = auditHtmlLinks(root, { html: 100_000, singleAsset: 5, cssTotal: 100, jsTotal: 5 });
    assert(result.issues.some((issue) => issue.type === "single-asset-budget-exceeded"));
    assert(result.issues.some((issue) => issue.type === "js-total-budget-exceeded"));
  });
});


test("budgets the bundled Market Center 3D runtime separately from application JavaScript", () => {
  fixture((root) => {
    const assets = join(root, "assets");
    mkdirSync(assets);
    writeFileSync(join(root, "index.html"), document(""));
    writeFileSync(join(assets, "market-center-3d.bundle.js"), "1234567890");
    writeFileSync(join(root, "app.js"), "1234");
    const result = auditHtmlLinks(root, {
      html: 100_000, singleAsset: 5, cssTotal: 100, jsTotal: 5, market3dBundle: 20,
    });
    assert.equal(result.market3dBundleBytes, 10);
    assert.equal(result.jsBytes, 4);
    assert.deepEqual(result.issues, []);
  });
});

test("rejects an oversized bundled Market Center 3D runtime", () => {
  fixture((root) => {
    const assets = join(root, "assets");
    mkdirSync(assets);
    writeFileSync(join(root, "index.html"), document(""));
    writeFileSync(join(assets, "market-center-3d.bundle.js"), "1234567890");
    const result = auditHtmlLinks(root, {
      html: 100_000, singleAsset: 5, cssTotal: 100, jsTotal: 5, market3dBundle: 5,
    });
    assert(result.issues.some((issue) => issue.type === "market-3d-bundle-budget-exceeded"));
  });
});
