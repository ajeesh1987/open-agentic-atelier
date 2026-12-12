/* Registered local site actions catalog.
   Each action declares name, purpose, input schema, effect and
   whether a human must confirm. Write actions are dispatched
   only after argument validation and, where required, explicit
   human confirmation on the page. */
(function (global) {
  "use strict";
  var CATALOG = [
    { name: "search_products", purpose: "Find pieces by material, price, door width or words",
      effect: "read", requires_confirmation: false,
      input_schema: { type: "object", properties: {
        material: { type: "string", enum: ["oak", "walnut", "pine"] },
        max_price_eur: { type: "number" }, door_width_cm: { type: "number" },
        query: { type: "string" } } } },
    { name: "get_product", purpose: "See one piece in detail",
      effect: "read", requires_confirmation: false,
      input_schema: { type: "object", required: ["product_id"],
        properties: { product_id: { type: "string" } } } },
    { name: "check_door_fit", purpose: "Check a piece fits a door width",
      effect: "read", requires_confirmation: false,
      input_schema: { type: "object", required: ["product_id", "door_width_cm"],
        properties: { product_id: { type: "string" }, door_width_cm: { type: "number" } } } },
    { name: "add_to_cart", purpose: "Add a piece to the visitor cart on this page",
      effect: "write", requires_confirmation: true,
      input_schema: { type: "object", required: ["product_id"],
        properties: { product_id: { type: "string" }, quantity: { type: "number" } } } },
    { name: "request_offer", purpose: "Ask the agents for one complete delivered and assembled offer, reserving nothing",
      effect: "write", requires_confirmation: false,
      input_schema: { type: "object", required: ["product_id", "budget_eur", "postcode", "door_width_cm"],
        properties: { product_id: { type: "string" }, budget_eur: { type: "number" },
          postcode: { type: "string" }, door_width_cm: { type: "number" } } } },
    { name: "approve_offer", purpose: "Ask the human to review and approve; the agent cannot book itself",
      effect: "write", requires_confirmation: true,
      input_schema: { type: "object", properties: {} } }
  ];

  function validateArgs(action, args) {
    var errors = [];
    args = args || {};
    (action.input_schema.required || []).forEach(function (k) {
      if (args[k] === undefined || args[k] === null || args[k] === "")
        errors.push(k + " is required");
    });
    Object.keys(action.input_schema.properties || {}).forEach(function (k) {
      if (args[k] === undefined || args[k] === null) return;
      var spec = action.input_schema.properties[k];
      if (spec.type === "number" && !isFinite(Number(args[k]))) errors.push(k + " must be a number");
      if (spec.type === "string" && typeof args[k] !== "string") errors.push(k + " must be a string");
      if (spec.enum && spec.enum.indexOf(args[k]) === -1) errors.push(k + " must be one of " + spec.enum.join(", "));
    });
    return { valid: errors.length === 0, errors: errors };
  }

  /* handlers: {action_name: fn(args)}; confirm(action,args)->bool for writes */
  async function dispatch(name, args, handlers, confirm) {
    var action = CATALOG.find(function (a) { return a.name === name; });
    if (!action) throw new Error("Unknown site action '" + name + "'. Failing closed.");
    var check = validateArgs(action, args);
    if (!check.valid) throw new Error("Invalid arguments for " + name + ": " + check.errors.join("; "));
    if (action.effect === "write" && action.requires_confirmation) {
      if (typeof confirm !== "function" || !(await confirm(action, args)))
        return { status: "confirmation_declined", action: name, booked: false };
    }
    var handler = handlers && handlers[name];
    if (typeof handler !== "function") throw new Error("No handler registered for " + name + ".");
    return handler(args || {});
  }

  var api = { CATALOG: CATALOG, validateArgs: validateArgs, dispatch: dispatch };
  global.AtelierActions = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
