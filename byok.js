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

  var DELIVERY_EUR = 29, ASSEMBLY_EUR = 25;
  function round2(n) { return Math.round(n * 100) / 100; }
  function listTotal(p) { return round2(p.price_eur + DELIVERY_EUR + ASSEMBLY_EUR); }
  function floorTotal(p) { return round2(p.price_eur * 0.9 + DELIVERY_EUR + ASSEMBLY_EUR); }
  function meetsMinimum(total, minBudget, exclusive) {
    return exclusive ? total > minBudget : total >= minBudget;
  }
  function matchesType(p, type) {
    if (!type) return true;
    var name = p.name.toLowerCase();
    if (type === "table") return name.indexOf("table") !== -1;
    if (type === "shelving") return name.indexOf("shelving") !== -1 || name.indexOf("bookshelf") !== -1;
    return name.indexOf(type) !== -1;
  }
  function alt(p, doorWidthCm) {
    var blocked = !!(doorWidthCm && p.door_width_needed_cm > doorWidthCm);
    return { product_id: p.id, product_name: p.name, material: p.material,
      total_eur: listTotal(p), door_width_needed_cm: p.door_width_needed_cm,
      door_blocked: blocked,
      reason: blocked ? "needs a " + p.door_width_needed_cm + " cm door, yours is " + doorWidthCm + " cm" : null };
  }

  /* Selection owns the minimum. A piece is only eligible for an
     "over X" request if its delivered and assembled total can meet X.
     "Over X" is a minimum only: no upper cap is invented. A cap applies
     only when the user states one ("under Y" / "up to Y").
     Door fit is a hard filter when a door width is known (stated in the
     request or taken from the form): a piece that cannot get through
     the door is never selected, only shown as an alternative with the
     door reason, and the next fitting piece above the minimum wins.
     If nothing in the requested category meets X, this returns a clear
     no-match with the closest pieces below and broader options above,
     instead of presenting an under-minimum piece as a deal. */
  function selectProduct(products, opts) {
    var excluded = opts.excluded || [];
    var base = (products || []).filter(function (p) {
      return p.stock > 0 && excluded.indexOf(p.material) === -1 &&
        (!opts.material || p.material === opts.material) && matchesType(p, opts.type);
    });
    var fitting = opts.doorWidthCm
      ? base.filter(function (p) { return p.door_width_needed_cm <= opts.doorWidthCm; }) : base;
    var pool = fitting;
    if (opts.widthCm) {
      var exact = pool.filter(function (p) { return p.width_cm === opts.widthCm; });
      if (exact.length) pool = exact;
    }
    if (opts.minBudget) {
      var eligible = pool.filter(function (p) {
        if (!meetsMinimum(listTotal(p), opts.minBudget, opts.minExclusive)) return false;
        if (!opts.budget) return true;
        /* With a cap too, the achievable final total must sit in range:
           list total if the cap allows it, otherwise the maker floor. */
        var finalTotal = listTotal(p) <= opts.budget ? listTotal(p) : floorTotal(p);
        return finalTotal <= opts.budget &&
          meetsMinimum(finalTotal, opts.minBudget, opts.minExclusive);
      }).sort(function (a, b) { return listTotal(a) - listTotal(b); });
      if (eligible.length) return { product: eligible[0], noMatch: false };
      var doorBlockedAbove = opts.doorWidthCm ? base.filter(function (p) {
          return p.door_width_needed_cm > opts.doorWidthCm &&
            meetsMinimum(listTotal(p), opts.minBudget, opts.minExclusive);
        }).sort(function (a, b) { return listTotal(a) - listTotal(b); }) : [];
      var closestBelow = base.slice()
        .sort(function (a, b) {
          var af = !opts.doorWidthCm || a.door_width_needed_cm <= opts.doorWidthCm ? 0 : 1;
          var bf = !opts.doorWidthCm || b.door_width_needed_cm <= opts.doorWidthCm ? 0 : 1;
          return af - bf || listTotal(b) - listTotal(a);
        })
        .filter(function (p) { return !meetsMinimum(listTotal(p), opts.minBudget, opts.minExclusive); });
      var closest = doorBlockedAbove.concat(closestBelow).slice(0, 3)
        .map(function (p) { return alt(p, opts.doorWidthCm); });
      var broader = (products || []).filter(function (p) {
        return p.stock > 0 && excluded.indexOf(p.material) === -1 &&
          (!opts.material || p.material === opts.material) &&
          (!opts.doorWidthCm || p.door_width_needed_cm <= opts.doorWidthCm) &&
          meetsMinimum(listTotal(p), opts.minBudget, opts.minExclusive) &&
          base.indexOf(p) === -1;
      }).sort(function (a, b) { return listTotal(a) - listTotal(b); }).slice(0, 3)
        .map(function (p) { return alt(p, opts.doorWidthCm); });
      return { product: null, noMatch: true, alternatives: closest, broaderAlternatives: broader };
    }
    if (opts.budget) {
      var within = pool.filter(function (p) { return floorTotal(p) <= opts.budget; })
        .sort(function (a, b) { return a.price_eur - b.price_eur; });
      if (within.length) return { product: within[0], noMatch: false };
      return { product: null, noMatch: true,
        alternatives: base.slice().sort(function (a, b) {
          var af = !opts.doorWidthCm || a.door_width_needed_cm <= opts.doorWidthCm ? 0 : 1;
          var bf = !opts.doorWidthCm || b.door_width_needed_cm <= opts.doorWidthCm ? 0 : 1;
          return af - bf || listTotal(a) - listTotal(b);
        }).slice(0, 3).map(function (p) { return alt(p, opts.doorWidthCm); }),
        broaderAlternatives: [] };
    }
    var sorted = pool.slice().sort(function (a, b) { return a.price_eur - b.price_eur; });
    if (sorted.length) return { product: sorted[0], noMatch: false, alternatives: [], broaderAlternatives: [] };
    return { product: null, noMatch: true,
      alternatives: base.slice().sort(function (a, b) { return listTotal(a) - listTotal(b); })
        .slice(0, 3).map(function (p) { return alt(p, opts.doorWidthCm); }),
      broaderAlternatives: [] };
  }

  function negatedMaterials(t) {
    var out = [];
    MATERIALS.forEach(function (m) {
      var re = new RegExp("\\b(?:non[-\\s]?|not|no|without|exclude|excluding|anything but|never)\\s*(?:an?\\s+)?" + m + "\\b");
      if (re.test(t)) out.push(m);
    });
    return out;
  }

  /* Door width is safety-critical: honour every common phrasing and
     never silently fall back to a default when the user stated one. */
  function parseDoorWidth(text) {
    var t = " " + String(text || "").toLowerCase().replace(/,/g, " ") + " ";
    var unit = "(?:\\s*(?:cm|centimetres?|centimeters?))?";
    var patterns = [
      new RegExp("\\bdoor(?:way| opening| width)?\\s*(?:is|measures|of|:|=)?\\s*(\\d{2,3})" + unit + "(?:\\s+wide)?\\b"),
      new RegExp("\\b(\\d{2,3})" + unit + "\\s+(?:wide\\s+)?(?:door|doorway|opening|entrance)\\b"),
      new RegExp("\\bfits?\\s+through\\s+(?:a\\s+|my\\s+|the\\s+)?(\\d{2,3})" + unit + "(?:\\s+(?:wide\\s+)?(?:door|doorway|opening))?\\b"),
      new RegExp("\\bthrough\\s+(?:a\\s+|my\\s+|the\\s+)?(\\d{2,3})" + unit + "\\s+(?:wide\\s+)?(?:door|doorway|opening)\\b"),
      new RegExp("\\b(?:doorway|opening|entrance)\\s*(?:is|measures|of|:|=)?\\s*(\\d{2,3})" + unit + "(?:\\s+wide)?\\b")
    ];
    for (var i = 0; i < patterns.length; i++) {
      var m = t.match(patterns[i]);
      if (m) { var n = Number(m[1]); if (n >= 30 && n <= 300) return n; }
    }
    /* Bare "width 72" counts as door width unless it clearly describes
       the piece itself (for example "desk width 140"). */
    var wm = t.match(/\bwidth\s*(?:is|of|:|=)?\s*(\d{2,3})(?:\s*(?:cm|centimetres?|centimeters?))?\b/);
    if (wm) {
      var before = t.slice(Math.max(0, wm.index - 32), wm.index);
      if (!/(?:desk|table|bench|bed|wardrobe|sideboard|bookshelf|shelving|piece|product)\s*$/.test(before)) {
        var wn = Number(wm[1]); if (wn >= 30 && wn <= 300) return wn;
      }
    }
    return null;
  }
  /* Never silently default a door the user mentioned but we could not read. */
  function doorWarning(text) {
    var t = String(text || "").toLowerCase();
    if (!/\b(?:door|doorway|entrance|opening)\b/.test(t)) return null;
    if (parseDoorWidth(text)) return null;
    return "You mentioned a door but I could not read its width, so please check Door width cm in the form before approving.";
  }

  /* Simple keyword fallback. Used with no key, and if a model call fails.
     Negation and comparators are honoured: "non oak" excludes oak, and
     "over 450" is a minimum, never silently inverted into a maximum. */
  /* German postcodes are exactly 5 digits. An explicitly mentioned
     postcode that is not 5 digits is an error to surface and block on,
     never something to silently ignore while keeping an old postcode. */
  function parsePostcode(text) {
    var t = String(text || "");
    var explicit = /\b(?:postcode|post\s*code|zip(?:\s*code)?|plz|delivered\s+to|delivery\s+to|ship(?:ped)?\s+to|send\s+to)\s*[:#]?\s*([A-Za-z0-9-]{3,10})\b/gi;
    var m, found = null;
    while ((m = explicit.exec(t)) !== null) found = m[1];
    if (found !== null) {
      return /^\d{5}$/.test(found)
        ? { postcode: found, invalid_postcode: null }
        : { postcode: null, invalid_postcode: found };
    }
    var loose = t.match(/\b(?:delivered|delivery|shipped|send)\s+([A-Za-z0-9-]{3,10})\b/i) ||
      t.match(/\bto\s+(\d{3,6})\b/);
    if (loose) return /^\d{5}$/.test(loose[1])
      ? { postcode: loose[1], invalid_postcode: null }
      : { postcode: null, invalid_postcode: loose[1] };
    var bare = t.match(/\b(\d{5})\b/);
    return { postcode: bare ? bare[1] : null, invalid_postcode: null };
  }
  function invalidPostcodeNote(v) {
    return "\u26a0 Invalid German postcode \u201c" + v + "\u201d: it must be exactly 5 digits, " +
      "for example 10115. The agents are blocked and nothing can be approved until you fix it.";
  }

  function parseLocally(text, products, defaults) {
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
    var minExclusive = !!(minMatch && /^(?:over|above|more than)/.test(minMatch[0].trim()));
    var budget = maxMatch ? Number(maxMatch[1]) : (plainMatch ? Number(plainMatch[1]) : null);
    var pc = parsePostcode(text);
    var doorWidth = parseDoorWidth(text);
    var widthMatch = type ? t.match(new RegExp(type.replace(" ", "\\s+") + "\\s*(\d{2,3})\\b")) : null;
    var notes = [];
    excluded.forEach(function (m) { notes.push("Excluded " + m + " as requested."); });
    if (minBudget && !budget) notes.push((minExclusive ? "Over" : "At least") + " \u20ac" + minBudget + " treated as a minimum total, not a maximum. No upper cap stated.");
    if (budget) notes.push("Budget cap \u20ac" + budget + ".");
    if (pc.invalid_postcode) notes.push(invalidPostcodeNote(pc.invalid_postcode));
    var dw = doorWarning(text); if (dw) notes.push(dw);
    return clean({
      product_id: null, width_cm: widthMatch ? Number(widthMatch[1]) : null,
      material: material, excluded_materials: excluded, product_type: type,
      requested_label: (excluded.length ? "non-" + excluded.join("/") + " " : "") +
        (material ? material + " " : "") + (type || "piece"),
      budget_eur: budget, min_budget_eur: minBudget, min_exclusive: minExclusive,
      postcode: pc.postcode, invalid_postcode: pc.invalid_postcode,
      door_width_cm: doorWidth,
      notes: notes
    }, products, defaults);
  }

  /* Allowlist only. Anything a model says about price, discount, stock,
     delivery or totals is dropped here, before the agents ever see it. */
  function clean(raw, products, defaults) {
    defaults = defaults || {};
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
    var minExclusive = raw.min_exclusive === true;
    var doorWidthCm = num(raw.door_width_cm, 30, 300) || num(defaults.door_width_cm, 30, 300);
    var suggested = (products || []).find(function (p) { return p.id === raw.product_id; }) || null;
    if (suggested && excluded.indexOf(suggested.material) !== -1) {
      notes.push("Ignored a suggested " + suggested.material + " piece because you excluded " + suggested.material + ".");
      suggested = null;
    }
    /* A suggested piece never overrides the stated constraints. With a
       minimum, always re-pick the closest piece that can meet it. */
    var selection = { product: null, noMatch: false, alternatives: [], broaderAlternatives: [] };
    var suggestedBlocked = !!(suggested && doorWidthCm && suggested.door_width_needed_cm > doorWidthCm);
    if (minBudget || material || type || excluded.length || budget || suggestedBlocked) {
      selection = selectProduct(products, {
        material: material || (suggestedBlocked && !type && !minBudget && !budget && !excluded.length ? suggested.material : null),
        type: type, widthCm: num(raw.width_cm, 30, 400),
        budget: budget, minBudget: minBudget, minExclusive: minExclusive,
        excluded: excluded, doorWidthCm: doorWidthCm
      });
    }
    var product = selection.product;
    if (suggestedBlocked && product && product.id !== suggested.id) {
      notes.push(suggested.name + " needs a " + suggested.door_width_needed_cm +
        " cm door, so it cannot fit your " + doorWidthCm + " cm door.");
    }
    if (!product && suggested && !suggestedBlocked && !minBudget && !selection.noMatch &&
        (!material || suggested.material === material) && matchesType(suggested, type)) {
      product = suggested;
    }
    if (minBudget && product && !budget) {
      /* Minimum only: budget stays null (no upper cap). The arbiter
         checks the total clears the minimum and, only if a cap was
         stated, that it also sits under that cap. */
      notes.push("Closest match above your minimum" +
        (doorWidthCm ? " that fits your " + doorWidthCm + " cm door" : "") + ": " +
        product.name + " at \u20ac" + listTotal(product).toFixed(2) +
        " delivered and assembled. Minimum " + (minExclusive ? "over" : "at least") +
        " \u20ac" + minBudget + ", no upper cap stated.");
    } else if (minBudget && product && budget) {
      notes.push("Minimum " + (minExclusive ? "over" : "at least") + " \u20ac" + minBudget +
        ", budget cap \u20ac" + budget + ".");
    }
    if (minBudget && selection.noMatch) {
      var what = (excluded.length ? "non-" + excluded.join("/") + " " : "") +
        (material ? material + " " : "") + (type || "piece");
      notes.push("No " + what + " comes to " + (minExclusive ? "over" : "at least") +
        " \u20ac" + minBudget + " delivered and assembled" +
        (doorWidthCm ? " and fits your " + doorWidthCm + " cm door" : "") +
        ", so there is no honest deal to show. " +
        "Pick a closest alternative below or adjust the request.");
      budget = budget || null;
    }
    if (!minBudget && selection.noMatch) {
      var what2 = (excluded.length ? "non-" + excluded.join("/") + " " : "") +
        (material ? material + " " : "") + (type || "piece");
      if (budget) {
        notes.push("No " + what2 + " fits" +
          (doorWidthCm ? " your " + doorWidthCm + " cm door" : "") +
          " within your \u20ac" + budget + " budget cap: the closest piece is over your cap" +
          (doorWidthCm ? " and/or will not fit your door" : "") +
          ", so there is no honest deal to show. Raise the cap" +
          (doorWidthCm ? ", check the door width," : "") + " or pick an alternative below.");
      } else if (doorWidthCm) {
        notes.push("No " + what2 + " fits your " + doorWidthCm +
          " cm door, so there is no honest deal to show. Check the door width or pick an alternative below.");
      }
    }
    var rawPostcode = String(raw.postcode == null ? "" : raw.postcode).trim();
    var postcode = /^\d{5}$/.test(rawPostcode) ? rawPostcode : null;
    var invalidPostcode = raw.invalid_postcode != null && String(raw.invalid_postcode).trim() !== ""
      ? String(raw.invalid_postcode).trim()
      : (rawPostcode && !postcode ? rawPostcode : null);
    if (invalidPostcode) {
      postcode = null;
      if (!notes.some(function (n) { return /invalid german postcode/i.test(n); }))
        notes.unshift(invalidPostcodeNote(invalidPostcode));
    }
    return {
      product_id: product ? product.id : null,
      product_name: product ? product.name : null,
      material: material, excluded_materials: excluded, product_type: type,
      requested_label: (excluded.length ? "non-" + excluded.join("/") + " " : "") +
        (material ? material + " " : "") + (type || "piece"),
      budget_eur: budget, min_budget_eur: minBudget, min_exclusive: minExclusive,
      no_match: !!selection.noMatch,
      alternatives: selection.alternatives || [],
      broader_alternatives: selection.broaderAlternatives || [],
      postcode: postcode, invalid_postcode: invalidPostcode,
      door_width_cm: doorWidthCm, notes: notes.slice(0, 6)
    };
  }

  function promptFor(text, products) {
    var catalog = (products || []).map(function (p) {
      return p.id + " (" + p.name + ", " + p.material + ")";
    }).join("; ");
    return "Turn this furniture shopping request into JSON constraints only. " +
      "Reply with one JSON object and nothing else, using only these keys: " +
      "product_id, material, excluded_materials, product_type, width_cm, budget_eur, min_budget_eur, min_exclusive, postcode, door_width_cm. " +
      "Honour negation: non/not/no/without oak means excluded_materials includes oak and material is not oak. " +
      "Under/below/up to X is budget_eur X; over/above/more than X is min_budget_eur X with min_exclusive true, at least X is min_budget_eur X with min_exclusive false, never budget_eur. " +
      "Door phrasings like 'my door is 72 cm wide', '72 cm wide door', 'doorway 72 cm', 'door 72 wide', '72 door' and 'fits through 72 cm' all mean door_width_cm 72; never default it. " +
      "Postcode is German and must be exactly 5 digits; copy it exactly as stated even if it looks invalid, never invent or correct one. " +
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

  function providerError(providerId, status, bodyText, model) {
    var body = String(bodyText || "");
    if ((providerId === "otari" || providerId === "otari_eu") &&
        (status === 424 || /provider_not_configured/i.test(body))) {
      var providerName = String(model || "").split(":")[0] || "that";
      return new Error("Mozilla Otari returned 424 (provider_not_configured): the \u201c" +
        providerName + "\u201d model provider is not configured or enabled in your Otari " +
        "organisation, so " + (model || "that model") + " cannot run. Check the Otari " +
        "dashboard for models your org can use, click Load models here and pick one of " +
        "those, or configure/enable that provider in Otari first. The simple fallback " +
        "reader was used instead, so your request still worked without the model.");
    }
    if ((providerId === "otari" || providerId === "otari_eu") && status === 421)
      return new Error("Mozilla Otari returned 421 (wrong region). EU keys (otk_v1_eu_...) need Mozilla Otari (EU); other keys need Mozilla Otari.");
    if ((providerId === "otari" || providerId === "otari_eu") && status === 401)
      return new Error("Mozilla Otari returned 401. Check your Otari API key and that its region matches the provider you chose (EU keys need Mozilla Otari (EU)).");
    if (status === 401)
      return new Error("Your AI provider returned 401. Check your API key.");
    return new Error("Your AI provider returned " + status + ".");
  }

  /* Lists models the visitor's Otari organisation can actually use,
     so nobody has to guess whether a provider is configured. */
  async function listModels(opts) {
    var resolved = resolveProvider(opts.provider, opts.key);
    var providerId = resolved.id;
    if (providerId !== "otari" && providerId !== "otari_eu")
      throw new Error("Load models is available for Mozilla Otari providers.");
    if (!opts.key) throw new Error("Paste your Otari API key first, then click Load models.");
    var endpoint = resolved.warning ? resolved.provider.endpoint
      : (String(opts.endpoint || "").trim() || resolved.provider.endpoint);
    var modelsUrl = endpoint.replace(/\/chat\/completions\/?$/, "") + "/models";
    if (!/^https:\/\//.test(modelsUrl)) throw new Error("Please enter an https Otari endpoint first.");
    var fetchImpl = opts.fetchImpl || global.fetch;
    var res = await fetchImpl(modelsUrl, {
      method: "GET",
      headers: { "Authorization": "Bearer " + opts.key }
    });
    if (!res.ok)
      throw providerError(providerId, res.status,
        await res.text().catch(function () { return ""; }), opts.model);
    var data = await res.json();
    var rows = Array.isArray(data) ? data
      : (data && (data.data || data.models)) || [];
    var models = rows.map(function (r) {
      return typeof r === "string" ? r : (r && (r.id || r.name)) || "";
    }).filter(Boolean);
    return { models: models, warning: resolved.warning, endpoint: modelsUrl };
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
      res = await fetchImpl((String(opts.endpoint || "").trim() || provider.endpoint).replace(/\/$/, "") + "/" + encodeURIComponent(model) + ":generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": opts.key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
      });
      if (!res.ok) throw providerError(providerId, res.status, await res.text().catch(function () { return ""; }), model);
      data = await res.json();
      content = data && data.candidates && data.candidates[0] &&
        data.candidates[0].content && data.candidates[0].content.parts &&
        data.candidates[0].content.parts.map(function (p) { return p.text || ""; }).join("");
    } else {
      var endpoint = resolved.warning ? provider.endpoint
        : (String(opts.endpoint || "").trim() || provider.endpoint);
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
      if (!res.ok) throw providerError(providerId, res.status, await res.text().catch(function () { return ""; }), model);
      data = await res.json();
      content = data && data.choices && data.choices[0] && data.choices[0].message &&
        data.choices[0].message.content;
    }
    var raw = extractJson(content);
    var statedDoor = parseDoorWidth(opts.text);
    if (statedDoor) raw.door_width_cm = statedDoor;
    var statedPc = parsePostcode(opts.text);
    if (statedPc.invalid_postcode) { raw.postcode = null; raw.invalid_postcode = statedPc.invalid_postcode; }
    else if (statedPc.postcode) { raw.postcode = statedPc.postcode; raw.invalid_postcode = null; }
    var result = clean(raw, opts.products, opts.defaults);
    var dwarn = doorWarning(opts.text);
    if (dwarn && !statedDoor) result.notes = [dwarn].concat(result.notes || []).slice(0, 5);
    if (resolved.warning) result.notes = [resolved.warning].concat(result.notes || []).slice(0, 5);
    return result;
  }

  var api = { PROVIDERS: PROVIDERS, parseLocally: parseLocally, clean: clean, selectProduct: selectProduct,
    promptFor: promptFor, extractJson: extractJson, callModel: callModel, listModels: listModels,
    providerError: providerError, parseDoorWidth: parseDoorWidth, doorWarning: doorWarning,
    parsePostcode: parsePostcode,
    resolveProvider: resolveProvider };
  global.AtelierBYOK = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
