/* Agent identity and human mandate (trust extension).
   An external agent identifies as an agent, never as a human.
   A human approves a mandate (budget limit and expiry), the
   agent signs its offer request with a browser-generated key,
   and the site verifies the signature and mandate before any
   offer is treated as authorised. Over-budget or expired
   mandates fail closed. Pricing rules live in runtime.js. */
(function (global) {
  "use strict";

  function canonical(value) {
    if (value === null || typeof value !== "object") return JSON.stringify(value);
    if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
    return "{" + Object.keys(value).sort().map(function (k) {
      return JSON.stringify(k) + ":" + canonical(value[k]);
    }).join(",") + "}";
  }
  function b64(bytes) {
    var bin = ""; var arr = new Uint8Array(bytes);
    for (var i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    return typeof btoa !== "undefined" ? btoa(bin)
      : Buffer.from(arr).toString("base64");
  }
  function unb64(s) {
    var bin = typeof atob !== "undefined" ? atob(s) : Buffer.from(s, "base64").toString("binary");
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr.buffer;
  }
  function subtle() {
    var c = global.crypto || (typeof crypto !== "undefined" ? crypto : null);
    return c && c.subtle ? c.subtle : null;
  }
  function randomId(prefix) {
    var c = global.crypto || (typeof crypto !== "undefined" ? crypto : null);
    var rand = c && c.randomUUID ? c.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
    return prefix + "-" + rand.toUpperCase();
  }
  async function sha256Hex(text) {
    var s = subtle();
    if (s) {
      var digest = await s.digest("SHA-256", new TextEncoder().encode(text));
      return Array.from(new Uint8Array(digest)).map(function (b) {
        return b.toString(16).padStart(2, "0");
      }).join("");
    }
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return "fnv" + (h >>> 0).toString(16);
  }

  async function createIdentity(input) {
    input = input || {};
    var agentName = String(input.agent_name || "").trim();
    var operator = String(input.operator || "").trim();
    var purpose = String(input.purpose || "").trim();
    if (!agentName || !operator || !purpose)
      throw new Error("Agent name, operator and purpose are all required. Agents identify as agents.");
    var identity = { type: "agent", agent_id: randomId("AGT"), agent_name: agentName,
      operator: operator, purpose: purpose, created_at: new Date().toISOString(),
      method: "demo-hash", public_jwk: null, _keyPair: null, _secret: null };
    var s = subtle();
    if (s && s.generateKey) {
      try {
        identity._keyPair = await s.generateKey(
          { name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
        identity.public_jwk = await s.exportKey("jwk", identity._keyPair.publicKey);
        identity.method = "WebCrypto ECDSA P-256";
        return identity;
      } catch (e) { /* fall through to clearly labelled demo hash */ }
    }
    identity._secret = randomId("SECRET") + "-" + Math.random().toString(36).slice(2);
    identity.method = "demo hash signature (WebCrypto unavailable)";
    return identity;
  }

  function createMandate(identity, input) {
    input = input || {};
    if (!identity || identity.type !== "agent") throw new Error("A mandate needs an identified agent.");
    if (input.human_approved !== true)
      throw new Error("A human must approve the mandate before the agent can act.");
    var budget = Number(input.budget_limit_eur);
    if (!(budget > 0)) throw new Error("Mandate needs a budget limit above zero.");
    var ttl = Number(input.ttl_minutes || 60);
    var now = input.now ? new Date(input.now) : new Date();
    return { mandate_id: randomId("MND"), agent_id: identity.agent_id,
      agent_name: identity.agent_name, operator: identity.operator, purpose: identity.purpose,
      budget_limit_eur: budget, issued_at: now.toISOString(),
      expires_at: new Date(now.getTime() + ttl * 60000).toISOString(),
      human_approved: true };
  }

  function checkMandate(mandate, totalEur, now) {
    if (!mandate) return { ok: false, reason: "no mandate" };
    var at = now ? new Date(now) : new Date();
    if (at.getTime() > new Date(mandate.expires_at).getTime())
      return { ok: false, reason: "mandate expired at " + mandate.expires_at };
    if (totalEur != null && Number(totalEur) > Number(mandate.budget_limit_eur))
      return { ok: false, reason: "total €" + Number(totalEur).toFixed(2) +
        " is over the mandate limit €" + Number(mandate.budget_limit_eur).toFixed(2) };
    return { ok: true, reason: "within mandate" };
  }

  async function signPayload(identity, payload) {
    var text = canonical(payload);
    var s = subtle();
    if (identity._keyPair && s) {
      var sig = await s.sign({ name: "ECDSA", hash: "SHA-256" },
        identity._keyPair.privateKey, new TextEncoder().encode(text));
      return { payload: payload, method: identity.method,
        public_jwk: identity.public_jwk, signature: b64(sig) };
    }
    return { payload: payload, method: identity.method, public_jwk: null,
      signature: await sha256Hex(identity._secret + "." + text) };
  }

  async function verifySigned(signed, identityForDemoHash) {
    if (!signed || !signed.payload || !signed.signature) return false;
    var text = canonical(signed.payload);
    var s = subtle();
    if (signed.public_jwk && s) {
      try {
        var key = await s.importKey("jwk", signed.public_jwk,
          { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        return await s.verify({ name: "ECDSA", hash: "SHA-256" }, key,
          unb64(signed.signature), new TextEncoder().encode(text));
      } catch (e) { return false; }
    }
    if (identityForDemoHash && identityForDemoHash._secret)
      return signed.signature === await sha256Hex(identityForDemoHash._secret + "." + text);
    return false;
  }

  async function signRequest(identity, mandate, request) {
    var check = checkMandate(mandate, null);
    if (!check.ok) throw new Error("Cannot sign request: " + check.reason + ". Failing closed.");
    if (mandate.agent_id !== identity.agent_id)
      throw new Error("Mandate belongs to a different agent. Failing closed.");
    return signPayload(identity, {
      type: "offer_request", mandate_id: mandate.mandate_id,
      agent_id: identity.agent_id, agent_name: identity.agent_name,
      operator: identity.operator, purpose: identity.purpose,
      budget_limit_eur: mandate.budget_limit_eur, expires_at: mandate.expires_at,
      request: { product_id: request.product_id, budget_eur: request.budget_eur==null?null:Number(request.budget_eur),
        postcode: String(request.postcode || ""), door_width_cm: Number(request.door_width_cm) },
      timestamp: new Date().toISOString()
    });
  }

  async function signReceipt(identity, mandate, order) {
    return signPayload(identity, {
      type: "receipt", mandate_id: mandate ? mandate.mandate_id : null,
      agent_id: identity.agent_id, agent_name: identity.agent_name,
      operator: identity.operator, order_id: order.id,
      product_name: order.product_name, total_eur: order.total_eur,
      postcode: order.postcode, timestamp: new Date().toISOString()
    });
  }

  var api = { canonical: canonical, createIdentity: createIdentity,
    createMandate: createMandate, checkMandate: checkMandate,
    signRequest: signRequest, signReceipt: signReceipt, verifySigned: verifySigned };
  global.AtelierIdentity = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
