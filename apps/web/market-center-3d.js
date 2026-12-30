import { ACESFilmicToneMapping, Box3, DirectionalLight, HemisphereLight, PerspectiveCamera, SRGBColorSpace, Scene, Vector3, WebGLRenderer } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const WORLD_KEYS = ["products", "services", "platforms", "solutions", "digital", "experts", "businesses", "partners", "offers", "opportunities"];
const targets = [
  { host: document.querySelector(".mc-flagship-panorama"), kind: "hero", model: "world-hub" },
  ...WORLD_KEYS.map((kind) => ({
    host: document.querySelector(".mc-world-" + kind + " .mc-world-art"),
    kind,
    model: kind,
  })),
].filter((item) => item.host);

let renderer;
let disposed = false;
let contextLost = false;
let runtimeAlert;
const loader = new GLTFLoader();

function report(message, retry) {
  const root = document.querySelector(".market-center-world") || document.body;
  if (!runtimeAlert) {
    runtimeAlert = document.createElement("div");
    runtimeAlert.className = "mc-3d-runtime-alert";
    runtimeAlert.setAttribute("role", "alert");
    runtimeAlert.setAttribute("aria-live", "assertive");
    root.prepend(runtimeAlert);
  }
  runtimeAlert.replaceChildren();
  const text = document.createElement("span");
  text.textContent = message;
  runtimeAlert.append(text);
  if (retry) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Retry 3D loading";
    button.addEventListener("click", retry, { once: true });
    runtimeAlert.append(button);
  }
}

function clearReport() {
  runtimeAlert?.remove();
  runtimeAlert = null;
}

function createScene(target) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(target.kind === "hero" ? 37 : 42, 1, 0.1, 100);
  camera.position.set(0, 0.12, target.kind === "hero" ? 5.8 : 4.6);
  scene.add(new HemisphereLight(0xc7eaff, 0x07172b, 2.1));
  const key = new DirectionalLight(0xffd58b, 3.0);
  key.position.set(3, 4, 5);
  scene.add(key);
  const fill = new DirectionalLight(0x49c9ef, 1.8);
  fill.position.set(-4, 1, 2);
  scene.add(fill);
  target.scene = scene;
  target.camera = camera;
  target.modelRoot = null;
  target.drag = { active: false, x: 0, y: 0 };
  target.velocity = { x: 0, y: 0 };
  target.host.dataset.mc3dStatus = "loading";
  target.host.dataset.mc3dModel = target.model;
  target.host.classList.add("mc-3d-host");
  target.host.style.touchAction = "pan-y";
}

function loadTarget(target) {
  if (target.loadStarted || disposed) return;
  target.loadStarted = true;
  target.host.dataset.mc3dStatus = "model-loading";
  const modelUrl = new URL("/assets/market-library/models/" + target.model + ".glb", window.location.origin).href;
  loader.load(modelUrl, (gltf) => {
    try {
      const imported = gltf.scene;
      if (!imported) throw new Error("GLB has no default scene");
      const bounds = new Box3().setFromObject(imported);
      const size = bounds.getSize(new Vector3());
      const center = bounds.getCenter(new Vector3());
      const maxDimension = Math.max(size.x, size.y, size.z);
      if (!Number.isFinite(maxDimension) || maxDimension <= 0) throw new Error("GLB has empty or invalid geometry bounds");
      let meshCount = 0;
      imported.traverse((object) => {
        if (!object.isMesh) return;
        meshCount += 1;
        if (!object.geometry?.attributes?.position?.count) throw new Error("GLB contains a mesh without vertex positions");
        object.frustumCulled = true;
        object.castShadow = false;
        object.receiveShadow = false;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) if (material) material.needsUpdate = true;
      });
      if (meshCount < 17) throw new Error("GLB is not an approved original Market Center model: expected at least 17 independent mesh parts, received " + meshCount);
      imported.position.sub(center);
      imported.scale.setScalar((target.kind === "hero" ? 2.7 : 2.35) / maxDimension);
      target.modelRoot = imported;
      target.scene.add(imported);
      target.host.dataset.mc3dStatus = "ready";
      target.host.dataset.mc3dLoaded = target.model;
      target.host.dataset.mc3dMeshes = String(meshCount);
      target.host.dataset.mc3dLoadBytes = String(gltf.parser?.json?.buffers?.[0]?.byteLength || 0);
      clearReport();
    } catch (error) {
      target.host.dataset.mc3dStatus = "model-setup-error";
      target.host.dataset.mc3dError = String(error?.message || error);
      report("3D model validation failed for " + target.model + ". The original asset was not replaced.", () => loadTargetRetry(target));
      console.error("Market Center GLB validation failed:", target.model, error);
    }
  }, (event) => {
    if (event.total > 0) target.host.dataset.mc3dProgress = String(Math.round(event.loaded / event.total * 100));
  }, (error) => {
    target.host.dataset.mc3dStatus = "model-error";
    target.host.dataset.mc3dError = String(error?.message || error);
    report("Unable to load the approved 3D asset " + target.model + ". Check its network response and GLB integrity.", () => loadTargetRetry(target));
    console.error("Market Center GLB request failed:", modelUrl, error);
  });
}

