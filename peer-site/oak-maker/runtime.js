/* Oak Maker runtime: deterministic workshop quotes in the browser.
   Prices are owned here, never by a model. Nothing is reserved
   without human approval at the calling shop. */
(function (global) {
  "use strict";
  var PRICES = { "oak-desk-140": 429, "oak-desk-160": 489, "walnut-desk-140": 529,
    "pine-table-180": 399, "oak-dining-200": 749, "walnut-sideboard": 899,
    "oak-bookshelf": 349, "pine-bed-160": 649, "oak-wardrobe": 1099,
    "walnut-coffee": 279, "oak-bench": 229, "pine-shelving": 179 };
  var MAX_DISCOUNT_PERCENT = 10, LEAD_TIME_DAYS = 7;
  function quote(productId) {
    var list = PRICES[productId];
    if (list == null) return { status: "unknown-piece", product_id: productId, booked: false };
    var counter = Math.round(list * (1 - MAX_DISCOUNT_PERCENT / 100) * 100) / 100;
    return { status: "quoted", product_id: productId, list_price_eur: list,
      quote_eur: counter, lead_time_days: LEAD_TIME_DAYS, booked: false,
      human_approval_required: true,
      trace: [
        { label: "Maker front agent", message: "Request received for " + productId + "." },
        { label: "Stock agent", message: "Material is in the workshop. Ready in " + LEAD_TIME_DAYS + " days." },
        { label: "Quote agent", message: "Workshop quote " + counter.toFixed(2) + " EUR, list " +
          list.toFixed(2) + " EUR. Delivery and assembly are quoted separately." }
      ] };
  }
  var api = { quote: quote, PRICES: PRICES, LEAD_TIME_DAYS: LEAD_TIME_DAYS };
  global.OakMakerRuntime = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
