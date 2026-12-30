let started = false;
let attempt = 0;

function showLoadFailure(error) {
  document.documentElement.classList.add("mc-3d-unavailable");
  const root = document.querySelector(".market-center-world") || document.body;
  let notice = document.querySelector(".mc-3d-runtime-alert");
  if (!notice) {
    notice = document.createElement("div");
    notice.className = "mc-3d-runtime-alert";
    notice.setAttribute("role", "alert");
    notice.setAttribute("aria-live", "assertive");
    root.prepend(notice);
  }
  notice.replaceChildren();
  const message = document.createElement("span");
  message.textContent = "The same-origin 3D runtime failed to load. The approved source artwork is retained; 3D verification is blocked.";
  notice.append(message);
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Retry 3D loading";
  retry.addEventListener("click", () => {
    started = false;
    attempt += 1;
    loadMarketCenter3D();
  }, { once: true });
  notice.append(retry);
  document.querySelectorAll(".mc-world-art,.mc-flagship-panorama").forEach((host) => {
    host.dataset.mc3dStatus = "bundle-error";
  });
  console.error("Market Center: same-origin 3D bundle failed to load.", error);
}

function loadMarketCenter3D() {
  if (started) return;
  started = true;
  import("./assets/market-center-3d.bundle.js?retry=" + attempt).catch(showLoadFailure);
}

function observeFlagship() {
  const hero = document.querySelector(".mc-flagship-panorama");
  if (!hero || !("IntersectionObserver" in window)) {
    loadMarketCenter3D();
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    loadMarketCenter3D();
  }, { rootMargin: "220px 0px" });
  observer.observe(hero);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", observeFlagship, { once: true });
} else {
  observeFlagship();
}
