# EMERIONA Market Center Homepage v2

A self-contained responsive homepage prototype created as an isolated addition to the existing Market Center work.

## Files
- `emeriona-market-homepage-v2.html` — semantic page structure and bilingual labels (English primary, Arabic directly below).
- `emeriona-market-homepage-v2.css` — responsive navy/royal-blue, cyan and gold visual system; CSS-built hero illustration; mobile navigation and reduced-motion support.
- `emeriona-market-homepage-v2.js` — mobile navigation and live filtering of the ten Market World destination cards.

## Preview
Open this file through the repository's existing web preview/dev server:
`apps/web/market-center/emeriona-market-homepage-v2.html`

## Integration notes
- This is an isolated prototype entry point. It does not replace `index.html`, alter the production homepage, or deploy to Cloudflare.
- The hero scene is a CSS illustration, **not** a GLTF model and not a Three.js scene.
- The live catalog panel intentionally contains no sample listings, invented prices, or fabricated partners. Connect it only to approved catalog API data.
- Navigation links to the existing Home and Discovery pages; category cards link to their own in-page anchors.
- Before adopting it as the canonical Market Center page, run the project's build, accessibility, responsive, WebGL/GLTF, and real Android touch checks. Confirm the tested commit SHA matches the preview deployment SHA.
- No dependencies or CDN imports were added.
