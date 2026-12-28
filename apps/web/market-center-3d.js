import { ACESFilmicToneMapping, Box3, BoxGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, IcosahedronGeometry, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, OctahedronGeometry, PerspectiveCamera, PointLight, SRGBColorSpace, Scene, SphereGeometry, TorusGeometry, TorusKnotGeometry, Vector3, WebGLRenderer } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";


const worldDefinitions = {
  products: { geometry: "box", scale: [1.15, 1.15, 1.15], color: 0xd7ad42, accent: 0x4bc9e8 },
  services: { geometry: "knot", scale: [1.05, 1.05, 1.05], color: 0x4cc9e7, accent: 0xe6bd55 },
  platforms: { geometry: "stack", scale: [1.05, 1.05, 1.05], color: 0x4cc9e7, accent: 0xe6bd55 },
  solutions: { geometry: "nodes", scale: [1.1, 1.1, 1.1], color: 0xe4b84e, accent: 0x5bd3e9 },
  digital: { geometry: "core", scale: [1.1, 1.1, 1.1], color: 0x9c7cf0, accent: 0x54d5e7 },
  experts: { geometry: "rings", scale: [1.1, 1.1, 1.1], color: 0xe4bd5c, accent: 0x5bd1e6 },
  businesses: { geometry: "towers", scale: [1.1, 1.1, 1.1], color: 0x54c9e4, accent: 0xe6b94c },
  partners: { geometry: "orbit", scale: [1.1, 1.1, 1.1], color: 0xe4bb52, accent: 0x5bcce7 },
  offers: { geometry: "gift", scale: [1.1, 1.1, 1.1], color: 0xe8ba48, accent: 0x56cde7 },
  opportunities: { geometry: "gateway", scale: [1.1, 1.1, 1.1], color: 0x54cde8, accent: 0xe8bd52 }
};

function makeMaterial(color, metalness = .72, roughness = .22) {
  return new MeshStandardMaterial({ color, metalness, roughness, emissive: color, emissiveIntensity: .12 });
}

function buildWorldModel(kind) {
  const config = worldDefinitions[kind] || worldDefinitions.products;
  const group = new Group();
  const gold = makeMaterial(config.color);
  const cyan = makeMaterial(config.accent, .55, .25);
  const darkGlass = new MeshPhysicalMaterial({ color: 0x0b3760, metalness: .35, roughness: .12, transmission: .22, transparent: true, opacity: .82 });
  const add = (geometry, material, position = [0,0,0], scale = [1,1,1]) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...position); mesh.scale.set(...scale); group.add(mesh); return mesh;
  };
  const ring = (radius, tube, material, rotation = [Math.PI/2,0,0]) => {
    const mesh = add(new TorusGeometry(radius, tube, 12, 96), material);
    mesh.rotation.set(...rotation); return mesh;
  };

  switch (config.geometry) {
    case "box":
      add(new BoxGeometry(1.45,1.45,1.45), darkGlass);
      add(new BoxGeometry(1.52,.07,1.52), gold, [0,.76,0]);
      add(new BoxGeometry(1.52,.07,1.52), cyan, [0,-.76,0]);
      ring(1.22,.025,gold,[.7,.3,.2]); break;
    case "knot":
      add(new TorusKnotGeometry(.72,.2,180,18,2,5), gold);
      ring(1.15,.035,cyan,[.5,.4,.1]); break;
    case "stack":
      for (let i=0;i<3;i++) add(new BoxGeometry(1.5-i*.18,.22,1.25-i*.16), i%2?cyan:gold, [0,(i-1)*.48,0]);
      add(new BoxGeometry(.12,1.55,.12), darkGlass); break;
    case "nodes":
      [[-.72,-.48,0],[.72,-.48,0],[0,.72,0]].forEach(p=>add(new SphereGeometry(.23,32,24),gold,p));
      [[-.36,.12,0],[.36,.12,0],[0,-.1,.05]].forEach((p,i)=>add(new CylinderGeometry(.045,.045,.9,12),cyan,p,[1.57,0,i===0?-.65:i===1?.65:0]));
      add(new OctahedronGeometry(.36,1),darkGlass,[0,0,.18]); break;
    case "core":
      add(new IcosahedronGeometry(.8,2),darkGlass);
      ring(1.12,.045,cyan,[.2,.5,.1]); ring(.95,.025,gold,[1.2,.3,.5]);
      add(new OctahedronGeometry(.22,1),gold,[0,0,0]); break;
    case "rings":
      add(new SphereGeometry(.5,48,32),darkGlass,[0,-.25,0]);
      ring(.82,.045,gold,[.2,.4,.1]); ring(.98,.035,cyan,[1.2,.1,.3]);
      add(new SphereGeometry(.18,24,16),gold,[0,1,0]); break;
    case "towers":
      [[-.55,.0,.0],[.25,.2,0],[.8,-.15,0]].forEach((p,i)=>add(new BoxGeometry(.42,1.25+i*.25,.48),i===1?cyan:darkGlass,[p[0],p[1],p[2]]));
      ring(1.1,.025,gold,[Math.PI/2,0,0]); break;
    case "orbit":
      add(new SphereGeometry(.45,40,32),darkGlass);
      [0,1,2].forEach(i=>ring(.9+i*.12,.035,i===1?gold:cyan,[.5+i*.55,.3+i*.2,.2]));
      [[-.9,.2,0],[.85,-.2,0],[0,.95,.1]].forEach(p=>add(new SphereGeometry(.16,24,16),gold,p)); break;
    case "gift":
      add(new BoxGeometry(1.25,1.05,1.05),darkGlass);
      add(new BoxGeometry(1.32,.16,1.12),gold);
      add(new BoxGeometry(.18,1.16,1.16),cyan);
      add(new TorusGeometry(.28,.075,12,32,Math.PI*1.8),gold,[0,.68,0]);
      add(new TorusGeometry(.28,.075,12,32,Math.PI*1.8),gold,[.25,.68,0],[0,0,Math.PI]); break;
    case "gateway":
      add(new BoxGeometry(1.5,1.5,.18),darkGlass);
      add(new BoxGeometry(.8,1.1,.24),makeMaterial(0x07182f),[0,-.2,.12]);
      add(new TorusGeometry(.72,.06,12,64,Math.PI),gold,[0,0,0],[0,0,Math.PI]);
      ring(1.18,.025,cyan,[Math.PI/2,0,0]); break;
  }
  group.scale.set(...config.scale);
  return group;
}

