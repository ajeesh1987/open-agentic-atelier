/* Atelier agent runtime. Deterministic, runs entirely in the browser. */
(function (global) {
  "use strict";
  var DELIVERY_EUR = 29;
  var ASSEMBLY_EUR = 25;
  var MAX_DISCOUNT_PERCENT = 10;
  function eur(n) { return "€" + Number(n).toFixed(2); }
  function round2(n) { return Math.round(n * 100) / 100; }

  function runAgents(request, products) {
    var trace = [];
    function step(agent, label, message) { trace.push({ agent: agent, label: label, message: message }); }
    var budget = Number(request.budget_eur);
    var door = Number(request.door_width_cm);
    var postcode = String(request.postcode || "").trim();

    step("front_man", "Shopper Agent",
      "Request received: " + request.product_name + ", budget " + eur(budget) +
      ", postcode " + postcode + ", door " + door + " cm, delivered and assembled.");

    var product = (products || []).find(function (p) { return p.id === request.product_id; }) ||
      (products || []).find(function (p) { return p.name.toLowerCase() === String(request.product_name || "").toLowerCase(); });
    if (!product) {
      step("catalog_agent", "Catalog Agent", "No matching piece found. Stopping here.");
      return { trace: trace, offer: null, status: "not-found" };
    }
    step("catalog_agent", "Catalog Agent",
      product.name + " found at Hearth Store. List price " + eur(product.price_eur) +
      ", " + product.stock + " in stock, needs a " + product.door_width_needed_cm + " cm door.");

    step("maker_agent", "Maker Agent",
      "Oak Maker quote " + eur(product.price_eur) + ". Ready in " + product.lead_time_days + " days.");

    var fits = door >= product.door_width_needed_cm;
    step("delivery_agent", "Delivery Agent",
      "Carry & Fit can deliver to " + postcode + " next week, morning or afternoon. Delivery " +
      eur(DELIVERY_EUR) + ", assembly " + eur(ASSEMBLY_EUR) + ". Door fit: " +
      (fits ? "yes, " + door + " cm is enough." : "no, needs " + product.door_width_needed_cm + " cm."));

    var problems = [];
    if (!(product.stock > 0)) problems.push("out of stock");
    if (!fits) problems.push("door too narrow");
    if (!postcode) problems.push("postcode missing");
    if (!(budget > 0)) problems.push("budget missing");
    step("trust_agent", "Trust Agent", problems.length
      ? "Check failed: " + problems.join(", ") + ". No offer shown."
      : "Checked price, stock, door fit and delivery slot. Everything matches.");
    if (problems.length) return { trace: trace, offer: null, status: "blocked", problems: problems };

    var firstTotal = round2(product.price_eur + DELIVERY_EUR + ASSEMBLY_EUR);
    var floorPrice = round2(product.price_eur * (1 - MAX_DISCOUNT_PERCENT / 100));
    var floorTotal = round2(floorPrice + DELIVERY_EUR + ASSEMBLY_EUR);
    var offer;
    if (firstTotal <= budget) {
      step("arbiter_agent", "Arbiter Agent",
        "First total " + eur(firstTotal) + " is within your " + eur(budget) + " budget. Deal.");
      offer = { product_id: product.id, product_name: product.name, list_price_eur: product.price_eur,
        product_price_eur: product.price_eur, delivery_eur: DELIVERY_EUR, assembly_eur: ASSEMBLY_EUR,
        total_eur: firstTotal, budget_eur: budget, postcode: postcode, door_width_cm: door,
        lead_time_days: product.lead_time_days, countered: false };
      return { trace: trace, offer: offer, status: "deal" };
    }
    if (budget >= floorTotal) {
      step("arbiter_agent", "Arbiter Agent",
        "First total " + eur(firstTotal) + " is over your " + eur(budget) +
        " budget. One counter from the maker brings it to " + eur(floorTotal) + ". Deal.");
      offer = { product_id: product.id, product_name: product.name, list_price_eur: product.price_eur,
        product_price_eur: floorPrice, delivery_eur: DELIVERY_EUR, assembly_eur: ASSEMBLY_EUR,
        total_eur: floorTotal, budget_eur: budget, postcode: postcode, door_width_cm: door,
        lead_time_days: product.lead_time_days, countered: true };
      return { trace: trace, offer: offer, status: "deal" };
    }
    step("arbiter_agent", "Arbiter Agent",
      "First total " + eur(firstTotal) + " is over your " + eur(budget) +
      " budget, and the best the maker can do is " + eur(floorTotal) + ". No deal at this budget.");
    offer = { product_id: product.id, product_name: product.name, list_price_eur: product.price_eur,
      product_price_eur: floorPrice, delivery_eur: DELIVERY_EUR, assembly_eur: ASSEMBLY_EUR,
      total_eur: floorTotal, budget_eur: budget, postcode: postcode, door_width_cm: door,
      lead_time_days: product.lead_time_days, countered: true };
    return { trace: trace, offer: offer, status: "no-deal" };
  }

  global.AtelierRuntime = { runAgents: runAgents, DELIVERY_EUR: DELIVERY_EUR, ASSEMBLY_EUR: ASSEMBLY_EUR };
})(window);
