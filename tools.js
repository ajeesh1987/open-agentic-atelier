/* Agentify your shop: a free community tool.
   Generates Profile 0.3 shaped agent-manifest.json, network.json
   and links.json for another merchant, and validates a peer URL.
   Static only: generation and downloads happen in the browser. */
(function (global) {
  "use strict";
  function slugify(text) {
    var s = String(text || "my-shop").toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "").slice(0, 40);
    return s || "my_shop";
  }
  function num(v, fallback) { var n = Number(v); return isFinite(n) && n >= 0 ? n : fallback; }
  function validateSiteUrl(value) {
    var raw = String(value || "").trim();
    if (!raw) return { ok: false, url: "", error: "Enter your website address. It is required so agents know where to find your files." };
    var parsed;
    try { parsed = new URL(raw); } catch (e) {
      return { ok: false, url: "", error: "Enter a full website address, for example https://example.github.io/my-shop/." };
    }
    if (parsed.protocol !== "https:") return { ok: false, url: "", error: "Use an https:// website address. Agents should only call your shop over HTTPS." };
    if (!parsed.hostname || parsed.hostname.indexOf(".") === -1) return { ok: false, url: "", error: "Enter a public website address with a domain, for example https://example.github.io/my-shop/." };
    if (parsed.username || parsed.password) return { ok: false, url: "", error: "Remove any username or password from the website address." };
    parsed.hash = ""; parsed.search = "";
    var url = parsed.toString().replace(/\/?$/, "/");
    return { ok: true, url: url, error: "" };
  }
  function buildBundle(input) {
    input = input || {};
    var shopName = String(input.shop_name || "My Shop").trim() || "My Shop";
    var networkName = slugify(input.network_name || shopName);
    var productType = String(input.product_type || "products").trim() || "products";
    var delivery = num(input.delivery_eur, 29), assembly = num(input.assembly_eur, 25);
    var lead = Math.round(num(input.lead_time_days, 7)) || 7;
    var maxBudget = num(input.max_budget_eur, 1000) || 1000;
    var siteCheck = validateSiteUrl(input.site_url);
    if (!siteCheck.ok) { var siteError = new Error(siteCheck.error); siteError.field = "site_url"; throw siteError; }
    var siteUrl = siteCheck.url;
    var manifest = {
      profile: "open-agentic-web-mvp", profile_version: "0.3",
      name: shopName,
      description: shopName + " sells " + productType + " that agents can find, quote and buy from, with human approval.",
      brand: { name: shopName, theme: { mode: "light", background: "#f6f1ea", accent: "#a85d3b" } },
      networks: [{ name: networkName, front_man: "front_man",
        hocon: networkName + ".network.json",
        description: "Catalog, delivery and trust agents build one complete " + productType + " offer for human approval.",
        runtime: "runtime.js", interface: "index.html" }],
      front_man: "front_man", hocon: networkName + ".network.json", links: "links.json",
      llm_router: {
        default: { type: "deterministic", model: null, requires_key: false,
          note: "Prices, stock and delivery are owned by the shop runtime, never by a model." },
        byok: { optional: true, providers: ["openai", "openrouter", "gemini", "mozilla-otari", "mozilla-otari-eu", "custom-openai-compatible"],
          key_storage: "visitor browser tab only (sessionStorage at most)",
          key_sent_to: "only the provider the visitor chooses, in its auth header",
          key_never_sent_to: ["peer sites", "this site", "traces", "manifests"] }
      },
      peer_policy: { consent_before_third_party_contact: true, fail_closed: true,
        private_context: "deny_by_default",
        allowed_private_fields_with_consent: ["product_id", "budget_eur", "postcode", "door_width_cm"],
        never_forward: ["byok_api_key", "api_key", "credentials", "session"],
        execution_limits: { max_steps: 12, max_calls_per_agent: 3, timeout_seconds_per_call: 20 },
        human_approval_required_for_writes: true },
      requires_human_approval: true, currency: "EUR", version: "0.1.0"
    };
    function agent(name, desc, instructions, tools, props, required) {
      return { name: name, function: { description: desc,
        parameters: { type: "object", properties: props || {}, required: required || [] } },
        instructions: instructions, tools: tools || [] };
    }
    var network = {
      metadata: { name: networkName, profile_version: "0.3", front_man: "front_man",
        description: shopName + " agent network for " + productType + ".",
        external_networks: ["external_peer"],
        offer_rules: { delivery_eur: delivery, assembly_eur: assembly,
          lead_time_days: lead, max_budget_eur: maxBudget } },
      tools: [
        agent("front_man", "Greets the shopper or visiting agent, understands the request and delegates.",
          "Understand the request for " + productType + ". Delegate to catalog, delivery and trust agents. Never invent a price. Show one complete offer and wait for human approval.",
          ["catalog_agent", "delivery_agent", "trust_agent"],
          { user_text: { type: "string" }, budget_eur: { type: "number" } }, ["user_text"]),
        agent("catalog_agent", "Searches the " + productType + " catalogue by words, price and availability. Read only.",
          "Return only real catalogue items with list prices. Say clearly when nothing matches.",
          [], { query: { type: "string" }, max_price_eur: { type: "number" } }, []),
        agent("delivery_agent", "Quotes delivery and assembly and checks fit for a postcode.",
          "Delivery is " + delivery + " EUR and assembly is " + assembly + " EUR unless the shop runtime says otherwise. Typical lead time " + lead + " days.",
          [], { postcode: { type: "string" }, door_width_cm: { type: "number" } }, ["postcode"]),
        agent("trust_agent", "Checks price, availability, budget and policy before an offer is shown.",
          "Fail closed when numbers disagree, the budget is exceeded, or approval is missing. A visiting agent must identify as an agent with a human-approved mandate.",
          [], { offer_draft: { type: "object" } }, ["offer_draft"])
      ],
      private_context: { default: "deny", sly_data: { default: "deny",
        allow: ["product_id", "budget_eur", "postcode", "door_width_cm"].map(function (f) {
          return { field: f, requires_consent: true }; }),
        never: ["byok_api_key", "api_key", "credentials", "session"] } },
      execution: { max_steps: 12, max_calls_per_agent: 3, timeout_seconds_per_call: 20, fail_closed: true }
    };
    var links = { version: 1, networks: {} };
    links.networks[networkName] = {
      self: siteUrl + networkName,
      external_peer: null
    };
    return { manifest: manifest, network: network, links: links, network_name: networkName,
      filenames: { manifest: "agent-manifest.json",
        network: networkName + ".network.json", links: "links.json" } };
  }
  function validateManifestData(manifest, networkName) {
    var checks = [];
    function add(name, pass, detail) { checks.push({ name: name, pass: !!pass, detail: detail || "" }); }
    var nets = manifest && Array.isArray(manifest.networks) ? manifest.networks : [];
    add("manifest has a networks array", nets.length >= 1, nets.length + " network(s)");
    var entry = networkName ? nets.find(function (n) { return n && n.name === networkName; }) : nets[0];
    add("network '" + (networkName || (entry && entry.name) || "?") + "' found by exact name", !!entry,
      entry ? entry.name : "no exact match, failing closed");
    if (entry) {
      add("network declares front_man", !!entry.front_man, entry.front_man || "");
      add("network declares hocon definition", !!entry.hocon, entry.hocon || "");
    }
    return { checks: checks, entry: entry || null, pass: checks.every(function (c) { return c.pass; }) };
  }
  function classifyPeerError(err, peerUrl) {
    var message = err && err.message ? err.message : String(err || "Unknown error");
    var kind = err && err.kind, status = err && err.status, url = (err && err.url) || peerUrl || "";
    var httpMatch = message.match(/HTTP\s+(\d{3})/);
    if (!kind && httpMatch) { status = Number(httpMatch[1]); kind = status === 404 ? "http-404" : "http"; }
    if (!kind && /failed to fetch|networkerror|load failed/i.test(message)) kind = "cors-or-network";
    if (!kind && err && err.name === "AbortError") kind = "timeout";
    if (!kind) kind = "validation";
    var guidance;
    if (kind === "http-404") guidance = "HTTP 404: the file was not found at " + url +
      ". Check the peer is deployed, the network name at the end of the address is correct, " +
      "and agent-manifest.json is published at the site root shown in the address.";
    else if (kind === "http") guidance = "HTTP " + status + ": the peer server answered but returned an error for " + url +
      ". This is a hosting or server problem on the peer side, not a network-name problem. Try again later or ask the peer to check their hosting.";
    else if (kind === "cors-or-network") guidance = "The browser could not fetch " + url +
      ". This usually means the peer does not send CORS headers (Access-Control-Allow-Origin) for its public JSON files, " +
      "or the site is offline, or DNS/TLS failed. Browsers deliberately do not say which of these it was. " +
      "Ask the peer to serve agent-manifest.json and the network file as public JSON with CORS enabled, then try again.";
    else if (kind === "timeout") guidance = "Fetching " + url + " timed out. The peer may be slow or offline. Try again, or ask the peer to check their hosting.";
    else if (kind === "invalid-json") guidance = "The file at " + url + " was fetched but is not valid JSON. Ask the peer to publish valid JSON at that address.";
    else guidance = message + " Nothing was booked and no key was sent.";
    return { kind: kind, status: status || null, url: url, message: message, guidance: guidance };
  }
  function summariseChecks(checks) {
    var total = checks.length;
    var passed = checks.filter(function (c) { return c.pass; }).length;
    var pass = total > 0 && passed === total;
    return { passed: passed, total: total, pass: pass,
      label: (pass ? "PASS" : "FAIL") + " " + passed + " of " + total +
        (pass ? " — ready to call" : " checks passed") };
  }
  async function validatePeer(peerUrl, deps) {
    deps = deps || {};
    var peerApi = deps.peerApi || global.AtelierPeer;
    if (!peerApi) throw new Error("Peer validator is not loaded.");
    var checks = [];
    function add(name, pass, detail) { checks.push({ name: name, pass: !!pass, detail: detail || "" }); }
    var parsed;
    try {
      parsed = peerApi.parsePeerUrl(peerUrl);
      add("peer URL ends with a network name", true, parsed.networkName + " at " + parsed.origin);
      var peer = await peerApi.loadPeer(peerUrl, {
        fetchImpl: deps.fetchImpl, consent: async function () { return true; },
        onTrace: function () {} });
      add("agent-manifest.json fetched", true, parsed.manifestUrl);
      add("exact network match with front_man and hocon", true,
        peer.entry.name + " / " + peer.entry.front_man + " / " + peer.entry.hocon);
      add("network definition fetched and validated", true,
        peer.network.tools.length + " agents: " + peer.network.tools.map(function (t) { return t.name; }).join(", "));
      add("front agent exists in the network", peer.network.tools.some(function (t) {
        return t.name === peer.entry.front_man; }), peer.entry.front_man);
      var summary = summariseChecks(checks);
      return { checks: checks, peer: peer, pass: summary.pass, summary: summary, error: null };
    } catch (err) {
      var classified = classifyPeerError(err, peerUrl);
      add(classified.kind === "http-404" ? "peer file found (not HTTP 404)" :
          classified.kind === "http" ? "peer server answered without an HTTP error" :
          classified.kind === "cors-or-network" ? "peer files fetchable cross-origin (CORS/network)" :
          "peer validation", false, classified.message);
      var failSummary = summariseChecks(checks);
      return { checks: checks, peer: null, pass: false, summary: failSummary, error: classified };
    }
  }
  var api = { slugify: slugify, validateSiteUrl: validateSiteUrl, buildBundle: buildBundle,
    validateManifestData: validateManifestData, validatePeer: validatePeer,
    classifyPeerError: classifyPeerError, summariseChecks: summariseChecks };
  global.AgentifyTool = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