async function startMarketWorld3D() {
  // Three.js and GLTFLoader are bundled into this same-origin asset at build time.
  document.documentElement.classList.add("mc-3d-library-ready");
  const gltfLoader = new GLTFLoader();

  const targets = [
    { host: document.querySelector(".mc-flagship-panorama"), kind: "hero" },
    ...[...document.querySelectorAll(".mc-world-art")].map(host => ({
      host,
      kind: Object.keys(worldDefinitions).find(key => host.closest(".mc-world-card")?.classList.contains("mc-world-" + key)) || "products"
    }))
  ].filter(item => item.host);

  // Keep only scenes near the viewport alive. Leaving the viewport releases
  // the WebGL context; re-entering creates it again. This avoids accumulating
  // up to eleven simultaneous GPU contexts on mobile browsers.
  const activeScenes = new WeakMap();
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      const target = targets.find(item => item.host === entry.target);
      if (!target) return;
      if (entry.isIntersecting) {
        if (!activeScenes.has(entry.target)) {
          const cleanup = createScene(target.host, target.kind);
          if (cleanup) activeScenes.set(entry.target, cleanup);
        }
      } else {
        const cleanup = activeScenes.get(entry.target);
        if (cleanup) {
          cleanup();
          activeScenes.delete(entry.target);
        }
      }
    });
  }, { rootMargin: "0px" });

  targets.forEach(({host}) => {
    host.classList.add("mc-3d-host");
    observer.observe(host);
  });

  function showSceneError(host, message) { let notice=host.querySelector(".mc-3d-status"); if(!notice){notice=document.createElement("span");notice.className="mc-3d-status";host.append(notice);} notice.textContent=message;notice.setAttribute("role","status"); }

  function createScene(host, kind) {
    if (host.dataset.mc3dReady) return null;
    host.dataset.mc3dReady = "true";
    const canvas = document.createElement("canvas");
    canvas.className = "mc-3d-canvas";
    canvas.setAttribute("aria-label", kind === "hero" ? "Interactive 3D global commerce scene. Drag to rotate." : "Interactive 3D market world. Drag to rotate.");
    canvas.setAttribute("role", "img");
    canvas.style.pointerEvents = "auto";
    canvas.dataset.mc3dTouch = "enabled";
    host.append(canvas);
    let renderer;
    try {
      renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    } catch (error) {
      host.dataset.mc3dStatus = "webgl-error";
      canvas.remove();
      const notice = document.createElement("span");
      notice.className = "mc-3d-status";
      notice.textContent = "WebGL unavailable: " + (error?.message || "renderer initialization failed");
      host.append(notice);
      console.error("Market 3D: WebGL renderer initialization failed for", kind, error);
      return null;
    }
    host.dataset.mc3dStatus = "initializing";
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    renderer.setSize(host.clientWidth, host.clientHeight, false);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    const scene = new Scene();
    const camera = new PerspectiveCamera(kind === "hero" ? 37 : 42, host.clientWidth / Math.max(1,host.clientHeight), .1, 100);
    camera.position.set(kind === "hero" ? 0 : 0, .15, kind === "hero" ? 5.5 : 4.2);
    scene.add(new HemisphereLight(0xaadfff,0x07152e,2.0));
    const key = new DirectionalLight(0xffd47a,3.2); key.position.set(3,4,5); scene.add(key);
    const rim = new PointLight(0x28bdf0,30,10); rim.position.set(-3,1,2); scene.add(rim);
    const model = new Group();
    host.dataset.mc3dStatus = "model-loading";
    const modelName = kind === "hero" ? "world-hub" : kind;
    const modelUrl = new URL("../assets/market-library/models/" + modelName + ".glb", window.location.href).href;
    let disposed = false;
    const disposeObject3D = root => {
      root.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        if (!object.material) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => {
          Object.values(material).forEach(value => { if (value && value.isTexture) value.dispose(); });
          material.dispose();
        });
      });
    };
    gltfLoader.load(modelUrl, gltf => {
      if (disposed) { disposeObject3D(gltf.scene); return; }
      try {
        const imported = gltf.scene;
        const bounds = new Box3().setFromObject(imported);
        const center = bounds.getCenter(new Vector3());
        imported.position.sub(center);
        const size = bounds.getSize(new Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        imported.scale.setScalar((kind === "hero" ? 2.65 : 2.35) / maxDim);
        imported.traverse(object => { if (!object.isMesh) return; object.castShadow = true; object.receiveShadow = true; if (object.material) { object.material.envMapIntensity = 1.15; object.material.needsUpdate = true; } });
        model.add(imported);
        host.dataset.mc3dStatus = "ready";
        host.dataset.mc3dLoaded = modelName;
        host.dataset.mc3dMeshes = String(imported.children.length);
        const status = host.querySelector(".mc-3d-status"); if (status) status.remove();
      } catch (error) { host.dataset.mc3dStatus = "model-setup-error"; showSceneError(host, "Model setup failed: " + (error?.message || error)); console.error("Market 3D: model setup failed for", modelName, error); }
    }, progress => { if (progress.total) host.dataset.mc3dProgress = String(Math.round(progress.loaded / progress.total * 100)); }, error => {
      host.dataset.mc3dStatus = "model-error"; showSceneError(host, "GLTF load failed: " + modelName); console.error("Market 3D: GLTF model failed to load for", modelName, error);
    });
    scene.add(model);
    canvas.dataset.mc3dScene = kind;
    canvas.dataset.mc3dRenderer = "three-webgl";
    let dragging=false, lastX=0,lastY=0, velocityX=.002,velocityY=.001;
    canvas.addEventListener("pointerdown",e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;canvas.setPointerCapture(e.pointerId);canvas.dataset.mc3dDragging="true";});
    canvas.addEventListener("pointermove",e=>{if(!dragging)return;canvas.dataset.mc3dTouchMoves=String(Number(canvas.dataset.mc3dTouchMoves||0)+1);velocityY+=(e.clientX-lastX)*.0009;velocityX+=(e.clientY-lastY)*.0009;lastX=e.clientX;lastY=e.clientY;});
    const stop=()=>{dragging=false;delete canvas.dataset.mc3dDragging;};
    canvas.addEventListener("pointerup",stop);canvas.addEventListener("pointercancel",stop);
    let frame = 0;
    const resize = new ResizeObserver(() => {
      const width = host.clientWidth, height = host.clientHeight;
      if (!width || !height || disposed) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    });
    resize.observe(host);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      disposeObject3D(model);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      delete host.dataset.mc3dReady;
      delete host.dataset.mc3dLoaded;
      delete host.dataset.mc3dMeshes;
      host.dataset.mc3dStatus = "suspended";
    };
    function animate() {
      if (disposed) return;
      if (!host.isConnected) { cleanup(); return; }
      if (!reduced && !dragging) {
        model.rotation.y += .0025 + velocityY;
        model.rotation.x = Math.max(-.35, Math.min(.35, model.rotation.x + velocityX * .15));
        velocityX *= .97;
        velocityY *= .97;
      }
      try {
        renderer.render(scene, camera);
        // Test-only pixel proof runs synchronously before the browser presents
        // and clears the default framebuffer. It is disabled in production.
        if (window.__MC3D_PROOF__) {
          const gl = renderer.getContext();
          const width = canvas.width, height = canvas.height;
          const pixels = new Uint8Array(width * height * 4);
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          let renderedPixels = 0;
          for (let index = 3; index < pixels.length; index += 4) {
            if (pixels[index] > 8) renderedPixels += 1;
          }
          host.dataset.mc3dRenderedPixels = String(renderedPixels);
        }
      } catch (error) {
        host.dataset.mc3dStatus = "render-error";
        console.error("Market 3D render failed for", kind, error);
        cleanup();
        return;
      }
      frame = requestAnimationFrame(animate);
    }
    animate();
    return cleanup;
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",startMarketWorld3D,{once:true});
else startMarketWorld3D();
