/* Optional bring-your-own-key request understanding.
   The visitor's model only turns words into shopping constraints.
   Prices, discounts, stock and delivery are always owned by runtime.js. */
(function (global) {
  "use strict";

  var PROVIDERS = {
    openai: { label: "OpenAI", endpoint: "https://api.openai.com/v1/chat/completions", defaultModel: "gpt-4o-mini" },
    openrouter: { label: "OpenRouter", endpoint: "https://openrouter.ai/api/v1/chat/completions", defaultModel: "openai/gpt-4o-mini" },
    gemini: { label: "Google Gemini", endpoint: "https://generativelanguage.googleapis.com/v1beta/models", defaultModel: "gemini-2.0-flash" },
    otari: { label: "Mozilla Otari", endpoint: "https://api.otari.ai/api/v1/chat/completions", defaultModel: "openai:gpt-4o-mini" },
    otari_eu: { label: "Mozilla Otari (EU)", endpoint: "https://eu.api.otari.ai/api/v1/chat/completions", defaultModel: "openai:gpt-4o-mini" },
    custom: { label: "Custom (OpenAI-compatible)", endpoint: "", defaultModel: "" }
  };

  var TYPES = ["coffee table", "dining table", "sideboard", "bookshelf", "shelving", "wardrobe", "bench", "desk", "bed", "table"];
  var MATERIALS = ["oak", "walnut", "pine"];

  function pickProduct(products, material, type, widthCm, budget, excluded) {
    excluded = excluded || [];
    var scored = (products || []).filter(function (p) {
      return excluded.indexOf(p.material) === -1;
    }).map(function (p) {
      var name = p.name.toLowerCase(), score = 0;
      if (material && p.material === material) score += 4;
      if (type && name.indexOf(type) !== -1) score += 4;
      if (type === "desk" && name.indexOf("desk") !== -1) score += 1;
      if (widthCm && p.width_cm === widthCm) score += 3;
      if (p.stock > 0) score += 1;
      if (budget && p.price_eur <= budget) score += 1;
      return { p: p, score: score };
    }).filter(function (x) { return x.score > 1; })
      .sort(function (a, b) { return b.score - a.score || a.p.price_eur - b.p.price_eur; });
    return scored.length ? scored[0].p : null;
  }

  function negatedMaterials(t) {
    var out = [];
    MATERIALS.forEach(function (m) {
      var re = new RegExp("\\b(?:non[-\\s]?|not|no|without|exclude|excluding|anything but|never)\\s*(?:an?\\s+)?" + m + "\\b");
      if (re.test(t)) out.push(m);
    });
    return out;
  }

  /* Simple keyword fallback. Used with no key, and if a model call fails.
     Negation and comparators are honoured: "non oak" excludes oak, and
     "over 450" is a minimum, never silently inverted into a maximum. */
  function parseLocally(text, products) {
    var t = " " + String(text || "").toLowerCase().replace(/,/g, " ") + " ";
    var excluded = negatedMaterials(t);
    var material = MATERIALS.find(function (m) {
      return excluded.indexOf(m) === -1 &&
        (t.indexOf(" " + m + " ") !== -1 || t.indexOf(" " + m + "-") !== -1);
    }) || null;
    var type = TYPES.find(function (x) { return t.indexOf(x) !== -1; }) || null;
    var minMatch = t.match(/(?:over|above|at least|more than|minimum(?: of)?|min(?:imum)?)\s*€?\s*(\d{2,5})/);
    var maxMatch = t.match(/(?:under|below|less than|max(?:imum)?|up to|no more than|budget(?: of)?)\s*€?\s*(\d{2,5})/);
    var plainMatch = !minMatch && !maxMatch
      ? (t.match(/€\s*(\d{2,5})/) || t.match(/(\d{2,5})\s*(?:€|eur|euros?)\b/)) : null;
    var minBudget = minMatch ? Number(minMatch[1]) : null;
    var budget = maxMatch ? Number(maxMatch[1]) : (plainMatch ? Number(plainMatch[1]) : null);
    var postcodeMatch = t.match(/\b(\d{5})\b/);
    var doorMatch = t.match(/(\d{2,3})\s*cm\s*door/) || t.match(/door(?: width)?\s*(?:of\s*)?(\d{2,3})\s*cm/);
    var widthMatch = type ? t.match(new RegExp(type.replace(" ", "\\s+") + "\\s*(\d{2,3})\\b")) : null;
    var notes = [];
    excluded.forEach(function (m) { notes.push("Excluded " + m + " as requested."); });
    if (minBudget && !budget) notes.push("Over \u20ac" + minBudget + " treated as a minimum, not a maximum.");
    if (budget) notes.push("Budget cap \u20ac" + budget + ".");
    var product = pickProduct(products, material, type, widthMatch ? Number(widthMatch[1]) : null, budget, excluded);
    return clean({
      product_id: product ? product.id : null,
      material: material, excluded_materials: excluded, product_type: type,
      budget_eur: budget, min_budget_eur: minBudget,
      postcode: postcodeMatch ? postcodeMatch[1] : null,
      door_width_cm: doorMatch ? Number(doorMatch[1]) : null,
      notes: notes
    }, products);
  }

  /* Allowlist only. Anything a model says about price, discount, stock,
     delivery or totals is dropped here, before the agents ever see it. */
  function clean(raw, products) {
    raw = raw || {};
    function num(v, min, max) {
      var n = Number(v);
      return isFinite(n) && n >= min && n <= max ? n : null;
    }
    var material = MATERIALS.indexOf(String(raw.material || "").toLowerCase()) !== -1
      ? String(raw.material).toLowerCase() : null;
    var type = TYPES.indexOf(String(raw.product_type || "").toLowerCase()) !== -1
      ? String(raw.product_type).toLowerCase() : null;
    var budget = num(raw.budget_eur, 1, 100000);
    var minBudget = num(raw.min_budget_eur, 1, 100000);
    var excluded = (Array.isArray(raw.excluded_materials) ? raw.excluded_materials : [])
      .map(function (m) { return String(m || "").toLowerCase(); })
      .filter(function (m) { return MATERIALS.indexOf(m) !== -1; });
    var notes = (Array.isArray(raw.notes) ? raw.notes : [])
      .filter(function (n) { return typeof n === "string" && n.length < 200; }).slice(0, 4);
    if (material && excluded.indexOf(material) !== -1) material = null;
    var product = (products || []).find(function (p) { return p.id === raw.product_id; }) || null;
    if (product && excluded.indexOf(product.material) !== -1) {
      notes.push("Ignored a suggested " + product.material + " piece because you excluded " + product.material + ".");
      product = null;
    }
    if (!product && (material || type || excluded.length)) {
      product = pickProduct(products, material, type, num(raw.width_cm, 30, 400), budget, excluded);
    }
    if (minBudget && (!budget || budget <= minBudget)) {
      var needed = product ? Math.ceil(product.price_eur + 54) : minBudget + 1;
      budget = Math.max(minBudget + 1, needed);
      if (product && Math.round((product.price_eur * 0.9 + 54) * 100) / 100 <= minBudget)
        notes.push("Note: this piece will likely come in under your over-\u20ac" + minBudget +
          " minimum, so that part cannot be honoured with this piece.");
      else notes.push("Form budget set to \u20ac" + budget + " so the agents can meet your over-\u20ac" +
        minBudget + " minimum. Edit it if you meant a maximum.");
    }
    var postcode = /^\d{4,5}$/.test(String(raw.postcode || "").trim())
      ? String(raw.postcode).trim() : null;
    return {
      product_id: product ? product.id : null,
      product_name: product ? product.name : null,
      material: material, excluded_materials: excluded, product_type: type,
      budget_eur: budget, min_budget_eur: minBudget, postcode: postcode,
      door_width_cm: num(raw.door_width_cm, 30, 300), notes: notes
    };
  }

  function promptFor(text, products) {
    var catalog = (products || []).map(function (p) {
      return p.id + " (" + p.name + ", " + p.material + ")";
    }).join("; ");
    return "Turn this furniture shopping request into JSON constraints only. " +
      "Reply with one JSON object and nothing else, using only these keys: " +
      "product_id, material, excluded_materials, product_type, width_cm, budget_eur, min_budget_eur, postcode, door_width_cm. " +
      "Honour negation: non/not/no/without oak means excluded_materials includes oak and material is not oak. " +
      "Under/below/up to X is budget_eur X; over/above/at least X is min_budget_eur X, never budget_eur. " +
      "Use null for anything not stated. Never include prices, discounts, stock, delivery or totals; " +
      "the shop sets those. Catalog: " + catalog + ". Request: " + String(text || "");
  }

  function extractJson(content) {
    var s = String(content || "");
    var start = s.indexOf("{"), end = s.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("Model did not return JSON constraints.");
    return JSON.parse(s.slice(start, end + 1));
  }

  /* Mozilla Otari EU keys only work on the EU host. Detect the key
     prefix and route there instead of failing on the default host. */
  function resolveProvider(providerId, key) {
    var id = PROVIDERS[providerId] ? providerId : "openai";
    var warning = null;
    if (id === "otari" && /^otk_v1_eu_/.test(String(key || "").trim())) {
      id = "otari_eu";
      warning = "Your Otari key looks like an EU-region key, so the EU Otari endpoint was used.";
    }
    return { id: id, provider: PROVIDERS[id], warning: warning };
  }

  function providerError(providerId, status) {
    if ((providerId === "otari" || providerId === "otari_eu") && status === 421)
      return new Error("Mozilla Otari returned 421 (wrong region). EU keys (otk_v1_eu_...) need Mozilla Otari (EU); other keys need Mozilla Otari.");
    if ((providerId === "otari" || providerId === "otari_eu") && status === 401)
      return new Error("Mozilla Otari returned 401. Check your Otari API key and that its region matches the provider you chose (EU keys need Mozilla Otari (EU)).");
    if (status === 401)
      return new Error("Your AI provider returned 401. Check your API key.");
    return new Error("Your AI provider returned " + status + ".");
  }

  /* Calls the visitor's chosen provider directly from their browser.
     The key is only put in that provider's auth header. */
  async function callModel(opts) {
    var resolved = resolveProvider(opts.provider, opts.key);
    var providerId = resolved.id;
    var provider = resolved.provider;
    var model = String(opts.model || provider.defaultModel || "").trim();
    if (!opts.key) throw new Error("No key provided.");
    if (!model) throw new Error("Please enter a model name.");
    var fetchImpl = opts.fetchImpl || global.fetch;
    var prompt = promptFor(opts.text, opts.products);
    var res, data, content;

    if (providerId === "gemini") {
      res = await fetchImpl(provider.endpoint + "/" + encodeURIComponent(model) + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": opts.key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      if (!res.ok) throw providerError(providerId, res.status);
      data = await res.json();
      content = data && data.candidates && data.candidates[0] &&
        data.candidates[0].content && data.candidates[0].content.parts &&
        data.candidates[0].content.parts.map(function (p) { return p.text || ""; }).join("");
    } else {
      var endpoint = providerId === "custom" ? String(opts.endpoint || "").trim() : provider.endpoint;
      if (!/^https:\/\//.test(endpoint)) throw new Error("Please enter an https endpoint for your provider.");
      res = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + opts.key },
        body: JSON.stringify({
          model: model, temperature: 0,
          messages: [
            { role: "system", content: "You extract shopping constraints as JSON only." },
            { role: "user", content: prompt }
          ]
        })
      });
      if (!res.ok) throw providerError(providerId, res.status);
      data = await res.json();
      content = data && data.choices && data.choices[0] && data.choices[0].message &&
        data.choices[0].message.content;
    }
    var result = clean(extractJson(content), opts.products);
    if (resolved.warning) result.notes = [resolved.warning].concat(result.notes || []).slice(0, 4);
    return result;
  }

  var api = { PROVIDERS: PROVIDERS, parseLocally: parseLocally, clean: clean,
    promptFor: promptFor, extractJson: extractJson, callModel: callModel,
    resolveProvider: resolveProvider };
  global.AtelierBYOK = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