function loadTargetRetry(target) {
  target.loadStarted = false;
  delete target.host.dataset.mc3dError;
  loadTarget(target);
}

function attachInteraction(target) {
  const host = target.host;
  host.addEventListener("pointerdown", (event) => {
    if (!target.modelRoot || event.button > 0) return;
    target.drag.active = true;
    target.drag.x = event.clientX;
    target.drag.y = event.clientY;
    try { host.setPointerCapture(event.pointerId); } catch {}
  });
  host.addEventListener("pointermove", (event) => {
    if (!target.drag.active || !target.modelRoot) return;
    const dx = event.clientX - target.drag.x;
    const dy = event.clientY - target.drag.y;
    target.drag.x = event.clientX;
    target.drag.y = event.clientY;
    target.host.dataset.mc3dTouchMoves = String(Number(target.host.dataset.mc3dTouchMoves || 0) + 1);
    target.velocity.y += dx * 0.006;
    target.velocity.x += dy * 0.004;
    target.modelRoot.rotation.y += dx * 0.006;
    target.modelRoot.rotation.x = Math.max(-0.55, Math.min(0.55, target.modelRoot.rotation.x + dy * 0.004));
  });
  const stop = () => { target.drag.active = false; };
  host.addEventListener("pointerup", stop);
  host.addEventListener("pointercancel", stop);
  host.addEventListener("lostpointercapture", stop);
  host.dataset.mc3dAutoRotate = "disabled";
}

function resizeRenderer() {
  if (!renderer || disposed) return;
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
  renderer.setSize(width, height, false);
}

function renderFrame() {
  if (!renderer || disposed || contextLost || document.visibilityState === "hidden") return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, width, height);
  renderer.clear(true, true, true);
  renderer.setScissorTest(true);
  for (const target of targets) {
    if (!target.modelRoot || !target.host.isConnected) continue;
    const rect = target.host.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2 || rect.bottom <= 0 || rect.top >= height || rect.right <= 0 || rect.left >= width) continue;
    const left = Math.max(0, rect.left);
    const right = Math.min(width, rect.right);
    const top = Math.max(0, rect.top);
    const bottom = Math.min(height, rect.bottom);
    const viewportWidth = right - left;
    const viewportHeight = bottom - top;
    if (viewportWidth < 2 || viewportHeight < 2) continue;
    target.camera.aspect = rect.width / rect.height;
    target.camera.updateProjectionMatrix();
    renderer.setViewport(left, height - bottom, viewportWidth, viewportHeight);
    renderer.setScissor(left, height - bottom, viewportWidth, viewportHeight);
    renderer.render(target.scene, target.camera);
    target.host.dataset.mc3dRenderedFrame = String(renderer.info.render.frame);
  }
}

function dispose() {
  if (disposed) return;
  disposed = true;
  renderer?.setAnimationLoop(null);
  for (const target of targets) {
    target.host.removeAttribute("data-mc3dRenderedFrame");
    target.scene?.traverse((object) => {
      object.geometry?.dispose?.();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
        material.dispose?.();
      }
    });
  }
  renderer?.dispose();
}

function start() {
  if (!targets.length) throw new Error("No Market Center 3D hosts were found");
  const canvas = document.createElement("canvas");
  canvas.id = "mc-3d-shared-canvas";
  canvas.className = "mc-3d-canvas";
  canvas.dataset.mc3dRenderer = "three-webgl-shared";
  canvas.dataset.mc3dContextCount = "1";
  canvas.dataset.mc3dAutoRotate = "disabled";
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);

  renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
    preserveDrawingBuffer: true,
    failIfMajorPerformanceCaveat: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = true;

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    contextLost = true;
    targets.forEach((target) => { target.host.dataset.mc3dStatus = "context-lost"; });
    report("The browser lost the shared WebGL context. Rendering is paused until the browser restores it.");
  }, false);
  canvas.addEventListener("webglcontextrestored", () => {
    contextLost = false;
    resizeRenderer();
    targets.forEach((target) => {
      if (target.modelRoot) target.host.dataset.mc3dStatus = "ready";
    });
    clearReport();
  }, false);

  targets.forEach((target) => {
    createScene(target);
    attachInteraction(target);
  });

  const observer = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = targets.find((item) => item.host === entry.target);
          if (target) loadTarget(target);
        }
      }, { rootMargin: "220px 0px" })
    : null;

  for (const target of targets) {
    if (observer) observer.observe(target.host);
    else loadTarget(target);
  }
  if (!observer || targets[0]?.host.getBoundingClientRect().bottom > 0) loadTarget(targets[0]);

  window.addEventListener("resize", resizeRenderer, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resizeRenderer();
  });
  window.addEventListener("pagehide", dispose, { once: true });
  renderer.setAnimationLoop(renderFrame);
  document.documentElement.classList.add("mc-3d-library-ready");
  window.__EMERIONA_MARKET_3D__ = {
    rendererCount: 1,
    targetCount: targets.length,
    models: targets.map((target) => target.model),
  };
}

try {
  start();
} catch (error) {
  console.error("Market Center shared 3D runtime failed:", error);
  report("The shared 3D renderer could not initialize. The original approved images remain visible; no substitute models were generated.");
  targets.forEach((target) => { target.host.dataset.mc3dStatus = "webgl-error"; });
}
