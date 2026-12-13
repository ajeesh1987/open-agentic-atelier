/* Peer agent-site loading, Open Agentic Web MVP Profile 0.3.
   A peer URL's final path component is the network name; the
   preceding path is the site base that serves agent-manifest.json.
   Consent comes before any third-party contact. The peer network
   is declarative data only: it is validated, then run locally in
   the caller's browser. No peer code is executed, and the
   visitor's BYOK key and private context are never sent to the
   peer. Everything fails closed. */
(function (global) {
  "use strict";
  var LIMITS = { maxSteps: 12, maxCallsPerAgent: 3, timeoutMs: 20000 };
  var ALLOWED_PRIVATE_FIELDS = ["product_id", "budget_eur", "min_budget_eur", "min_exclusive", "postcode", "door_width_cm"];

  function parsePeerUrl(input) {
    var url;
    try { url = new URL(String(input || "").trim()); }
    catch (e) { throw new Error("Peer URL is not a valid URL."); }
    var isLocal = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    if (url.protocol !== "https:" && !(isLocal && url.protocol === "http:"))
      throw new Error("Peer URL must use https (http is only allowed on localhost).");
    var parts = url.pathname.split("/").filter(Boolean);
    if (!parts.length) throw new Error("Peer URL must end with the network name, for example /atelier.");
    var networkName = decodeURIComponent(parts[parts.length - 1]);
    var basePath = parts.slice(0, -1).join("/");
    var base = url.origin + (basePath ? "/" + basePath : "") + "/";
    return { url: url.href, origin: url.origin, base: base, networkName: networkName,
      manifestUrl: base + "agent-manifest.json" };
  }

  function manifestNetworks(manifest) {
    if (!manifest || typeof manifest !== "object") return [];
    if (Array.isArray(manifest.networks)) return manifest.networks;
    if (manifest.networks && typeof manifest.networks === "object")
      return Object.keys(manifest.networks).map(function (name) {
        return Object.assign({ name: name }, manifest.networks[name]);
      });
    return [];
  }

  /* Exact name match only. No match means fail, never substitute. */
  function selectNetwork(manifest, networkName) {
    var entry = manifestNetworks(manifest).find(function (n) { return n && n.name === networkName; });
    if (!entry) throw new Error("Peer manifest has no network named '" + networkName + "'. Failing closed.");
    if (!entry.front_man) throw new Error("Peer network '" + networkName + "' declares no front_man. Failing closed.");
    if (!entry.hocon) throw new Error("Peer network '" + networkName + "' declares no hocon definition. Failing closed.");
    return entry;
  }

  function validateNetwork(network, frontMan) {
    var errors = [];
    if (!network || typeof network !== "object") return { valid: false, errors: ["network is not an object"] };
    var tools = network.tools;
    if (!Array.isArray(tools) || !tools.length) errors.push("tools array is missing or empty");
    tools = Array.isArray(tools) ? tools : [];
    var names = tools.map(function (t) { return t && t.name; });
    if (names.some(function (n) { return !n || typeof n !== "string"; })) errors.push("every tool needs a name");
    if (new Set(names).size !== names.length) errors.push("duplicate agent names");
    var declaredFront = frontMan || (network.metadata && network.metadata.front_man);
    if (!declaredFront) errors.push("no front_man declared");
    else if (names.indexOf(declaredFront) === -1) errors.push("front_man '" + declaredFront + "' is not in tools");
    var external = (network.metadata && network.metadata.external_networks) || [];
    tools.forEach(function (t) {
      if (!t || !t.name) return;
      if (!t.function || !t.function.description) errors.push(t.name + " has no function.description");
      if (!t.instructions) errors.push(t.name + " has no instructions");
      if (t.code || t.execute || t.handler)
        errors.push(t.name + " declares executable code; declarative data only, failing closed");
      (t.tools || []).forEach(function (ref) {
        var r = typeof ref === "string" ? ref : (ref && ref.url);
        if (!r) { errors.push(t.name + " has an empty tool reference"); return; }
        if (names.indexOf(r) !== -1 || external.indexOf(r) !== -1 || /^https?:\/\//.test(r)) return;
        errors.push(t.name + " references unknown agent '" + r + "'");
      });
    });
    return { valid: errors.length === 0, errors: errors };
  }

  function filterPrivateContext(context, allowed) {
    var allow = allowed || ALLOWED_PRIVATE_FIELDS;
    var out = {};
    Object.keys(context || {}).forEach(function (k) {
      if (allow.indexOf(k) !== -1) out[k] = context[k];
    });
    return out;
  }

  async function fetchJson(fetchImpl, url) {
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, LIMITS.timeoutMs) : null;
    try {
      /* Public artifact GET only: no credentials, no auth header,
         no body, so no key or private context can leak to a peer. */
      var res = await fetchImpl(url, {
        method: "GET", credentials: "omit",
        headers: { "Accept": "application/json" },
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) {
        var httpErr = new Error("HTTP " + res.status + " fetching " + url);
        httpErr.kind = res.status === 404 ? "http-404" : "http";
        httpErr.status = res.status; httpErr.url = url;
        throw httpErr;
      }
      try { return await res.json(); }
      catch (jsonErr) {
        var badJson = new Error("Invalid JSON at " + url + ": " + jsonErr.message);
        badJson.kind = "invalid-json"; badJson.url = url;
        throw badJson;
      }
    } catch (err) {
      if (err && err.kind) throw err;
      var fetchErr = new Error("Failed to fetch " + url + " (CORS or network): " +
        (err && err.message ? err.message : err));
      fetchErr.kind = err && err.name === "AbortError" ? "timeout" : "cors-or-network";
      fetchErr.url = url;
      throw fetchErr;
    } finally { if (timer) clearTimeout(timer); }
  }

  /* opts: fetchImpl, consent(info)->bool|Promise<bool>, onTrace(step) */
  async function loadPeer(peerUrl, opts) {
    opts = opts || {};
    var fetchImpl = opts.fetchImpl || global.fetch;
    var parsed = parsePeerUrl(peerUrl);
    var trace = [];
    function step(label, message) {
      var s = { label: label, message: message };
      trace.push(s); if (opts.onTrace) opts.onTrace(s);
    }
    if (typeof opts.consent !== "function")
      throw new Error("Consent is required before contacting a third-party origin. Failing closed.");
    var approved = await opts.consent({
      origin: parsed.origin, base: parsed.base, networkName: parsed.networkName,
      manifestUrl: parsed.manifestUrl,
      purpose: "Load the '" + parsed.networkName + "' agent network and run it locally in your browser"
    });
    if (!approved) throw new Error("Consent declined for " + parsed.origin + ". Nothing was contacted.");
    step("Consent", "You approved contacting " + parsed.origin + " to load the '" + parsed.networkName + "' network. Your AI key and private details are not sent.");
    var manifest = await fetchJson(fetchImpl, parsed.manifestUrl);
    step("Peer manifest", "Fetched agent-manifest.json from " + parsed.base + ".");
    var entry = selectNetwork(manifest, parsed.networkName);
    step("Peer network", "Exact match for '" + entry.name + "', front agent " + entry.front_man + ".");
    var definitionUrl = new URL(entry.hocon, parsed.base).href;
    var network = await fetchJson(fetchImpl, definitionUrl);
    var check = validateNetwork(network, entry.front_man);
    if (!check.valid)
      throw new Error("Peer network failed validation: " + check.errors.join("; ") + ". Failing closed.");
    step("Peer validation", network.tools.length + " agents validated. Declarative data only, no peer code will run.");
    return { parsed: parsed, manifest: manifest, entry: entry, network: network,
      definitionUrl: definitionUrl, trace: trace, limits: LIMITS };
  }

  /* Run the peer front agent locally, deterministically. For an
     atelier-shaped network this uses the same pricing runtime as
     this site; any other network gets a grounded summary of its
     declared agents. Bounded by LIMITS, books nothing. */
  function runPeer(peer, request, deps) {
    deps = deps || {};
    var trace = (peer.trace || []).slice();
    var names = peer.network.tools.map(function (t) { return t.name; });
    trace.push({ label: "Peer front agent",
      message: peer.entry.front_man + " on " + peer.parsed.origin + " is running locally in your browser with agents: " + names.join(", ") + "." });
    var isAtelier = names.indexOf("catalog_agent") !== -1 && names.indexOf("arbiter_agent") !== -1;
    if (isAtelier && deps.runtime && deps.products) {
      var safe = filterPrivateContext(request || {});
      var result = deps.runtime.runAgents({
        product_id: safe.product_id, product_name: (request || {}).product_name,
        budget_eur: safe.budget_eur, min_budget_eur: safe.min_budget_eur, min_exclusive: safe.min_exclusive,
        postcode: safe.postcode, door_width_cm: safe.door_width_cm, peer_run: true, peer_consent_given: true, api_key_present: deps.api_key_present === true
      }, deps.products);
      result.trace.forEach(function (s) { trace.push({ label: s.label, message: s.message }); });
      if (trace.length > LIMITS.maxSteps + 4) throw new Error("Execution limit exceeded. Failing closed.");
      return { status: result.status, offer: result.offer, eval_checks: result.eval_checks, trace: trace, booked: false,
        human_approval_required: true };
    }
    var rules = peer.network.metadata && peer.network.metadata.quote_rules;
    if (rules && request && rules.prices_eur && rules.prices_eur[request.product_id] != null) {
      var list = Number(rules.prices_eur[request.product_id]);
      var discount = Math.min(Math.max(Number(rules.max_discount_percent) || 0, 0), 90);
      var quote = Math.round(list * (1 - discount / 100) * 100) / 100;
      trace.push({ label: "Peer maker quote",
        message: "Quote calculated locally in your browser from " + peer.parsed.origin +
          "\u2019s published quote rules: " + quote.toFixed(2) + " EUR for " + request.product_id +
          " (list " + list.toFixed(2) + " EUR, maker counter applied). The peer site was fetched for its manifest and network only; it did not return a remote quote. Delivery and assembly are separate. Nothing is booked." });
      return { status: "quoted", offer: null, quote_eur: quote, list_price_eur: list,
        quote_source: "calculated_locally_from_peer_published_rules", peer_origin: peer.parsed.origin,
        lead_time_days: rules.lead_time_days || null, eval_checks: deps.runtime&&deps.runtime.evalChecks?deps.runtime.evalChecks({postcode:request.postcode,peer_run:true,peer_consent_given:true,api_key_present:deps.api_key_present===true}):[], trace: trace, booked: false,
        human_approval_required: true };
    }
    trace.push({ label: "Peer result",
      message: "The peer network loaded and validated. Its front agent is " + peer.entry.front_man +
        ". Load and validate only: no quote or offer was made and nothing was booked." });
    return { status: "loaded", offer: null, quote_eur: null, proof: "load_and_validate_only", eval_checks: deps.runtime&&deps.runtime.evalChecks?deps.runtime.evalChecks({postcode:request&&request.postcode,peer_run:true,peer_consent_given:true,api_key_present:deps.api_key_present===true}):[], trace: trace, booked: false,
      human_approval_required: true };
  }

  var api = { parsePeerUrl: parsePeerUrl, manifestNetworks: manifestNetworks,
    selectNetwork: selectNetwork, validateNetwork: validateNetwork,
    filterPrivateContext: filterPrivateContext, loadPeer: loadPeer, runPeer: runPeer,
    LIMITS: LIMITS, ALLOWED_PRIVATE_FIELDS: ALLOWED_PRIVATE_FIELDS };
  global.AtelierPeer = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
