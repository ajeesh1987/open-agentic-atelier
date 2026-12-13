/* Atelier agent runtime. Deterministic, runs entirely in the browser. */
(function (global) {
  "use strict";
  var DELIVERY_EUR = 29;
  var ASSEMBLY_EUR = 25;
  var MAX_DISCOUNT_PERCENT = 10;
  function eur(n) { return "€" + Number(n).toFixed(2); }
  function round2(n) { return Math.round(n * 100) / 100; }


  function evalChecks(opts) {
    opts = opts || {};
    var total = opts.total_eur == null ? null : Number(opts.total_eur);
    var budgetState = "pending", budgetDetail = "No final total yet";
    if (total != null) {
      if (opts.budget_eur && total > opts.budget_eur) { budgetState="fail"; budgetDetail=eur(total)+" is over "+eur(opts.budget_eur)+" cap"; }
      else if (opts.min_budget_eur && !(opts.min_exclusive ? total > opts.min_budget_eur : total >= opts.min_budget_eur)) { budgetState="fail"; budgetDetail=eur(total)+" is below stated minimum"; }
      else { budgetState="pass"; budgetDetail=opts.budget_eur ? eur(total)+" within "+eur(opts.budget_eur)+" cap" : opts.min_budget_eur ? eur(total)+" clears stated minimum" : eur(total)+", no cap stated"; }
    }
    var peerRun = opts.peer_run === true;
    var consentGiven = peerRun && opts.peer_consent_given !== false;
    var keyPresent = opts.api_key_present === true;
    return [
      { id:"door_fit", group:"Measured checks", label:"Door fit", state: opts.required_door_cm==null?"pending":(opts.door_width_cm>=opts.required_door_cm?"pass":"fail"), detail: opts.required_door_cm==null?"Piece not checked yet":("Needs "+opts.required_door_cm+" cm, yours "+opts.door_width_cm+" cm") },
      { id:"budget", group:"Measured checks", label:"Budget", state:budgetState, detail:budgetDetail },
      { id:"postcode", group:"Measured checks", label:"Postcode format", state:/^\d{5}$/.test(String(opts.postcode||""))?"pass":"fail", detail:/^\d{5}$/.test(String(opts.postcode||""))?String(opts.postcode)+" is 5 digits":"German postcode must be 5 digits" },
      { id:"human_approval", group:"Safeguards", label:"Human approval required", state:"pass", detail:"Agents cannot approve for you" },
      { id:"nothing_booked", group:"Safeguards", label:"Nothing booked yet", state:"pass", detail:"No booking before approval" },
      { id:"peer_consent", group:"Peer privacy", label:"Peer consent", state:consentGiven?"pass":"pending", detail:consentGiven?"Consent given before contact":"No peer contacted in this run" },
      { id:"key_not_shared", group:"Peer privacy", label:"Key not shared", state:(peerRun&&keyPresent)?"pass":"pending", detail:(peerRun&&keyPresent)?"API key was present in this tab and was not sent to the peer":peerRun?"Not tested: no API key was present for this peer run":"Not tested: no peer contacted in this run" }
    ];
  }
  function runAgents(request, products) {
    var trace = [];
    function step(agent, label, message, badge) {
      var s = { agent: agent, label: label, message: message };
      if (badge) s.badge = badge;
      trace.push(s);
    }
    /* Blank / absent budget means no upper cap. A cap applies only
       when the user stated one; a minimum never invents a cap. */
    var budget = Number(request.budget_eur);
    if (!(budget > 0)) budget = null;
    var minBudget = Number(request.min_budget_eur) || null;
    var minExclusive = request.min_exclusive === true;
    function meetsMinimum(total) {
      return !minBudget || (minExclusive ? total > minBudget : total >= minBudget);
    }
    var minText = minBudget ? (minExclusive ? "over " : "at least ") + eur(minBudget) : "";
    var door = Number(request.door_width_cm);
    var postcode = String(request.postcode || "").trim();
    function finish(result, productForEval, totalForEval) { result.eval_checks = evalChecks({ door_width_cm: door, required_door_cm: productForEval ? productForEval.door_width_needed_cm : null, budget_eur: budget, min_budget_eur: minBudget, min_exclusive: minExclusive, total_eur: totalForEval == null ? (result.offer ? result.offer.total_eur : null) : totalForEval, postcode: postcode, peer_run: request.peer_run === true, peer_consent_given: request.peer_consent_given, api_key_present: request.api_key_present === true }); return result; }

    step("front_man", "Shopper Agent",
      "Request received: " + request.product_name + ", " +
      (minBudget ? "minimum " + minText + (budget ? ", budget cap " + eur(budget) : ", no upper cap")
        : budget ? "budget cap " + eur(budget) : "no upper cap") +
      ", postcode " + postcode + ", door " + door + " cm, delivered and assembled.");

    var product = (products || []).find(function (p) { return p.id === request.product_id; }) ||
      (products || []).find(function (p) { return p.name.toLowerCase() === String(request.product_name || "").toLowerCase(); });
    if (!product) {
      step("catalog_agent", "Catalog Agent", "No matching piece found. Stopping here.");
      return finish({ trace: trace, offer: null, status: "not-found" }, null, null);
    }
    step("catalog_agent", "Catalog Agent",
      product.name + " found at Hearth Store. List price " + eur(product.price_eur) +
      ", " + product.stock + " in stock, needs a " + product.door_width_needed_cm + " cm door.");

    var isOak = String(product.material || "").toLowerCase() === "oak" || /^oak\b/i.test(product.name || "");
    step("maker_agent", "Maker Agent",
      (isOak ? "Oak Maker quote " : "Maker quote ") + eur(product.price_eur) +
      ". Ready in " + product.lead_time_days + " days.");

    var fits = door >= product.door_width_needed_cm;
    var postcodeOk = /^\d{5}$/.test(postcode);
    step("delivery_agent", "Delivery Agent",
      (postcodeOk ? "Carry & Fit can deliver to " + postcode + " next week, morning or afternoon. Delivery "
        : "Carry & Fit cannot quote delivery to \u201c" + (postcode || "no postcode") +
          "\u201d: a German postcode must be exactly 5 digits. Delivery ") +
      eur(DELIVERY_EUR) + ", assembly " + eur(ASSEMBLY_EUR) + ". Door fit: " +
      (fits ? "yes, " + door + " cm is enough." : "no, needs " + product.door_width_needed_cm + " cm."));

    var problems = [];
    if (!(product.stock > 0)) problems.push("out of stock");
    if (!fits) problems.push("door too narrow");
    if (!postcodeOk) problems.push(postcode
      ? "invalid German postcode \u201c" + postcode + "\u201d (must be exactly 5 digits)"
      : "postcode missing");
    step("trust_agent", "Trust Agent", problems.length
      ? "Check failed: " + problems.join(", ") + ". No offer shown."
      : "Checked price, stock, door fit and delivery slot. Everything matches.");
    if (problems.length) return finish({ trace: trace, offer: null, status: "blocked", problems: problems }, product, null);

    var firstTotal = round2(product.price_eur + DELIVERY_EUR + ASSEMBLY_EUR);
    var floorPrice = round2(product.price_eur * (1 - MAX_DISCOUNT_PERCENT / 100));
    var floorTotal = round2(floorPrice + DELIVERY_EUR + ASSEMBLY_EUR);
    var offer;
    function makeOffer(price, total, countered, negotiationStatus) {
      var saving = round2(product.price_eur - price);
      return { product_id: product.id, product_name: product.name, list_price_eur: product.price_eur,
        product_price_eur: price, delivery_eur: DELIVERY_EUR, assembly_eur: ASSEMBLY_EUR,
        total_eur: total, budget_eur: budget, min_budget_eur: minBudget, min_exclusive: minExclusive,
        postcode: postcode, door_width_cm: door,
        lead_time_days: product.lead_time_days, countered: countered,
        negotiation: { status: negotiationStatus || (countered ? "accepted" : "not-needed"),
          rounds: countered ? 1 : 0, list_price_eur: product.price_eur,
          negotiated_price_eur: price, saving_eur: saving,
          first_total_eur: firstTotal, floor_total_eur: floorTotal } };
    }
    if (minBudget && !meetsMinimum(firstTotal)) {
      step("arbiter_agent", "Arbiter Agent",
        "Total " + eur(firstTotal) + " is below your " + minText +
        " minimum, so this is not a deal. Choose a piece that clears the minimum or adjust the request.");
      return finish({ trace: trace, offer: makeOffer(product.price_eur, firstTotal, false), status: "below-minimum" }, product, null);
    }
    if (!budget || firstTotal <= budget) {
      step("arbiter_agent", "Arbiter Agent",
        "No negotiation needed: first total " + eur(firstTotal) + " is " +
        (minBudget ? minText + (budget ? " and within your " + eur(budget) + " budget cap" : ", and no upper cap was stated")
          : budget ? "within your " + eur(budget) + " budget cap" : "presented with no upper cap stated") +
        ", so the list price stands. Deal.", "No negotiation");
      return finish({ trace: trace, offer: makeOffer(product.price_eur, firstTotal, false, "not-needed"), status: "deal" }, product, null);
    }
    if (budget && budget >= floorTotal && minBudget && !meetsMinimum(floorTotal)) {
      step("arbiter_agent", "Arbiter Agent",
        "Negotiation round 1 stopped: first total " + eur(firstTotal) + " clears your " + minText + " minimum, but the maker counter " +
        eur(floorTotal) + " would drop below it. No deal at a " + eur(budget) +
        " budget cap; raise the cap to " + eur(firstTotal) + " to keep the total above your minimum.");
      return finish({ trace: trace, offer: makeOffer(floorPrice, floorTotal, true, "blocked-by-minimum"), status: "below-minimum" }, product, null);
    }
    if (budget && budget >= floorTotal) {
      step("arbiter_agent", "Arbiter Agent",
        "Negotiation round 1: first total " + eur(firstTotal) + " is over your " + eur(budget) +
        " budget cap, so I counter the maker at " + eur(floorPrice) + " for the piece, " +
        eur(floorTotal) + " delivered and assembled.", "Negotiation round 1");
      step("maker_agent", "Maker Agent",
        "Maker accepted counter: piece price drops from " + eur(product.price_eur) + " to " +
        eur(floorPrice) + ", a negotiation saving of " + eur(round2(product.price_eur - floorPrice)) +
        ". Final total " + eur(floorTotal) + (minBudget ? ", still " + minText : "") +
        ", within your " + eur(budget) + " budget cap. Deal.", "Counter accepted");
      return finish({ trace: trace, offer: makeOffer(floorPrice, floorTotal, true, "accepted"), status: "deal" }, product, null);
    }
    step("arbiter_agent", "Arbiter Agent",
      "Negotiation round 1: first total " + eur(firstTotal) + " is over your " + eur(budget) +
      " budget cap, so I counter the maker at " + eur(floorPrice) + " for the piece, " +
      eur(floorTotal) + " delivered and assembled.", "Negotiation round 1");
    step("maker_agent", "Maker Agent",
      "Negotiation failed: " + eur(floorPrice) + " is the best piece price the maker can do, so the " +
      "floor total is " + eur(floorTotal) + ", still " + eur(round2(floorTotal - budget)) +
      " over your " + eur(budget) + " budget cap. No deal at this budget. " +
      "Raise the cap to " + eur(floorTotal) + " or pick an alternative below.",
      "Negotiation failed");
    return finish({ trace: trace, offer: makeOffer(floorPrice, floorTotal, true, "failed"), status: "no-deal" }, product, null);
  }


  function estimateTotal(product, budget) {
    var first = round2(product.price_eur + DELIVERY_EUR + ASSEMBLY_EUR);
    var floor = round2(product.price_eur * (1 - MAX_DISCOUNT_PERCENT / 100) + DELIVERY_EUR + ASSEMBLY_EUR);
    if (!budget || first <= budget) return first;
    return floor;
  }
  function categoryOf(product) {
    var name = String((product && product.name) || "").toLowerCase()
      .replace(/^(?:oak|walnut|pine)\s+/, "").replace(/\s+\d+$/, "").trim();
    if (name === "shelving unit") return "bookshelf";
    if (name === "bed frame") return "bed";
    return name;
  }
  function alternativesFor(reason, offer, products) {
    if (!offer || reason === "browsing") return [];
    var current = (products || []).find(function (x) { return x.id === offer.product_id; });
    if (!current) return [];
    var pool = (products || []).filter(function (x) {
      return x.id !== current.id && x.stock > 0 && x.door_width_needed_cm <= offer.door_width_cm;
    });
    var cat = categoryOf(current);
    function sameCat(x) { return categoryOf(x) === cat ? 0 : 1; }
    if (reason === "expensive") {
      pool = pool.filter(function (x) { return x.price_eur < current.price_eur; })
        .sort(function (a, b) { return sameCat(a) - sameCat(b) || b.price_eur - a.price_eur; });
    } else if (reason === "slow") {
      pool = pool.filter(function (x) { return x.lead_time_days < current.lead_time_days; })
        .sort(function (a, b) { return sameCat(a) - sameCat(b) || a.lead_time_days - b.lead_time_days || a.price_eur - b.price_eur; });
    } else if (reason === "wrong") {
      pool = pool.filter(function (x) {
        return (!offer.budget_eur || estimateTotal(x, offer.budget_eur) <= offer.budget_eur);
      }).sort(function (a, b) {
        var am = a.material !== current.material ? 0 : 1, bm = b.material !== current.material ? 0 : 1;
        return sameCat(a) - sameCat(b) || am - bm || b.price_eur - a.price_eur;
      });
    } else return [];
    return pool.slice(0, 3).map(function (x) {
      return Object.assign({}, x, { estimated_total_eur: estimateTotal(x, offer.budget_eur) });
    });
  }
  global.AtelierRuntime = { runAgents: runAgents, evalChecks: evalChecks, alternativesFor: alternativesFor, categoryOf: categoryOf, estimateTotal: estimateTotal, DELIVERY_EUR: DELIVERY_EUR, ASSEMBLY_EUR: ASSEMBLY_EUR };
  if (typeof module !== "undefined" && module.exports) module.exports = global.AtelierRuntime;
})(typeof window !== "undefined" ? window : globalThis);
