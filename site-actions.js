async function products() {
  const r = await fetch(new URL("data/products.json", import.meta.url));
  const d = await r.json();
  return d.products || d;
}
export function registerActions(actions) {
  actions.register({
    name: "search_products",
    description: "Search Atelier furniture by material, maximum price, door width or words. Call this first to find pieces.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, properties: {
      material: { type: "string", enum: ["oak", "walnut", "pine"] },
      max_price_eur: { type: "number" },
      door_width_cm: { type: "number" },
      query: { type: "string" } } },
    execute: async (args = {}) => {
      let list = await products();
      if (args.material) list = list.filter(p => p.material === args.material);
      if (args.max_price_eur) list = list.filter(p => p.price_eur <= args.max_price_eur);
      if (args.door_width_cm) list = list.filter(p => (p.door_width_needed_cm || 0) <= args.door_width_cm);
      if (args.query) list = list.filter(p => JSON.stringify(p).toLowerCase().includes(String(args.query).toLowerCase()));
      return { ok: true, count: list.length, products: list.map(p => ({ id: p.id, name: p.name, material: p.material, price_eur: p.price_eur, door_width_needed_cm: p.door_width_needed_cm })) };
    }
  });
  actions.register({
    name: "get_product",
    description: "Get one Atelier piece in detail by product_id from search_products.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, required: ["product_id"], properties: { product_id: { type: "string" } } },
    execute: async (args) => {
      const p = (await products()).find(x => x.id === args.product_id);
      return p ? { ok: true, product: p } : { ok: false, reason: "Unknown product_id. Call search_products first." };
    }
  });
  actions.register({
    name: "check_door_fit",
    description: "Check whether a piece fits through a door width in cm.",
    effect: "read",
    inputSchema: { type: "object", additionalProperties: false, required: ["product_id", "door_width_cm"], properties: { product_id: { type: "string" }, door_width_cm: { type: "number" } } },
    execute: async (args) => {
      const p = (await products()).find(x => x.id === args.product_id);
      if (!p) return { ok: false, reason: "Unknown product_id. Call search_products first." };
      const needed = p.door_width_needed_cm || 0;
      return { ok: true, product_id: p.id, door_width_cm: args.door_width_cm, needed_cm: needed, fits: needed <= args.door_width_cm };
    }
  });
  actions.register({
    name: "request_offer",
    description: "Build one complete delivered and assembled offer for a piece, reserving nothing. Human approval is still required before anything is booked.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["product_id", "budget_eur", "postcode", "door_width_cm"], properties: {
      product_id: { type: "string" }, budget_eur: { type: "number" },
      postcode: { type: "string" }, door_width_cm: { type: "number" } } },
    execute: async (args) => {
      const p = (await products()).find(x => x.id === args.product_id);
      if (!p) return { ok: false, reason: "Unknown product_id. Call search_products first." };
      if (!/^[0-9]{5}$/.test(String(args.postcode))) return { ok: false, reason: "Postcode must be 5 digits." };
      const total = p.price_eur + (p.delivery_eur || 29) + (p.assembly_eur || 25);
      return { ok: true, booked: false, needs_human_approval: true, product_id: p.id, name: p.name,
        price_eur: p.price_eur, delivery_eur: p.delivery_eur || 29, assembly_eur: p.assembly_eur || 25,
        total_eur: total, budget_eur: args.budget_eur, within_budget: total <= args.budget_eur,
        fits_door: (p.door_width_needed_cm || 0) <= args.door_width_cm, postcode: args.postcode };
    }
  });
}
