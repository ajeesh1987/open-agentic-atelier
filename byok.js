/* Optional bring-your-own-key request understanding.
   The visitor's model only turns words into shopping constraints.
   Prices, discounts, stock and delivery are always owned by runtime.js. */
(function (global) {
  "use strict";

  var PROVIDERS = {
    openai: { label: "OpenAI", endpoint: "https://api.openai.com/v1/chat/completions", defaultModel: "gpt-4o-mini" },
    openrouter: { label: "OpenRouter", endpoint: "https://openrouter.ai/api/v1/chat/completions", defaultModel: "openai/gpt-4o-mini" },
    gemini: { label: "Google Gemini", endpoint: "https://generativelanguage.googleapis.com/v1beta/models", defaultModel: "gemini-2.0-flash" },
    custom: { label: "Custom (OpenAI-compatible)", endpoint: "", defaultModel: "" }
  };

  var TYPES = ["coffee table", "dining table", "sideboard", "bookshelf", "shelving", "wardrobe", "bench", "desk", "bed", "table"];
  var MATERIALS = ["oak", "walnut", "pine"];

  function pickProduct(products, material, type, widthCm, budget) {
    var scored = (products || []).map(function (p) {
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

  /* Simple keyword fallback. Used with no key, and if a model call fails. */
  function parseLocally(text, products) {
    var t = " " + String(text || "").toLowerCase() + " ";
    var material = MATERIALS.find(function (m) { return t.indexOf(" " + m + " ") !== -1 || t.indexOf(" " + m + ",") !== -1; }) || null;
    var type = TYPES.find(function (x) { return t.indexOf(x) !== -1; }) || null;
    var budgetMatch = t.match(/(?:under|below|max(?:imum)?|up to|budget(?: of)?|€|eur)\s*€?\s*(\d{2,5})/) ||
      t.match(/(\d{2,5})\s*(?:€|eur|euros?)\b/);
    var postcodeMatch = t.match(/\b(\d{5})\b/);
    var doorMatch = t.match(/(\d{2,3})\s*cm\s*door/) || t.match(/door(?: width)?\s*(?:of\s*)?(\d{2,3})\s*cm/);
    var widthMatch = type ? t.match(new RegExp(type.replace(" ", "\\s+") + "\\s*(\\d{2,3})\\b")) : null;
    var budget = budgetMatch ? Number(budgetMatch[1]) : null;
    var product = pickProduct(products, material, type, widthMatch ? Number(widthMatch[1]) : null, budget);
    return clean({
      product_id: product ? product.id : null,
      material: material, product_type: type,
      budget_eur: budget,
      postcode: postcodeMatch ? postcodeMatch[1] : null,
      door_width_cm: doorMatch ? Number(doorMatch[1]) : null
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
    var product = (products || []).find(function (p) { return p.id === raw.product_id; }) || null;
    if (!product && (material || type)) {
      product = pickProduct(products, material, type, num(raw.width_cm, 30, 400), budget);
    }
    var postcode = /^\d{4,5}$/.test(String(raw.postcode || "").trim())
      ? String(raw.postcode).trim() : null;
    return {
      product_id: product ? product.id : null,
      product_name: product ? product.name : null,
      material: material, product_type: type,
      budget_eur: budget, postcode: postcode,
      door_width_cm: num(raw.door_width_cm, 30, 300)
    };
  }

  function promptFor(text, products) {
    var catalog = (products || []).map(function (p) {
      return p.id + " (" + p.name + ", " + p.material + ")";
    }).join("; ");
    return "Turn this furniture shopping request into JSON constraints only. " +
      "Reply with one JSON object and nothing else, using only these keys: " +
      "product_id, material, product_type, width_cm, budget_eur, postcode, door_width_cm. " +
      "Use null for anything not stated. Never include prices, discounts, stock, delivery or totals; " +
      "the shop sets those. Catalog: " + catalog + ". Request: " + String(text || "");
  }

  function extractJson(content) {
    var s = String(content || "");
    var start = s.indexOf("{"), end = s.lastIndexOf("}");
    if (start === -1 || end <= start) throw new Error("Model did not return JSON constraints.");
    return JSON.parse(s.slice(start, end + 1));
  }

  /* Calls the visitor's chosen provider directly from their browser.
     The key is only put in that provider's auth header. */
  async function callModel(opts) {
    var provider = PROVIDERS[opts.provider] || PROVIDERS.openai;
    var model = String(opts.model || provider.defaultModel || "").trim();
    if (!opts.key) throw new Error("No key provided.");
    if (!model) throw new Error("Please enter a model name.");
    var fetchImpl = opts.fetchImpl || global.fetch;
    var prompt = promptFor(opts.text, opts.products);
    var res, data, content;

    if (opts.provider === "gemini") {
      res = await fetchImpl(provider.endpoint + "/" + encodeURIComponent(model) + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": opts.key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      if (!res.ok) throw new Error("Your AI provider returned " + res.status + ".");
      data = await res.json();
      content = data && data.candidates && data.candidates[0] &&
        data.candidates[0].content && data.candidates[0].content.parts &&
        data.candidates[0].content.parts.map(function (p) { return p.text || ""; }).join("");
    } else {
      var endpoint = opts.provider === "custom" ? String(opts.endpoint || "").trim() : provider.endpoint;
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
      if (!res.ok) throw new Error("Your AI provider returned " + res.status + ".");
      data = await res.json();
      content = data && data.choices && data.choices[0] && data.choices[0].message &&
        data.choices[0].message.content;
    }
    return clean(extractJson(content), opts.products);
  }

  var api = { PROVIDERS: PROVIDERS, parseLocally: parseLocally, clean: clean,
    promptFor: promptFor, extractJson: extractJson, callModel: callModel };
  global.AtelierBYOK = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
