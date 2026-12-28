import { chromium, devices } from "playwright";
import { writeFileSync } from "node:fs";

const url = process.env.MARKET_PREVIEW_URL;
if (!url) throw new Error("MARKET_PREVIEW_URL is required");

const browser = await chromium.launch({
  headless: true,
  args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader"],
});

const errors = [];
const failedRequests = [];
const consoleErrors = [];
const badResponses = [];
const marketImageResponses = new Map();
const page = await browser.newPage({
  ...devices["Pixel 5"],
  viewport: { width: 393, height: 851 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
});

page.on("pageerror", (error) => errors.push(error.message));
page.on("response", (response) => {
  const responseUrl = new URL(response.url());
  if (response.status() >= 400) {
    badResponses.push({ url: response.url(), status: response.status() });
  }
  if (responseUrl.pathname.includes("/assets/market-library/images/")) {
    marketImageResponses.set(responseUrl.pathname.split("/").pop(), response.status());
  }
});
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("requestfailed", (request) => {
  failedRequests.push({ url: request.url(), error: request.failure()?.errorText });
});

try {
  await page.addInitScript(() => { window.__MC3D_PROOF__ = true; });
  // Static preview has no Worker API. Return an empty catalog only; never invent listings.
  await page.route("**/api/v1/market/catalog?*", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ data: { items: [] } }),
  }));
  const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (!response?.ok()) throw new Error("Market Center HTTP " + response?.status());

  await page.waitForFunction(
    () => document.querySelectorAll(".mc-world-art.mc-3d-host").length === 10,
    null,
    { timeout: 30000 },
  );

  const sceneProofs = [];
  for (let index = 0; index < 10; index += 1) {
    const world = page.locator(".mc-world-art").nth(index);
    await world.scrollIntoViewIfNeeded();
    await page.waitForFunction(
      (element) => ["ready", "model-error", "model-setup-error", "webgl-error"].includes(element.dataset.mc3dStatus),
      await world.elementHandle(),
      { timeout: 30000 },
    );
    await page.waitForFunction(
      (element) => Number(element.dataset.mc3dRenderedPixels || 0) > 10,
      await world.elementHandle(),
      { timeout: 15000 },
    );
    const sceneProof = await world.evaluate((element) => ({
      world: element.closest(".mc-world-card")?.id,
      status: element.dataset.mc3dStatus,
      model: element.dataset.mc3dLoaded,
      canvas: Boolean(element.querySelector("canvas.mc-3d-canvas")),
      renderedPixels: Number(element.dataset.mc3dRenderedPixels || 0),
    }));
    sceneProofs.push(sceneProof);
  }

  for (const selector of [".mc-flagship-promos", ".mc-trust-strip", "footer"]) {
    const target = page.locator(selector);
    if (await target.count()) {
      await target.scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
    }
  }

  const heroLocator = page.locator(".mc-flagship-panorama");
  await heroLocator.scrollIntoViewIfNeeded();
  await page.waitForFunction(
    () => ["ready", "model-error", "model-setup-error", "webgl-error"].includes(
      document.querySelector(".mc-flagship-panorama")?.dataset.mc3dStatus,
    ),
    null,
    { timeout: 30000 },
  );
  await page.waitForFunction(
    () => Number(document.querySelector(".mc-flagship-panorama")?.dataset.mc3dRenderedPixels || 0) > 10,
    null,
    { timeout: 15000 },
  );

  const scenes = sceneProofs;

  const hero = await heroLocator.evaluate((element) => ({
    status: element.dataset.mc3dStatus,
    model: element.dataset.mc3dLoaded,
    canvas: Boolean(element.querySelector("canvas.mc-3d-canvas")),
    image: Boolean(element.querySelector("img")?.complete && element.querySelector("img")?.naturalWidth > 0),
    renderedPixels: Number(element.dataset.mc3dRenderedPixels || 0),
  }));

  if (scenes.length !== 10 || scenes.some((scene) => scene.status !== "ready" || scene.renderedPixels < 10)) {
    throw new Error("3D world scene failures: " + JSON.stringify({ hero, scenes }));
  }
  if (hero.status !== "ready" || !hero.canvas || !hero.image || hero.renderedPixels < 10) {
    throw new Error("Flagship 3D panorama failed: " + JSON.stringify(hero));
  }

  const canvas = heroLocator.locator("canvas.mc-3d-canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("3D canvas has no visible bounding box");

  const cdp = await page.context().newCDPSession(page);
  const x = Math.round(box.x + box.width * 0.3);
  const y = Math.round(box.y + box.height * 0.5);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y }],
  });
  for (let index = 1; index <= 6; index += 1) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{
        x: Math.round(x + box.width * 0.4 * index / 6),
        y: Math.round(y + box.height * 0.05 * index / 6),
      }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

  const touchMoves = await canvas.evaluate((element) => Number(element.dataset.mc3dTouchMoves || 0));
  if (touchMoves < 1) throw new Error("Android touch drag did not reach the 3D canvas");

  const expectedImages = [
    "hero-panorama.webp",
    "00-market-center-hero-banner.png",
    "01-partners.png", "02-services.png", "03-platforms.png", "04-solutions.png",
    "05-products.png", "06-experts.png", "07-businesses.png", "08-offers.png",
    "09-opportunities.png", "10-digital.png", "11-market-stats.png",
    "12-our-partners.png", "13-secure-trade.png", "14-global-reach.png",
    "15-guaranteed-quality.png", "16-continuous-support.png",
    "17-sustainable-growth.png", "18-brand-footer.png",
    "19-great-opportunities-panel.png",
    "partners.webp", "services.webp", "platforms.webp", "solutions.webp",
    "products.webp", "experts.webp", "businesses.webp", "offers.webp",
    "opportunities.webp", "digital.webp"
  ];
  const missingImages = expectedImages.filter(name => marketImageResponses.get(name) !== 200);
  if (missingImages.length) {
    throw new Error("Approved Market Center image assets were not successfully requested: " + JSON.stringify({
      missingImages,
      responses: Object.fromEntries(marketImageResponses)
    }));
  }

  const externalThreeRequests = [...failedRequests, ...consoleErrors.map(message => ({ url: message }))]
    .filter(item => /esm\.sh|skypack\.dev|jsdelivr\.net|unpkg\.com/i.test(item.url || ""));
  if (externalThreeRequests.length) {
    throw new Error("3D runtime must be same-origin bundled; external CDN requests detected: " + JSON.stringify(externalThreeRequests));
  }

  if (errors.length || failedRequests.length || consoleErrors.length || badResponses.length) {
    throw new Error(JSON.stringify({ errors, failedRequests, consoleErrors, badResponses }));
  }

  const proof = {
    result: "PASS",
    mode: "Pixel 5 Android touch emulation (not a physical-device test)",
    threeRuntime: "same-origin bundled Three.js + GLTFLoader",
    preview: url,
    hero,
    scenes,
    touchMoves,
    marketImages: Object.fromEntries(marketImageResponses),
    expectedImageCount: expectedImages.length,
    errors,
    failedRequests,
    consoleErrors,
    createdAt: new Date().toISOString(),
  };

  writeFileSync("market-world-browser-proof.json", JSON.stringify(proof, null, 2));
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(250);
  await page.screenshot({ path: "market-world-browser-proof.png", fullPage: true });
  console.log(JSON.stringify(proof, null, 2));
} finally {
  await browser.close();
}
