# Oak Maker — a peer agentic website

Live site (once GitHub Pages is enabled): https://ajeesh1987.github.io/oak-maker-agent/
Peer agent address: https://ajeesh1987.github.io/oak-maker-agent/oak_maker
Calling shop: https://ajeesh1987.github.io/open-agentic-atelier/shop.html

Oak Maker is the workshop behind the Atelier furniture shop, published as its
own standalone agentic website so another site can call it cross-origin.
A calling website asks its visitor for consent, fetches
`agent-manifest.json`, selects the exact `oak_maker` network, validates
`oak-maker.network.json`, and runs the maker agents locally in the visitor
browser. The visitor AI key and private context are never sent here, and a
quote reserves nothing: a human approves the final offer at the shop.

## Files

- `index.html` — workshop page with a maker quote form
- `agent-manifest.json` — Profile 0.3 manifest, networks array with
  name `oak_maker`, front_man `maker_front`, hocon `oak-maker.network.json`
- `oak-maker.network.json` — Neuro SAN shaped network (metadata + tools),
  with published quote rules for peer callers
- `links.json` — peer link map back to the Atelier shop
- `runtime.js` — deterministic quote runtime, no key, no backend
- `validator.html` — Profile 0.3 checks for this site

## Run locally

Serve the folder as static files, for example `python3 -m http.server 8000`,
then open `http://localhost:8000/`. Opening with `file://` will block fetch.

## Deploy

Create a GitHub repo named `oak-maker-agent`, push these files to `main`,
then enable GitHub Pages from the `main` branch root. GitHub Pages serves
the public JSON with CORS, so peer sites can fetch the manifest and network.

MIT licence, same as the Atelier shop.
