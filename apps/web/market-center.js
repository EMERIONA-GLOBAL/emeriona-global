(() => {
  const catalog = document.getElementById("mc-catalog-items");
  const search = document.getElementById("mc-search");
  const clear = document.getElementById("mc-search-clear");
  const sort = document.getElementById("mc-sort");
  const count = document.getElementById("mc-results-count");
  if (!catalog) return;

  const state = { filter: "all", query: "", sort: "featured", items: [], loading: false, error: "" };
  let requestController;
  let previousFocus = null;
  let detailRequestId = 0;

  function closeDetails() {
    detailRequestId += 1;
    const panel = document.getElementById("mc-item-dialog");
    if (panel) panel.classList.remove("open");
    if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
  }

  document.addEventListener("keydown", event => {
    const panel = document.getElementById("mc-item-dialog");
    if (!panel?.classList.contains("open")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeDetails();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...panel.querySelectorAll('button:not([disabled]):not([tabindex="-1"]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')];
    if (!focusable.length) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  });

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function render() {
    catalog.replaceChildren();
    catalog.setAttribute("aria-busy", String(state.loading));
    if (state.loading) {
      catalog.append(element("div", "market-empty", ""));
      const empty = catalog.firstElementChild;
      empty.append(element("strong", "", "Loading Market."));
      empty.append(element("span", "", "Connecting to the live commercial catalog…"));
      count.textContent = "Loading live catalog…";
      return;
    }
    if (state.error) {
      const empty = element("div", "market-empty");
      empty.append(element("strong", "", "Market catalog unavailable."));
      empty.append(element("span", "", state.error));
      catalog.append(empty);
      count.textContent = "Catalog connection unavailable";
      return;
    }

    let items = [...state.items];
    if (state.sort === "name") items.sort((a, b) => String(a.name).localeCompare(String(b.name)));
    if (state.sort === "new") items.sort((a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)));
    count.textContent = items.length + (items.length === 1 ? " published offering" : " published offerings");

    if (!items.length) {
      const empty = element("div", "market-empty");
      empty.append(element("strong", "", "The Market catalog is ready."));
      empty.append(element("span", "", "No published and commercially eligible offerings match this selection. Real entries appear automatically after approval and publication."));
      catalog.append(empty);
      return;
    }

    for (const item of items) {
      const card = element("article", "market-card");
      card.dataset.marketItemId = String(item.id);
      const media = element("div", "market-card-media");
      media.append(element("span", "", String(item.type || "offering").toUpperCase()));
      const body = element("div", "market-card-body");
      body.append(element("small", "", item.partner || "EMERIONA GLOBAL"));
      body.append(element("h4", "", item.name || "Untitled offering"));
      body.append(element("p", "", "Published through the EMERIONA commercial catalog."));
      const meta = element("div", "market-card-meta");
      meta.append(element("span", "", item.status || "PUBLISHED"));
      const details = element("button", "", "View details →");
      details.type = "button";
      details.addEventListener("click", () => openDetails(item));
      meta.append(details);
      body.append(meta);
      card.append(media, body);
      catalog.append(card);
    }
  }

  async function load() {
    if (requestController) requestController.abort();
    const controller = new AbortController();
    requestController = controller;
    state.loading = true;
    state.error = "";
    render();
    try {
      const params = new URLSearchParams({ filter: state.filter, limit: "100" });
      if (state.query.trim()) params.set("q", state.query.trim());
      const response = await fetch("/api/v1/market/catalog?" + params.toString(), {
        headers: { accept: "application/json" },
        signal: controller.signal
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || "Market catalog request failed.");
      state.items = Array.isArray(payload?.data?.items) ? payload.data.items : [];
    } catch (error) {
      if (controller.signal.aborted || error?.name === "AbortError") return;
      state.items = [];
      state.error = error instanceof Error ? error.message : "Market catalog request failed.";
    } finally {
      if (controller.signal.aborted) return;
      state.loading = false;
      render();
    }
  }

  async function openDetails(item) {
    let panel = document.getElementById("mc-item-dialog");
    if (!panel) {
      panel = element("section", "market-item-detail");
      panel.id = "mc-item-dialog";
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      panel.setAttribute("aria-labelledby", "mc-detail-title");
      const backdrop = element("button", "market-item-detail-backdrop");
      backdrop.type = "button";
      backdrop.tabIndex = -1;
      backdrop.setAttribute("aria-label", "Close details");
      const surface = element("div", "market-item-detail-panel");
      const close = element("button", "market-item-detail-close", "×");
      close.type = "button";
      close.setAttribute("aria-label", "Close details");
      close.addEventListener("click", closeDetails);
      backdrop.addEventListener("click", closeDetails);
      const content = element("div");
      content.id = "mc-item-detail-content";
      surface.append(close, content);
      panel.append(backdrop, surface);
      document.body.append(panel);
    }
    previousFocus = document.activeElement;
    const currentDetailRequest = ++detailRequestId;
    const content = panel.querySelector("#mc-item-detail-content");
    content.replaceChildren();
    content.append(element("p", "eyebrow", "EMERIONA MARKET • LIVE ENTITY"));
    const heading = element("h3", "", item.name || "Market offering");
    heading.id = "mc-detail-title";
    content.append(heading);
    const meta = element("div", "market-item-detail-meta");
    meta.append(element("span", "", item.type || "Offering"), element("span", "", item.status || "PUBLISHED"), element("span", "", item.partner || "EMERIONA GLOBAL"));
    content.append(meta);
    content.append(element("p", "", "Loading the persisted catalog entity…"));
    panel.classList.add("open");
    panel.querySelector(".market-item-detail-close")?.focus();

    if (item.type === "offer") {
      content.lastElementChild.textContent = "This offer is published in the live catalog. Detailed offer terms and transaction actions are not exposed by the current public entity-query API.";
      return;
    }
    try {
      const endpoint = item.type === "product" ? "/api/v1/products/query?id=" : "/api/v1/services/query?id=";
      const response = await fetch(endpoint + encodeURIComponent(item.id), { headers: { accept: "application/json" } });
      const payload = await response.json();
      if (currentDetailRequest !== detailRequestId || !panel.classList.contains("open")) return;
      if (!response.ok) throw new Error(payload?.error?.message || "Entity query failed.");
      const entity = payload?.data?.product || payload?.data?.service;
      const categories = Array.isArray(payload?.data?.categories) ? payload.data.categories : [];
      content.replaceChildren();
      content.append(element("p", "eyebrow", "EMERIONA MARKET • LIVE ENTITY"));
      const title = element("h3", "", entity?.name || item.name || "Market offering");
      title.id = "mc-detail-title";
      content.append(title);
      const detailMeta = element("div", "market-item-detail-meta");
      detailMeta.append(element("span", "", item.type), element("span", "", entity?.status || item.status || "PUBLISHED"), element("span", "", entity?.partnerId ? "Partner-linked" : "EMERIONA-managed"));
      content.append(detailMeta);
      const relations = element("div", "market-item-detail-relations");
      relations.append(element("strong", "", "Categories"));
      const categoryList = element("div");
      if (categories.length) categories.forEach(category => categoryList.append(element("span", "", category.name)));
      else categoryList.append(element("span", "", "No category assigned"));
      relations.append(categoryList);
      content.append(relations);
      const inquiry = element("a", "market-panel-action", "Make an inquiry →");
      inquiry.href = "mailto:emeriona.global@gmail.com?subject=" + encodeURIComponent("Market inquiry: " + (entity?.name || item.name || item.id));
      content.append(inquiry);
    } catch (error) {
      if (currentDetailRequest !== detailRequestId || !panel.classList.contains("open")) return;
      content.append(element("p", "", error instanceof Error ? error.message : "Entity details could not be loaded."));
    }
  }

  document.querySelectorAll("[data-mc-filter]").forEach(button => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.mcFilter || "all";
      document.querySelectorAll("[data-mc-filter]").forEach(candidate => {
        const active = candidate === button;
        candidate.classList.toggle("active", active);
        candidate.setAttribute("aria-pressed", String(active));
      });
      load();
    });
  });

  document.querySelectorAll("[data-mc-filter-link]").forEach(link => {
    link.addEventListener("click", () => {
      const filter = link.dataset.mcFilterLink;
      const button = document.querySelector('[data-mc-filter="' + filter + '"]');
      if (button) button.click();
    });
  });

  search?.addEventListener("input", () => {
    state.query = search.value;
    load();
  });
  clear?.addEventListener("click", () => {
    state.query = "";
    if (search) search.value = "";
    load();
    search?.focus();
  });
  sort?.addEventListener("change", () => {
    state.sort = sort.value;
    render();
  });

  load();
})();
