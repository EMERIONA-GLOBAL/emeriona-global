let started = false;

function showLoadFailure(error) {
  document.documentElement.classList.add("mc-3d-unavailable");
  document.querySelectorAll(".mc-world-art,.mc-flagship-panorama").forEach((host) => {
    host.dataset.mc3dStatus = "bundle-error";
    const notice = document.createElement("span");
    notice.className = "mc-3d-status";
    notice.setAttribute("role", "status");
    notice.textContent = "3D runtime could not be loaded. Please retry after refreshing.";
    host.append(notice);
  });
  console.error("Market Center: same-origin 3D bundle failed to load.", error);
}

function loadMarketCenter3D() {
  if (started) return;
  started = true;
  import("./assets/market-center-3d.bundle.js").catch(showLoadFailure);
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
