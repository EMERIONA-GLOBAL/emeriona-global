(() => {
  const menu = document.querySelector(".mc2-menu");
  const nav = document.querySelector("#mc2-nav");
  if (menu && nav) menu.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") !== "true";
    menu.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("is-open", open);
  });

  const form = document.querySelector("#mc2-search-form");
  const input = document.querySelector("#mc2-search-input");
  const cards = [...document.querySelectorAll("#mc2-world-grid .mc2-world")];
  const empty = document.querySelector("#mc2-no-results");
  const applySearch = () => {
    const query = (input?.value || "").trim().toLocaleLowerCase();
    let visible = 0;
    for (const card of cards) {
      const haystack = (card.textContent + " " + (card.dataset.search || "")).toLocaleLowerCase();
      const match = !query || haystack.includes(query);
      card.hidden = !match;
      if (match) visible++;
    }
    if (empty) empty.hidden = visible !== 0;
  };
  form?.addEventListener("submit", event => {
    event.preventDefault();
    applySearch();
    document.querySelector("#mc2-markets")?.scrollIntoView({ behavior: "smooth" });
  });
  input?.addEventListener("input", applySearch);
})();