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
        description: "Ask the shop, maker, delivery, trust and arbiter agents for one complete delivered and assembled offer. This reserves nothing; the person must approve it on the page.",
        inputSchema: { type: "object", required: ["product_id", "budget_eur", "postcode", "door_width_cm"],
          properties: { product_id: { type: "string" }, budget_eur: { type: "number" },
            postcode: { type: "string" }, door_width_cm: { type: "number" } } },
        annotations: { readOnlyHint: false, consequentialHint: true },
        execute: async function (input) {
          input = input || {};
          var p = products().find(function (x) { return x.id === input.product_id; });
          var result = deps.runtime.runAgents({
            product_id: input.product_id, product_name: p ? p.name : input.product_id,
            budget_eur: Number(input.budget_eur), postcode: String(input.postcode || ""),
            door_width_cm: Number(input.door_width_cm)
          }, products());
          if (deps.onOffer) deps.onOffer(result);
          note("request_offer", "An AI agent requested an offer" +
            (result.offer ? " for " + result.offer.product_name + " at €" + result.offer.total_eur.toFixed(2) + "." : "."));
          return { status: result.status, offer: result.offer,
            trace: result.trace, human_approval_required: true, booked: false };
        }
      },
      {
        name: "approve_offer",
        description: "Ask the person on this page to review and approve the current offer. This tool cannot approve or book anything itself.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: false, consequentialHint: true },
        execute: async function () {
          var offer = deps.getCurrentOffer ? deps.getCurrentOffer() : null;
          note("approve_offer", "An AI agent asked for approval. Nothing is booked until you press Approve offer.");
          if (deps.requestHumanApproval) deps.requestHumanApproval(offer);
          return { status: "human_approval_required", booked: false,
            message: offer
              ? "The offer is shown on the page. The person must press Approve offer themselves."
              : "There is no current offer. Use request_offer first, then the person must approve on the page." };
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
