/* Tools for browser AI agents (WebMCP), with a graceful fallback.
   Read-only tools return shop data. request_offer runs the same
   deterministic agents as the page. approve_offer can never book:
   it only asks the person on the page to review and approve. */
(function (global) {
  "use strict";

  function publicProduct(p) {
    return { product_id: p.id, name: p.name, material: p.material, width_cm: p.width_cm,
      price_eur: p.price_eur, stock: p.stock, lead_time_days: p.lead_time_days,
      door_width_needed_cm: p.door_width_needed_cm, finish: p.finish };
  }

  function createTools(deps) {
    function note(name, message) { if (deps.onToolCall) deps.onToolCall(name, message); }
    function products() { return deps.getProducts() || []; }


    function estimatedTotal(product, budget) {
      if (deps.runtime && deps.runtime.estimateTotal) return deps.runtime.estimateTotal(product, budget || null);
      return Math.round((product.price_eur + 29 + 25) * 100) / 100;
    }
    function fittingAlternatives(current, door, budget) {
      return products().filter(function (x) {
        return x.stock > 0 && x.door_width_needed_cm <= door && (!current || x.id !== current.id);
      }).map(function (x) {
        var total = estimatedTotal(x, budget);
        return { product_id: x.id, name: x.name, material: x.material,
          price_eur: x.price_eur, estimated_total_eur: total,
          door_width_needed_cm: x.door_width_needed_cm, user_door_cm: door,
          fits_door: true, within_budget: !budget || total <= budget,
          stock: x.stock, lead_time_days: x.lead_time_days };
      }).sort(function (a, b) {
        var aw = a.within_budget ? 0 : 1, bw = b.within_budget ? 0 : 1;
        return aw - bw || b.estimated_total_eur - a.estimated_total_eur;
      }).slice(0, 3);
    }
    function structureResult(result, product, request) {
      var door = Number(request.door_width_cm);
      var budget = Number(request.budget_eur) || null;
      var problems = result.problems || [];
      var reason = null, message = "";
      if (result.status === "deal") {
        message = "Offer ready for human approval on the page. Nothing is booked.";
      } else if (result.status === "not-found" || !product) {
        reason = "product_not_found";
        message = "No product with that product_id exists in the catalog.";
      } else if (problems.indexOf("door too narrow") !== -1) {
        reason = "door_too_narrow";
        message = product.name + " needs a " + product.door_width_needed_cm +
          " cm door, but the user door is " + door + " cm. No offer was made. Fitting alternatives are returned.";
      } else if (problems.some(function (x) { return /postcode/.test(x); })) {
        reason = "invalid_postcode";
        message = "A German postcode must be exactly 5 digits. No offer was made.";
      } else if (problems.indexOf("out of stock") !== -1) {
        reason = "out_of_stock";
        message = product.name + " is out of stock. No offer was made.";
      } else if (result.status === "no-deal") {
        reason = "over_budget";
        message = "The best possible total is still over the budget cap, so this quote cannot be approved. Raise the cap or choose an alternative.";
      } else if (result.status === "below-minimum") {
        reason = "below_minimum";
        message = "The total is below the stated minimum, so this quote cannot be approved as a deal.";
      } else {
        reason = result.status || "blocked";
        message = "No approvable offer was made: " + (problems.join(", ") || result.status) + ".";
      }
      var total = result.offer ? result.offer.total_eur : null;
      return {
        can_approve: result.status === "deal",
        reason_code: reason,
        approval_blocked_reason: result.status === "deal" ? null : reason,
        message: message,
        product_id: product ? product.id : request.product_id,
        product_name: product ? product.name : request.product_name,
        required_door_cm: product ? product.door_width_needed_cm : null,
        door_width_needed_cm: product ? product.door_width_needed_cm : null,
        user_door_cm: door,
        door_width_cm: door,
        fits_door: product ? door >= product.door_width_needed_cm : false,
        budget_eur: budget,
        total_eur: total,
        over_budget_by_eur: (budget && total && total > budget) ? Math.round((total - budget) * 100) / 100 : 0,
        alternatives: result.status === "deal" ? [] : fittingAlternatives(product, door, budget)
      };
    }

    return [
      {
        name: "search_products",
        description: "Search the furniture catalog by material, maximum price, door width or words.",
        inputSchema: { type: "object", properties: {
          material: { type: "string", enum: ["oak", "walnut", "pine"] },
          max_price_eur: { type: "number" },
          door_width_cm: { type: "number" },
          query: { type: "string" } } },
        annotations: { readOnlyHint: true, consequentialHint: false },
        execute: async function (input) {
          input = input || {};
          var list = products().filter(function (p) {
            return (!input.material || p.material === input.material) &&
              (!input.max_price_eur || p.price_eur <= Number(input.max_price_eur)) &&
              (!input.door_width_cm || p.door_width_needed_cm <= Number(input.door_width_cm)) &&
              (!input.query || p.name.toLowerCase().indexOf(String(input.query).toLowerCase()) !== -1);
          }).map(publicProduct);
          note("search_products", "An AI agent searched the catalog and found " + list.length + " pieces.");
          return { products: list };
        }
      },
      {
        name: "get_product",
        description: "Get one furniture piece by its product_id.",
        inputSchema: { type: "object", required: ["product_id"],
          properties: { product_id: { type: "string" } } },
        annotations: { readOnlyHint: true, consequentialHint: false },
        execute: async function (input) {
          var p = products().find(function (x) { return x.id === (input || {}).product_id; });
          note("get_product", p ? "An AI agent looked at " + p.name + "." : "An AI agent asked for a piece we do not have.");
          return p ? { product: publicProduct(p) } : { error: "not_found" };
        }
      },
      {
        name: "check_door_fit",
        description: "Check whether a piece fits through a door of the given width in cm.",
        inputSchema: { type: "object", required: ["product_id", "door_width_cm"],
          properties: { product_id: { type: "string" }, door_width_cm: { type: "number" } } },
        annotations: { readOnlyHint: true, consequentialHint: false },
        execute: async function (input) {
          input = input || {};
          var p = products().find(function (x) { return x.id === input.product_id; });
          if (!p) return { error: "not_found" };
          var fits = Number(input.door_width_cm) >= p.door_width_needed_cm;
          note("check_door_fit", "An AI agent checked the door fit for " + p.name + ": " + (fits ? "it fits." : "it does not fit."));
          return { product_id: p.id, door_width_cm: Number(input.door_width_cm),
            door_width_needed_cm: p.door_width_needed_cm, fits: fits };
        }
      },
      {
        name: "request_offer",
        description: "Ask the shop, maker, delivery, trust and arbiter agents for one complete delivered and assembled offer. This reserves nothing; the person must approve it on the page. Blocked and over-budget results return a structured reason_code, can_approve false, required and user door widths, and fitting alternatives with totals.",
        inputSchema: { type: "object", required: ["product_id", "budget_eur", "postcode", "door_width_cm"],
          properties: { product_id: { type: "string" }, budget_eur: { type: "number" },
            postcode: { type: "string" }, door_width_cm: { type: "number" } } },
        annotations: { readOnlyHint: false, consequentialHint: true },
        execute: async function (input) {
          input = input || {};
          var door = Number(input.door_width_cm);
          var budget = Number(input.budget_eur);
          var p = products().find(function (x) { return x.id === input.product_id; });
          var request = {
            product_id: input.product_id, product_name: p ? p.name : input.product_id,
            budget_eur: budget, postcode: String(input.postcode || ""),
            door_width_cm: door
          };
          var result = deps.runtime.runAgents(request, products());
          result.request = request;
          var structured = structureResult(result, p, request);
          result.structured = structured;
          if (deps.onOffer) deps.onOffer(result);
          note("request_offer", "An AI agent requested an offer" +
            (result.offer && structured.can_approve ? " for " + result.offer.product_name + " at \u20ac" + result.offer.total_eur.toFixed(2) + "." :
             structured.reason_code ? ". Blocked: " + structured.reason_code + ". Alternatives that fit are shown." : "."));
          return Object.assign({
            status: result.status, offer: result.offer, trace: result.trace,
            problems: result.problems || [], request: request,
            human_approval_required: true, booked: false
          }, structured);
        }
      },
      {
        name: "approve_offer",
        description: "Ask the person on this page to review and approve the current offer. This tool cannot approve or book anything itself. If the last offer was blocked or over budget it returns can_approve false with the reason.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: false, consequentialHint: true },
        execute: async function () {
          var offer = deps.getCurrentOffer ? deps.getCurrentOffer() : null;
          var last = deps.getLastResult ? deps.getLastResult() : null;
          if (deps.isOfferStale && deps.isOfferStale()) {
            note("approve_offer", "An AI agent asked for approval, but the offer is stale because the request inputs changed. Nothing is booked.");
            return { status: "stale_offer", can_approve: false, reason_code: "stale_offer",
              approval_blocked_reason: "stale_offer", booked: false, human_approval_required: true,
              offer: null, alternatives: [],
              message: "This offer is stale because the request inputs changed after it was created. Run request_offer again, then the person must approve the fresh offer on the page." };
          }
          if (!offer && last && last.structured && !last.structured.can_approve) {
            note("approve_offer", "An AI agent asked for approval, but the last offer cannot be approved: " + last.structured.reason_code + ". Nothing is booked.");
            return Object.assign({
              status: "not_approvable", booked: false, human_approval_required: true,
              message: "This offer cannot be approved. " + last.structured.message +
                " Choose a fitting alternative or change the request, then request a new offer."
            }, last.structured);
          }
          note("approve_offer", "An AI agent asked for approval. Nothing is booked until you press Approve offer.");
          if (deps.requestHumanApproval) deps.requestHumanApproval(offer);
          return { status: offer ? "human_approval_required" : "no_current_offer",
            can_approve: !!offer, reason_code: offer ? null : "no_current_offer",
            approval_blocked_reason: offer ? null : "no_current_offer",
            booked: false, human_approval_required: true,
            offer: offer || null, alternatives: [],
            message: offer
              ? "The offer is shown on the page. The person must press Approve offer themselves. This tool cannot approve or book it."
              : "There is no current approvable offer. Use request_offer first, then the person must approve on the page." };
        }
      }
    ];
  }

  /* Feature-detect both known homes for the API. Never throws. */
  function register(tools, env) {
    env = env || global;
    var contexts = [];
    try { if (env.document && env.document.modelContext) contexts.push(env.document.modelContext); } catch (e) {}
    try { if (env.navigator && env.navigator.modelContext) contexts.push(env.navigator.modelContext); } catch (e) {}
    var registered = [];
    contexts.slice(0, 1).forEach(function (ctx) {
      if (!ctx || typeof ctx.registerTool !== "function") return;
      tools.forEach(function (tool) {
        try {
          var r = ctx.registerTool(tool);
          if (r && typeof r.catch === "function") r.catch(function () {});
          registered.push(tool.name);
        } catch (e) { /* one tool failing must not break the shop */ }
      });
    });
    return { available: contexts.length > 0, registered: registered };
  }

  var api = { createTools: createTools, register: register };
  global.AtelierWebMCP = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
