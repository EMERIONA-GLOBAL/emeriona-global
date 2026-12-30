import { chromium, devices } from "playwright";
import { writeFileSync } from "node:fs";

const url = process.env.MARKET_PREVIEW_URL;
if (!url) throw new Error("MARKET_PREVIEW_URL is required");
const proofUrl = new URL(url);
proofUrl.searchParams.set("mc3d-proof", "1");
const testUrl = proofUrl.toString();

const browser = await chromium.launch({
  headless: true,
  args: ["--enable-webgl", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=swiftshader"],
});

const errors = [];
const failedRequests = [];
const consoleErrors = [];
const marketImageResponses = new Map();
const marketModelResponses = new Map();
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
  if (responseUrl.pathname.includes("/assets/market-library/images/")) {
    marketImageResponses.set(responseUrl.pathname.split("/").pop(), response.status());
  }
  if (responseUrl.pathname.includes("/assets/market-library/models/")) {
    marketModelResponses.set(responseUrl.pathname.split("/").pop(), response.status());
  }
});
page.on("console", (message) => {
  if (message.type() === "error") consoleErrors.push(message.text());
});
page.on("requestfailed", (request) => {
  failedRequests.push({ url: request.url(), error: request.failure()?.errorText });
});

try {
  await page.addInitScript(() => {
    window.__EMERIONA_WEBGL_CONTEXT_LOSSES__ = 0;
    document.addEventListener("webglcontextlost", () => { window.__EMERIONA_WEBGL_CONTEXT_LOSSES__ += 1; }, true);
  });
  const response = await page.goto(testUrl, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (!response?.ok()) throw new Error("Market Center HTTP " + response?.status());

  await page.waitForFunction(
    () => document.querySelectorAll(".mc-world-art.mc-3d-host").length === 10,
    null,
    { timeout: 30000 },
  );

  const worldPixelProof = [];
  for (let index = 0; index < 10; index += 1) {
    const world = page.locator(".mc-world-art").nth(index);
    await world.scrollIntoViewIfNeeded();
    const handle = await world.elementHandle();
    await page.waitForFunction(
      (element) => ["ready", "model-error", "model-setup-error", "webgl-error"].includes(element.dataset.mc3dStatus) &&
        (element.dataset.mc3dStatus !== "ready" || Number(element.dataset.mc3dRenderedFrame || 0) > 0),
      handle,
      { timeout: 30000 },
    );
    worldPixelProof.push(await world.evaluate((element) => {
      const canvas = document.querySelector("#mc-3d-shared-canvas");
      const gl = canvas && (canvas.getContext("webgl2") || canvas.getContext("webgl"));
      let renderedPixels = 0;
      if (gl && canvas) {
        const ratioX = canvas.width / window.innerWidth;
        const ratioY = canvas.height / window.innerHeight;
        const rect = element.getBoundingClientRect();
        const x = Math.max(0, Math.floor(rect.left * ratioX));
        const y = Math.max(0, Math.floor((window.innerHeight - rect.bottom) * ratioY));
        const width = Math.max(1, Math.min(canvas.width - x, Math.ceil(rect.width * ratioX)));
        const height = Math.max(1, Math.min(canvas.height - y, Math.ceil(rect.height * ratioY)));
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        for (let offset = 3; offset < pixels.length; offset += 4) if (pixels[offset] > 8) renderedPixels += 1;
      }
      return {
        world: element.closest(".mc-world-card")?.id,
        status: element.dataset.mc3dStatus,
        model: element.dataset.mc3dLoaded,
        renderedFrame: Number(element.dataset.mc3dRenderedFrame || 0),
        meshCount: Number(element.dataset.mc3dMeshes || 0),
        renderedPixels,
      };
    }));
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


  const heroLayout = await page.locator(".mc-flagship-inner").evaluate((inner) => {
    const rect = (selector) => {
      const element = inner.querySelector(selector);
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return {left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height};
    };
    const copy = rect(".mc-flagship-copy");
    const panorama = rect(".mc-flagship-panorama");
    const search = rect(".mc-flagship-search");
    const hero = inner.closest(".mc-flagship-hero").getBoundingClientRect();
    return {
      viewport: {width: inner.ownerDocument.documentElement.clientWidth, height: inner.ownerDocument.documentElement.clientHeight},
      hero: {left: hero.left, right: hero.right, top: hero.top, bottom: hero.bottom},
      display: getComputedStyle(inner).display,
      copy, panorama, search,
      horizontalOverflow: inner.scrollWidth > inner.clientWidth + 2,
    };
  });
  if (!heroLayout.copy || !heroLayout.panorama || !heroLayout.search ||
      heroLayout.horizontalOverflow ||
      heroLayout.copy.left < -1 || heroLayout.copy.right > heroLayout.viewport.width + 1 ||
      heroLayout.panorama.left < -1 || heroLayout.panorama.right > heroLayout.viewport.width + 1 ||
      heroLayout.search.left < -1 || heroLayout.search.right > heroLayout.viewport.width + 1 ||
      heroLayout.copy.bottom > heroLayout.panorama.top + 2 ||
      heroLayout.panorama.bottom > heroLayout.search.top + 2) {
    throw new Error("Flagship hero elements overlap or overflow on mobile: " + JSON.stringify(heroLayout));
  }

  const desktopPage = await browser.newPage({viewport: {width: 1440, height: 1000}, deviceScaleFactor: 1});
  const desktopErrors = [];
  desktopPage.on("pageerror", error => desktopErrors.push(error.message));
  await desktopPage.addInitScript(() => {
    window.__EMERIONA_WEBGL_CONTEXT_LOSSES__ = 0;
    document.addEventListener("webglcontextlost", () => { window.__EMERIONA_WEBGL_CONTEXT_LOSSES__ += 1; }, true);
  });
  const desktopResponse = await desktopPage.goto(testUrl, {waitUntil: "domcontentloaded", timeout: 60000});
  if (!desktopResponse?.ok()) throw new Error("Desktop Market Center HTTP " + desktopResponse?.status());
  await desktopPage.locator(".mc-flagship-panorama").waitFor({state: "visible", timeout: 30000});
  await desktopPage.waitForTimeout(500);
  const desktopLayout = await desktopPage.locator(".mc-flagship-inner").evaluate((inner) => {
    const rect = selector => {
      const element = inner.querySelector(selector);
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return {left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height};
    };
    const copy = rect(".mc-flagship-copy");
    const panorama = rect(".mc-flagship-panorama");
    const search = rect(".mc-flagship-search");
    return {
      viewport: {width: inner.ownerDocument.documentElement.clientWidth, height: inner.ownerDocument.documentElement.clientHeight},
      display: getComputedStyle(inner).display,
      copy, panorama, search,
      horizontalOverflow: inner.scrollWidth > inner.clientWidth + 2,
    };
  });
  if (!desktopLayout.copy || !desktopLayout.panorama || !desktopLayout.search ||
      desktopLayout.horizontalOverflow ||
      desktopLayout.copy.left < -1 || desktopLayout.panorama.right > desktopLayout.viewport.width + 1 ||
      desktopLayout.copy.right > desktopLayout.panorama.left + 2 ||
      Math.min(desktopLayout.copy.bottom, desktopLayout.panorama.bottom) > desktopLayout.search.top + 2 ||
      desktopErrors.length) {
    throw new Error("Flagship hero elements overlap or overflow on desktop: " + JSON.stringify({desktopLayout, desktopErrors}));
  }
  await desktopPage.waitForFunction(() => document.querySelector(".mc-flagship-panorama")?.dataset.mc3dStatus === "ready", null, {timeout:30000});
  for (let index = 0; index < 10; index += 1) {
    const world = desktopPage.locator(".mc-world-art").nth(index);
    await world.scrollIntoViewIfNeeded();
    await desktopPage.waitForFunction(
      element => element.dataset.mc3dStatus === "ready" && Number(element.dataset.mc3dRenderedFrame || 0) > 0,
      await world.elementHandle(),
      {timeout:30000},
    );
  }
  const desktopSceneProof = await desktopPage.evaluate(() => ({
    canvasCount: document.querySelectorAll("#mc-3d-shared-canvas").length,
    renderer: document.querySelector("#mc-3d-shared-canvas")?.dataset.mc3dRenderer,
    worlds: [...document.querySelectorAll(".mc-world-art")].map(element => ({
      status: element.dataset.mc3dStatus,
      model: element.dataset.mc3dLoaded,
      meshes: Number(element.dataset.mc3dMeshes || 0),
      renderedFrame: Number(element.dataset.mc3dRenderedFrame || 0),
    })),
    hero: {
      status: document.querySelector(".mc-flagship-panorama")?.dataset.mc3dStatus,
      model: document.querySelector(".mc-flagship-panorama")?.dataset.mc3dLoaded,
    },
    contextLosses: window.__EMERIONA_WEBGL_CONTEXT_LOSSES__ || 0,
  }));
  if (desktopSceneProof.canvasCount !== 1 || desktopSceneProof.renderer !== "three-webgl-shared" ||
      desktopSceneProof.worlds.length !== 10 ||
      desktopSceneProof.worlds.some(world => world.status !== "ready" || world.meshes < 17 || world.renderedFrame < 1) ||
      desktopSceneProof.hero.status !== "ready" || desktopSceneProof.contextLosses !== 0 || desktopErrors.length) {
    throw new Error("Desktop shared-WebGL scene proof failed: " + JSON.stringify({desktopSceneProof, desktopErrors}));
  }
  await desktopPage.close();

  const scenes = worldPixelProof;

  await page.waitForFunction(() => {
    const hero = document.querySelector(".mc-flagship-panorama");
    return hero?.dataset.mc3dStatus === "ready" && Number(hero.dataset.mc3dRenderedFrame || 0) > 0;
  }, null, { timeout: 30000 });
  const hero = await heroLocator.evaluate((element) => {
    const canvas = document.querySelector("#mc-3d-shared-canvas");
    const gl = canvas && (canvas.getContext("webgl2") || canvas.getContext("webgl"));
    let renderedPixels = 0;
    if (gl && canvas) {
      const ratioX = canvas.width / window.innerWidth;
      const ratioY = canvas.height / window.innerHeight;
      const rect = element.getBoundingClientRect();
      const x = Math.max(0, Math.floor(rect.left * ratioX));
      const y = Math.max(0, Math.floor((window.innerHeight - rect.bottom) * ratioY));
      const width = Math.max(1, Math.min(canvas.width - x, Math.ceil(rect.width * ratioX)));
      const height = Math.max(1, Math.min(canvas.height - y, Math.ceil(rect.height * ratioY)));
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      for (let offset = 3; offset < pixels.length; offset += 4) if (pixels[offset] > 8) renderedPixels += 1;
    }
    return {
      status: element.dataset.mc3dStatus,
      model: element.dataset.mc3dLoaded,
      canvas: Boolean(canvas),
      renderedFrame: Number(element.dataset.mc3dRenderedFrame || 0),
      meshCount: Number(element.dataset.mc3dMeshes || 0),
      renderedPixels,
      image: Boolean(element.querySelector("img")?.complete && element.querySelector("img")?.naturalWidth > 0),
    };
  });

  const sharedCanvases = await page.locator("#mc-3d-shared-canvas").count();
  const sharedRenderer = await page.locator("#mc-3d-shared-canvas").getAttribute("data-mc3d-renderer");
  const rendererContextCount = await page.locator("#mc-3d-shared-canvas").getAttribute("data-mc3d-context-count");
  if (sharedCanvases !== 1 || sharedRenderer !== "three-webgl-shared" || rendererContextCount !== "1") {
    throw new Error("Market Center must use exactly one shared WebGL renderer: " + JSON.stringify({sharedCanvases, sharedRenderer, rendererContextCount}));
  }
  if (scenes.length !== 10 || scenes.some((scene) => scene.status !== "ready" || scene.renderedPixels < 10 || scene.meshCount < 17 || scene.renderedFrame < 1)) {
    throw new Error("3D world scene failures: " + JSON.stringify({ hero, scenes }));
  }
  if (hero.status !== "ready" || !hero.canvas || !hero.image || hero.renderedPixels < 10 || hero.meshCount < 17 || hero.renderedFrame < 1) {
    throw new Error("Flagship 3D panorama failed: " + JSON.stringify(hero));
  }

  await page.waitForFunction(() => {
    const selectors = [
      ".mc-world-section-art", ".mc-world-model-thumbnail", ".mc-promo-image",
      ".mc-trust-image", ".mc-flagship-panorama img", "footer img"
    ];
    const images = selectors.flatMap(selector => [...document.querySelectorAll(selector)]);
    return images.length > 0 && images.every(image => image.complete && image.naturalWidth > 0);
  }, null, { timeout: 30000 });

  const visualAssets = await page.locator(".mc-world-card").evaluateAll((cards) =>
    cards.map((card) => {
      const art = card.querySelector(".mc-world-art");
      const sectionImage = art?.querySelector(".mc-world-section-art");
      const thumbnail = card.querySelector(".mc-world-model-thumbnail");
      const sectionStyle = sectionImage ? getComputedStyle(sectionImage) : null;
      const thumbStyle = thumbnail ? getComputedStyle(thumbnail) : null;
      return {
        world: card.id,
        sectionImageLoaded: Boolean(sectionImage?.complete && sectionImage.naturalWidth > 0),
        sectionImageOpacity: sectionStyle ? Number(sectionStyle.opacity) : 0,
        thumbnailLoaded: Boolean(thumbnail?.complete && thumbnail.naturalWidth > 0),
        thumbnailOpacity: thumbStyle ? Number(thumbStyle.opacity) : 0,
        before: art ? getComputedStyle(art, "::before").content : "missing",
        after: art ? getComputedStyle(art, "::after").content : "missing",
      };
    }),
  );
  const heroVisual = await heroLocator.evaluate((element) => {
    const image = element.querySelector("img");
    const style = image ? getComputedStyle(image) : null;
    return {
      imageLoaded: Boolean(image?.complete && image.naturalWidth > 0),
      imageOpacity: style ? Number(style.opacity) : 0,
      imageFilter: style?.filter || "missing",
      before: getComputedStyle(element.closest(".mc-flagship-hero"), "::before").content,
      after: getComputedStyle(element, "::after").content,
    };
  });
  const promoVisuals = await page.locator(".mc-promo-card>.mc-promo-image").evaluateAll((images) =>
    images.map((image) => ({loaded: image.complete && image.naturalWidth > 0, opacity: Number(getComputedStyle(image).opacity)})),
  );
  const trustVisuals = await page.locator(".mc-trust-strip .mc-trust-image").evaluateAll((images) =>
    images.map((image) => ({loaded: image.complete && image.naturalWidth > 0, opacity: Number(getComputedStyle(image).opacity)})),
  );
  const badVisualAssets = visualAssets.filter((item) =>
    !item.sectionImageLoaded || item.sectionImageOpacity < 0.95 ||
    !item.thumbnailLoaded || item.thumbnailOpacity < 0.95 ||
    item.before !== "none" || item.after !== "none"
  );
  if (badVisualAssets.length || !heroVisual.imageLoaded || heroVisual.imageOpacity < 0.95 ||
      heroVisual.imageFilter !== "none" || heroVisual.before !== "none" || heroVisual.after !== "none" ||
      promoVisuals.some(item => !item.loaded || item.opacity < 0.95) ||
      trustVisuals.some(item => !item.loaded || item.opacity < 0.95)) {
    throw new Error("Market Center artwork visibility/overlay check failed: " + JSON.stringify({
      badVisualAssets, heroVisual, promoVisuals, trustVisuals
    }));
  }

  const touchTarget = page.locator(".mc-world-art").first();
  await touchTarget.scrollIntoViewIfNeeded();
  const box = await touchTarget.boundingBox();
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

  const autoRotateModes = await page.locator(".mc-3d-canvas").evaluateAll((items) => items.map((item) => item.dataset.mc3dAutoRotate || "missing"));
  if (autoRotateModes.some((mode) => mode !== "disabled")) {
    throw new Error("3D sculptures must remain stationary until direct user drag; auto-rotation detected: " + JSON.stringify(autoRotateModes));
  }

  const touchMoves = await touchTarget.evaluate((element) => Number(element.dataset.mc3dTouchMoves || 0));
  if (touchMoves < 1) throw new Error("Android touch drag did not reach the 3D canvas");
  const contextLosses = await page.evaluate(() => window.__EMERIONA_WEBGL_CONTEXT_LOSSES__ || 0);
  if (contextLosses !== 0) throw new Error("Shared WebGL context was lost during the mobile run: " + contextLosses);

  const expectedModels = ["world-hub.glb","products.glb","services.glb","platforms.glb","solutions.glb","digital.glb","experts.glb","businesses.glb","partners.glb","offers.glb","opportunities.glb"];
  const missingModels = expectedModels.filter(name => marketModelResponses.get(name) !== 200);
  if (missingModels.length) throw new Error("Approved GLB model assets did not return HTTP 200: " + JSON.stringify({missingModels, responses:Object.fromEntries(marketModelResponses)}));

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

  if (errors.length || failedRequests.length || consoleErrors.length) {
    throw new Error(JSON.stringify({ errors, failedRequests, consoleErrors }));
  }

  const proof = {
    result: "PASS",
    renderer: { canvases: sharedCanvases, type: sharedRenderer, contexts: rendererContextCount },
    marketModels: Object.fromEntries(marketModelResponses),
    expectedModelCount: expectedModels.length,
    renderer: { canvases: sharedCanvases, type: sharedRenderer, contexts: rendererContextCount },
    marketModels: Object.fromEntries(marketModelResponses),
    expectedModelCount: expectedModels.length,
    mode: "Pixel 5 Android touch emulation (not a physical-device test)",
    threeRuntime: "same-origin bundled Three.js + GLTFLoader",
    preview: url,
    hero,
    heroLayout,
    desktopLayout,
    desktopSceneProof,
    scenes,
    visualAssets,
    heroVisual,
    promoVisuals,
    trustVisuals,
    touchMoves,
    contextLosses,
    marketImages: Object.fromEntries(marketImageResponses),
    expectedImageCount: expectedImages.length,
    errors,
    failedRequests,
    consoleErrors,
    createdAt: new Date().toISOString(),
  };

  writeFileSync("market-world-browser-proof.json", JSON.stringify(proof, null, 2));
  await page.screenshot({ path: "market-world-browser-proof.png", fullPage: true });
  console.log(JSON.stringify(proof, null, 2));
} finally {
  await browser.close();
}
