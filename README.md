# Atelier — Open Agentic Furniture

[![Live site](https://img.shields.io/badge/live-GitHub%20Pages-2f4638)](https://ajeesh1987.github.io/open-agentic-atelier/)
[![Validator](https://img.shields.io/badge/validator-Profile%200.3%20PASS-2f4638)](https://ajeesh1987.github.io/open-agentic-atelier/validator.html)
[![Licence](https://img.shields.io/badge/licence-MIT-a85d3b)](LICENSE)

A furniture store agents can shop, with you in control: three connected
businesses, six agents, one complete offer, and a human approval gate
before anything is reserved.

- **Live site:** https://ajeesh1987.github.io/open-agentic-atelier/
- **Repository:** https://github.com/ajeesh1987/open-agentic-atelier
- **Shop:** https://ajeesh1987.github.io/open-agentic-atelier/shop.html
- **Validator:** https://ajeesh1987.github.io/open-agentic-atelier/validator.html

Built for the Cognizant Open Agentic Web Challenge. Plain HTML, CSS and
JavaScript on static hosting. No backend, no build step, no database.

## Demo path

1. **Door-fit test:** open
   [Will it fit through 72 cm?](https://ajeesh1987.github.io/open-agentic-atelier/shop.html?test=door72#agent-offer).
   The Oak Desk 140 is selected and the agents run automatically. It
   needs a 78 cm door, so they stop before making an offer and suggest
   three pieces that fit a 72 cm door. Nothing is reserved.
2. **Negotiation test:** open
   [Can you get it under €450?](https://ajeesh1987.github.io/open-agentic-atelier/shop.html?test=under450#agent-offer).
   The Oak Desk 140 runs automatically with a 78 cm door. First total
   is €483 against a €450 budget, the arbiter opens Negotiation round
   1, the maker accepts a counter, and the final offer is €440.10
   delivered and assembled. Nothing is reserved until the human
   approves.
3. **Peer consent:** in the shop peer panel, choose **Oak Maker**. The
   consent step names the external origin, purpose and exact fields
   shared, and states the BYOK key and private context are never sent.
   Approve it and the separate Oak Maker site's manifest and network
   are fetched and validated; the €386.10 maker quote is then
   calculated locally in the browser from the peer's published quote
   rules. It is not a remote quote returned by a server. AgentGate is
   a load-and-validate proof only: its network loads and validates
   cross-origin, with no quote expected.
4. **Community tool:** open
   [Agentify your shop](https://ajeesh1987.github.io/open-agentic-atelier/tools.html).
   Generate agent files for a sample shop, then validate the Atelier
   peer preset. The validator reports PASS 5 of 5, ready to call.
5. **Decline, checkout and validation:** decline the offer for
   alternatives and renegotiation, approve it for demo-only guest
   checkout (Use demo details fills Test User and postcode 10115;
   nothing booked, no payment due), and open the
   [validator](https://ajeesh1987.github.io/open-agentic-atelier/validator.html)
   for the Profile 0.3 checks, 41 of 41 PASS.

## What it does

Atelier is three fictional furniture businesses that agents can find,
talk to and buy from in the browser:

- **Hearth Store** — the customer-facing shop: twelve solid-wood pieces
  in oak, walnut and pine, clear prices, stock, lead times, door-fit
  checks, filters, product detail pages with dimensions, care and a door-fit checker, side-by-side compare for up to three pieces, and a cart.
- **Oak Maker** — the workshop that quotes each piece and may counter
  once within its own discount limit. The floor price is never shown.
- **Carry & Fit** — delivery and assembly, with door-fit and slot checks.

A shopper — human or agent — asks for a piece, a budget, a postcode and
a door width. Six agents build one complete offer with a visible trace.
Nothing is reserved or charged until a human approves the final offer.


## See it live

- **Homepage:** https://ajeesh1987.github.io/open-agentic-atelier/
- **One-click tests:** [Will it fit through 72 cm?](https://ajeesh1987.github.io/open-agentic-atelier/shop.html?test=door72#agent-offer) stops before an offer and suggests fitting pieces; [Can you get it under €450?](https://ajeesh1987.github.io/open-agentic-atelier/shop.html?test=under450#agent-offer) auto-runs negotiation to the €440.10 offer card.
- **Validator:** [Profile 0.3 checks](https://ajeesh1987.github.io/open-agentic-atelier/validator.html),
  41 of 41 PASS with grouped checks.
- **Community tool:** [Agentify your shop](https://ajeesh1987.github.io/open-agentic-atelier/tools.html),
  generate agent files and validate a peer site.
- **Oak Maker peer:** https://ajeesh1987.github.io/oak-maker-agent/

![Oak Desk 140, the demo piece](assets/products/oak-desk-140.jpg)

Product imagery used across the shop is generated catalogue photography
in a consistent light room: [oak desk](assets/products/oak-desk-140.jpg) ·
[walnut sideboard](assets/products/walnut-sideboard.jpg) ·
[pine bed frame](assets/products/pine-bed-160.jpg).

## Demo flow

Open the shop and press **Run agents** with the prefilled request:

- Piece: Oak Desk 140, list price €429.00
- Budget: €450, postcode 10115, door width 78 cm
- First total: €429 + €29 delivery + €25 assembly = **€483**, over budget
- The arbiter asks the maker for one counter: €386.10
- Final offer: €386.10 + €29 + €25 = **€440.10**, under budget

Approve it and a premium guest checkout opens — demo only, no
account, no card fields, nothing booked and no payment due. A Use
demo details button fills Test User, demo@example.com, Demo Street 1
and postcode 10115. One page, three clear sections: 1 Delivery,
2 Payment, 3 Review, with a sticky order summary (photo, maker price and
counter saving, delivery, assembly, total, VAT included, no hidden fees,
estimated delivery date, door-fit and within-budget badges). Guest details
are name, optional email for the receipt, optional address and delivery
instructions, country Germany with 5-digit postcode validation, morning or
afternoon slot on the estimated delivery date, and an assembly toggle that
updates the total live. Payment choices are simulated labels only: cash on delivery (COD,
default), bank transfer after invoice, or pay in store, each shown as
a demo total with "Demo only. Nothing booked. No payment due." The
final button, receipt and order history keep that wording. Inline
validation with an error summary, data preserved if you go back to
edit the offer, a processing state that prevents double submit, and a
demo receipt with demo order number, simulated payment choice and
delivery details, and a signed receipt if an agent mandate is present.
Demo orders are guest orders saved in this
browser's localStorage on this device only — not cookies, no account, no
tracking — and the order number is the reference. The cart uses the same
checkout. Decline it and the
site asks why — too expensive, delivery too slow, wrong piece, or just
browsing — then offers cheaper or faster alternatives that fit the same
door, a budget slider to re-run, or saving the offer for later. Saving
is not a reservation.

You can also describe the request in your own words, for example
"a calm oak desk for a small room, under 450, fits a 78 cm door,
delivered to 10115".

## Negotiation

Negotiation is explicit in the trace, not hidden in the maths. When the
first total is over the stated budget cap, the arbiter opens
**Negotiation round 1** and counters the maker at a named piece price.
The maker then answers in the trace: **Maker accepted counter**, with the
piece price drop and the saving (demo: Oak Desk 140 list €429.00 to
€386.10, saving €42.90, final total €440.10 against a €450 cap), or
**Negotiation failed**, with the maker floor total, how far over the cap
it still is, and alternatives that fit the cap and the door. The offer
card repeats the negotiated price with the list price struck through and
a Negotiation saving line.

Rules: at most one counter round, the maker discount limit is owned by
the maker agent, delivery and assembly never move, and a counter that
would drop the total below a stated minimum is blocked. If the first
total already fits the cap, or no cap was stated, the trace says
**No negotiation needed** and the list price stands. Declining an offer
offers **Renegotiate with a new budget**, a slider that re-runs the
agents at the new cap. Nothing is reserved during negotiation; the
human still approves the final offer.

## Eval checks

Eval here means simple checks between agent steps, like a checklist a
good shop assistant would run before showing an offer. They are
deterministic rules in code, not an AI judge scoring the agents.

The offer and no-offer cards group pass, fail or pending checks into
measured checks (door fit, budget cap or stated minimum, and German
postcode format), safeguards (human approval required and nothing
booked before approval), and peer privacy. Peer consent and key not
shared are separate badges: consent passes after a consented peer call,
while key not shared passes only when an API key was present in the tab
for that peer run and was not sent; without a key it stays pending as
not tested. A 72 cm door for a piece needing 78 cm fails door fit and
no offer is shown. An over-budget floor total fails budget. A valid
negotiated offer passes the measured checks that apply.

If the piece, budget, postcode, door width or free-text request changes
after a result, that result is marked stale, its eval checks stop
showing as fresh passes, and Approve, Decline and offer checkout stay
disabled until the agents run again and produce a fresh result.

These checks do not set prices and do not replace the validator. They
make the guardrails visible at the moment a person or another agent
decides whether to trust the result.

## Architecture

### Six agents, deterministic pricing

`runtime.js` runs the agent network in the browser:

1. **Shopper agent** (`front_man`) — takes the request, routes it, and
   summarises the offer for the human.
2. **Catalog agent** — finds the piece, list price, stock and door width.
3. **Maker agent** — quotes the piece and lead time, counters once
   within its discount limit.
4. **Delivery agent** — delivery and assembly price, slot, door fit.
5. **Trust agent** — checks price, stock, door fit and slot agree.
6. **Arbiter agent** — applies the budget rule, requests at most one
   counter, and presents the final offer for human approval.

One owner per number: the catalog owns list price, stock and door width;
the maker owns the discount; delivery owns delivery (€29) and assembly
(€25). Pricing is deterministic code, so the same request always gives
the same correct maths and a visitor run costs no model tokens.

### Optional BYOK (bring your own key)

Visitors may configure their own LLM provider, model and API key
(OpenAI, OpenRouter, Google Gemini, Mozilla Otari, Mozilla Otari
(EU), or a custom OpenAI-compatible endpoint). The model only turns free-text words into constraints —
piece, budget, postcode, door width. It can never set price, discount,
stock or delivery: those fields are dropped before the deterministic
agents run. Without a key, simple keyword parsing still works, and the
full form flow needs no key at all.

#### Mozilla Otari

Mozilla Otari support is built in as a BYOK provider preset. Otari is
Mozilla's open-source, OpenAI-compatible LLM gateway. To use it, create
an account and API key at https://otari.ai, open "Use your own AI key"
on the shop page, choose **Mozilla Otari** (or **Mozilla Otari (EU)**
if your key starts with `otk_v1_eu_`), paste your key, click
**Load models**, pick a chat or instruct model your organisation can
use, then describe your request and click "Understand my request". The
endpoint fills automatically and stays editable. The key stays in the
browser tab, is sent only to Otari (`api.otari.ai`, or
`eu.api.otari.ai` for EU keys) in the Authorization header, and is
never sent to a peer site. An EU key pasted with the default preset is
detected and switched to the EU endpoint, and 401/421 errors explain
the region check before falling back to keyword parsing.

Live tested on 2026-12-12 by Ajeesh with Mozilla Otari (EU) and model
`mistralai/mistral-small-3`. The request "non oak desk over 450
delivered to 10115" was understood by the AI model as Walnut Desk 140,
minimum over 450 EUR, no upper cap, postcode 10115, door 78 cm. The
deterministic shop agents then set the price: 529 EUR piece plus 29 EUR
delivery plus 25 EUR assembly, total 583 EUR. The model understood the
words only. It did not set the price.

Feedback from that live test, and fixes made from it:

- The endpoint field was initially hidden unless Custom was chosen, so
  it did not appear to auto-fill. It is now always visible, editable
  and filled when a provider is chosen.
- An EU key used with the default provider returns 401. Region must
  match the key, so EU keys need Mozilla Otari (EU).
- The default example model `openai:gpt-4o-mini` returned 424
  `provider_not_configured` because no credential was configured for
  provider `openai` in the test organisation. A model name is only
  usable if that provider is configured or enabled for the account.
- A moderation model is not suitable for this chat understanding task.
  Pick a chat or instruct model instead.
- **Load models** helps because it lists models the key can actually
  use, instead of guessing a provider and model name.

The core shop, negotiation and peer flows still work without any key.

### WebMCP tools and registered site actions

When the browser supports WebMCP, the shop registers five tools for
browser agents: `search_products`, `get_product`, `check_door_fit`
(read-only), `request_offer` and `approve_offer` (consequential).
`approve_offer` can never book anything itself; it asks the human to
review and approve on the page. Agents get the same recovery path as
humans: a blocked `request_offer` returns `can_approve: false`, a
structured `reason_code` such as `door_too_narrow` or `over_budget`,
`required_door_cm`, `user_door_cm`, and three fitting `alternatives`
with estimated totals. An over-budget quote is explicitly not
approvable, and `approve_offer` repeats that reason instead of
pretending approval is possible.

The shop also publishes a registered site-actions catalog (`actions.js`):
each action declares its name, purpose, input schema and read/write
effect, and write actions need user confirmation first.

### Calling another agentic website, and being called

The shop includes a "Call another agentic website" panel. Given a peer
address such as `https://ajeesh1987.github.io/open-agentic-atelier/atelier`,
the runtime:

1. Shows a consent step naming the external origin and purpose, and
   contacts nothing before the user agrees.
2. Fetches `agent-manifest.json` from the site base (the path before
   the final network name).
3. Selects the network whose name exactly matches, or fails closed.
4. Resolves and fetches the network definition, validates it
   (duplicate or missing agent references and an invalid front agent
   are rejected), then runs it locally in the caller's browser with
   bounded steps.
5. Never sends the visitor's BYOK key or private context to the peer.

The same convention lets another agentic website call Atelier: use the
peer address `https://ajeesh1987.github.io/open-agentic-atelier/atelier`,
read the public manifest, and load the `atelier` network. Public agent
files are plain JSON over HTTPS; cross-origin use depends on the
hosting serving CORS headers, as with any static site.

### Agent identity and mandate

An agent shopping here must identify itself as an agent, not pretend to
be human. It gives its name, operator and purpose; a human approves a
mandate with a budget limit and expiry; the browser generates a key
pair (WebCrypto ECDSA P-256 where available, with a clearly labelled
demo-hash fallback), the agent signs its request, and the site verifies
the signature and mandate in the trace with an Agent badge. Over-budget
or expired mandates fail closed. Approving issues a signed receipt
stored with the order.

## Conformance

Atelier follows the Open Agentic Web MVP Profile 0.3
(https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md).

| Profile area | Where it lives |
| --- | --- |
| Public conforming JSON describing the agent network | `agent-manifest.json` (networks array with `name`, `front_man`, `hocon`), `atelier.network.json` (Neuro SAN shape: `metadata` plus `tools`, each agent with function description, instructions, parameters schema and callable agents), `links.json` (`version: 1`, symbolic peer names mapped to peer URLs) |
| Runtime file that runs the network in the browser | `runtime.js`, plus `peer.js` (peer loading), `identity.js` (identity/mandate), `byok.js`, `webmcp.js`, `actions.js` |
| Interface for users or agents | `index.html`, `shop.html` (agent panel, trace, offer, decline recovery, cart), `orders.html`, WebMCP tools, registered site actions |
| Optional LLM and key configuration | BYOK panel on the shop page; router metadata declared in the manifest |
| Interact with the website, other agentic websites, or be called by them | Site actions act on the shop; the peer panel loads another site's network after consent; the public manifest and `/atelier` peer address let other sites call this one |

`validator.html` checks the published files against Profile 0.3 in the
browser and reports pass/fail per check.

## Run locally

Serve the folder over HTTP — opening files with `file://` will not work,
because browsers block the JSON fetches:

```bash
cd open-agentic-atelier
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Cross-site peers

The shop peer panel has three presets, all behind the same consent step:

- **Atelier self-peer** — `https://ajeesh1987.github.io/open-agentic-atelier/atelier`
- **Oak Maker** — a separate workshop agentic website in
  [`peer-site/oak-maker/`](peer-site/oak-maker/), deployed as its own
  GitHub Pages site at `https://ajeesh1987.github.io/oak-maker-agent/`
  with peer address `.../oak_maker`. It publishes its own manifest,
  Neuro SAN network, links, runtime and validator. After consent, the
  calling shop fetches and validates those public files, then
  calculates the maker quote locally in the browser from the peer's
  published quote rules (Oak Desk 140: list 429 EUR, quote 386.10 EUR).
  The peer site does not return a remote quote from a server, and the
  call books nothing.
- **AgentGate** — another public challenge entry,
  `https://daohuutrong2404.github.io/agentgate-agentic-web/agent_gate_commerce`.
  This is a load-and-validate proof only: our runtime was tested
  loading and validating its live manifest and network cross-origin
  (exact name match, front agent `front_desk_coordinator`, three
  agents validated, nothing booked). No quote was obtained from
  AgentGate, and none is expected in the peer panel.

The next interoperability proof is a structured quote from an
independent service on a different domain, returned by that service
rather than calculated locally from published rules, with the human
approval step still intact before anything is booked.

`links.json` maps `oak_maker` and `external_peer` to the Oak Maker peer
address and `agentgate_peer` to the AgentGate address.

## Community tool: Agentify your shop

[`tools.html`](tools.html) is a free tool shared for other merchants and
developers, built while creating this project:

- **Generate your agent files** — a short form (shop name, what you sell,
  site address, delivery and assembly fees, lead time, budget cap)
  produces downloadable `agent-manifest.json`, `<network>.network.json`
  (Neuro SAN shape) and `links.json`, made entirely in the browser.
- **Validate an agentic website** — paste a peer agent address and get a
  pass/fail report on its public manifest, exact network match, front
  agent, hocon definition and agent references. Only public files are
  fetched; no key or private details are sent.

Small shops should not need a platform to be agent-ready. This lowers the
first step to a form and three downloads, which is the impact case: a real problem (agent shoppers cannot discover or transact with
small merchants), a real audience (independent shops and their
developers), and a working tool they can use today.

Accessibility and mobile: keyboard-operable dialogs with focus return,
visible focus outlines, labelled controls, 44px tap targets, reduced-motion
support, and a 375px layout pass where dialogs go full-screen and compare
scrolls horizontally. Product imagery is generated catalogue photography in a consistent light
room, compressed for static hosting (about 660 KB for all twelve pieces),
with no baked-in text and no licensed stock.


## Potential impact

Agent shoppers cannot buy from a shop they cannot read. As more shoppers
ask an AI agent to find, compare and negotiate for them, a large platform
can afford a team to become agent-ready, while an independent furniture
shop, maker or local retailer usually cannot. The agent skips the small
shop and buys from whoever is machine-readable, so the merchant loses
the sale without ever knowing the customer existed. That is the problem
Atelier addresses, for independent merchants and the developers who build
for them.

The answer shown here needs no platform and no server: publish three
open files (manifest, agent network, links), and any agent can discover
the shop, check stock, price, delivery and door fit, negotiate within
published rules, and bring the human one complete offer to approve.
Agents identify themselves and work within a human-approved mandate, so
trust does not depend on pretending to be a person.

The shared community tool, [Agentify your shop](tools.html), turns that
into a first step any small merchant can take today: fill in a short
form, download the three agent files, and validate another shop's agent
address before calling it. It is free, runs entirely in the browser, and
is linked from the homepage for merchants and developers.

### Summary

- **Problem:** independent shops are invisible to agent shoppers because
  their catalogue, prices and rules are not machine-readable.
- **Solution:** an open agentic furniture store (Hearth Store, Oak
  Maker, Carry & Fit) where six agents build one complete, checked
  offer and a human approves it before anything is reserved.
- **Specification:** public Profile 0.3 manifest, Neuro SAN network and
  links; browser runtime; BYOK optional including Mozilla Otari presets; WebMCP tools and registered
  site actions; peer loading with consent, exact name match and
  fail-closed validation.
- **Interoperability:** fetches and validates a separate Oak Maker
  agentic website and calculates its maker quote locally from its
  published rules; AgentGate is load-and-validate only, with no quote;
  other sites can call Atelier at its `/atelier` peer address. Next
  proof: a structured quote returned by an independent service on a
  different domain, with human approval intact.
- **Trust:** agents identify as agents, sign requests under a
  human-approved mandate, and approve-offer can never book by itself.
- **Product experience:** product detail and compare, decline recovery
  with alternatives, premium demo-only guest checkout with simulated
  cash on delivery and offline payment choices (nothing booked, no
  payment due), demo order history on the device.
- **Community tool:** Agentify your shop generates agent files for
  other merchants and validates peer sites, shared free at `tools.html`.
- **Demo in one line:** Oak Desk 140, budget 450 EUR, door 78 cm:
  first total 483 EUR, maker counter, final offer 440.10 EUR delivered
  and assembled, approved by the human at checkout.

## Privacy and security

- The BYOK key stays in the visitor's browser tab, is sent only to the
  provider the visitor chose, and is never sent to a peer site, put in
  a URL, or logged. A Clear key button removes it.
- Private context is deny-by-default across site boundaries. Only
  product, budget, postcode and door width may pass to a peer, and only
  with consent.
- Peer contact needs explicit consent naming the origin and purpose.
  Invalid networks, wrong network names, over-budget requests and
  expired mandates fail closed with a visible error.
- The runtime, not the model, owns confirmation. Write actions and
  final approval always need the human.
- Execution is bounded: limited steps, calls per agent and elapsed time.

## Honest limits

- Orders are demo orders stored in the browser (`localStorage`).
  The checkout button, receipt and order history say demo only:
  nothing booked, no payment due. No real payment is taken and
  nothing is really reserved or delivered.
- Peer quotes are precise about their source: Oak Maker's quote is
  calculated locally from its published rules after fetching its
  files; AgentGate proves cross-domain load and validation only, not
  a quote. An independent structured quote is the next proof.
- The catalogue, businesses and prices are fictional.
- BYOK needs a key from a provider that allows browser calls; WebMCP
  needs a browser that supports it. Both are optional — the core flow
  works without either.
- A peer network that is not Atelier-shaped will load, validate and be
  summarised locally; Atelier-shaped networks produce a priced offer and Oak Maker-shaped
  networks produce a maker quote, because pricing rules are site-owned.
- Agent identity keys are tab-scoped and not persisted; the signed
  receipt and public key are stored with the order for verification.

## Licence

MIT — see [LICENSE](LICENSE).
