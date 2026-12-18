const SUPABASE_URL = "https://knleehjjejfeobcmpwnw.supabase.co",
  SUPABASE_ANON =
    "sb_publishable_VPSO9nbXg5eVNMj03KpgdA_VSOuMDHw";
function isJwtUsable(token) {
  try {
    if (!token || "undefined" === token || "null" === token) return !1;
    const parts = token.split(".");
    if (3 !== parts.length) return !1;
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/"),
      expiresAt = 1e3 * Number(JSON.parse(atob(payload)).exp || 0);
    return !expiresAt || expiresAt > Date.now() + 3e4;
  } catch (_) {
    return !1;
  }
}
function hasAdminSession() {
  try {
    const saved = JSON.parse(localStorage.getItem("bariq_admin_auth_v1") || "null");
    if (saved && saved.ok && Number(saved.expires || 0) > Date.now() && (saved.refresh || saved.refreshToken || saved.access || saved.token)) return !0;
    return (
      "1" === sessionStorage.getItem("admin_ok") ||
      !!sessionStorage.getItem("admin_refresh_token")
    );
  } catch (_) {
    return !1;
  }
}
function rememberUserSession(authData) {
  if (!authData) return;
  try {
    if (authData.access_token) localStorage.setItem("x2_token", authData.access_token);
    if (authData.refresh_token) localStorage.setItem("x2_refresh_token", authData.refresh_token);
    if (authData.expires_in) localStorage.setItem("x2_token_expires_at", String(Date.now() + Number(authData.expires_in) * 1000));
  } catch (_) {}
}
async function refreshUserToken() {
  let refreshToken = "";
  try { refreshToken = localStorage.getItem("x2_refresh_token") || ""; } catch (_) {}
  if (!refreshToken) return "";
  try {
    const res = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { apikey: SUPABASE_ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    const data = await res.json().catch(function () { return {}; });
    if (!res.ok || !data.access_token) throw new Error("refresh failed");
    rememberUserSession(data);
    return data.access_token;
  } catch (_) {
    try {
      localStorage.removeItem("x2_token");
      localStorage.removeItem("x2_refresh_token");
      localStorage.removeItem("x2_token_expires_at");
    } catch (_) {}
    return "";
  }
}
function getStoredAuthToken() {
  const adminSession = hasAdminSession();
  try {
    const adminToken = sessionStorage.getItem("admin_token") || "";
    if (isJwtUsable(adminToken)) return adminToken;
    sessionStorage.removeItem("admin_token");
  } catch (_) {}
  try {
    const saved = JSON.parse(localStorage.getItem("bariq_admin_auth_v1") || "null");
    if (saved && saved.ok && Number(saved.expires || 0) > Date.now()) {
      const access = saved.access || saved.token || "";
      const refresh = saved.refresh || saved.refreshToken || "";
      if (refresh) sessionStorage.setItem("admin_refresh_token", refresh);
      if (saved.tokenExp) sessionStorage.setItem("admin_token_exp", String(saved.tokenExp));
      if (access && isJwtUsable(access)) {
        sessionStorage.setItem("admin_token", access);
        sessionStorage.setItem("admin_ok", "1");
        if (saved.name) sessionStorage.setItem("admin_name", saved.name);
        return access;
      }
    }
  } catch (_) {}
  if (adminSession) return "";
  try {
    const userToken = localStorage.getItem("x2_token") || "";
    if (isJwtUsable(userToken)) return userToken;
    localStorage.removeItem("x2_token");
  } catch (_) {}
  return "";
}
function restoreAdminSession() {
  try {
    const saved = JSON.parse(localStorage.getItem("bariq_admin_auth_v1") || sessionStorage.getItem("x2_admin_reports_session") || "null");
    if (!saved || !saved.ok || Date.now() > Number(saved.expires || 0)) return !1;
    if (saved.access || saved.token) sessionStorage.setItem("admin_token", saved.access || saved.token);
    if (saved.refresh || saved.refreshToken) sessionStorage.setItem("admin_refresh_token", saved.refresh || saved.refreshToken);
    if (saved.tokenExp) sessionStorage.setItem("admin_token_exp", String(saved.tokenExp));
    sessionStorage.setItem("admin_ok", "1");
    if (saved.name) sessionStorage.setItem("admin_name", saved.name);
    return !!(saved.token || saved.refreshToken);
  } catch (e) {
    return !1;
  }
}
function rememberAdminSession(name, authData) {
  const token = (authData && authData.access_token) || sessionStorage.getItem("admin_token") || "";
  const refreshToken = (authData && authData.refresh_token) || sessionStorage.getItem("admin_refresh_token") || "";
  if (!token && !refreshToken) return;
  const tokenExp = Date.now() + ((authData && authData.expires_in) || 3600) * 1000;
  const payload = {
    ok: !0,
    name: name || sessionStorage.getItem("admin_name") || "admin",
    access: token,
    refresh: refreshToken,
    tokenExp: tokenExp,
    expires: Date.now() + 30 * 24 * 60 * 60 * 1000
  };
  try {
    localStorage.setItem("bariq_admin_auth_v1", JSON.stringify(payload));
    sessionStorage.setItem("admin_token", token);
    sessionStorage.setItem("admin_refresh_token", refreshToken);
    sessionStorage.setItem("admin_token_exp", String(tokenExp));
    sessionStorage.setItem("admin_ok", "1");
  } catch (e) {}
}
function clearAdminSession() {
  try {
    sessionStorage.removeItem("admin_ok");
    sessionStorage.removeItem("admin_token");
    sessionStorage.removeItem("admin_refresh_token");
    sessionStorage.removeItem("admin_token_exp");
    sessionStorage.removeItem("admin_name");
    sessionStorage.removeItem("x2_admin_reports_session");
    localStorage.removeItem("bariq_admin_auth_v1");
  } catch (e) {}
}
async function refreshAdminToken() {
  restoreAdminSession();
  const refreshToken = sessionStorage.getItem("admin_refresh_token");
  if (!refreshToken) return null;
  try {
    const res = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { apikey: SUPABASE_ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    const data = await res.json();
    if (!res.ok) {
      clearAdminSession();
      return null;
    }
    if (data.access_token) {
      rememberAdminSession(sessionStorage.getItem("admin_name") || "admin", data);
      return data.access_token;
    }
  } catch (e) {}
  return null;
}
async function getValidAdminToken() {
  const token = sessionStorage.getItem("admin_token");
  const exp = parseInt(sessionStorage.getItem("admin_token_exp") || "0");
  if (!token && sessionStorage.getItem("admin_refresh_token")) return await refreshAdminToken();
  if (token && exp && (exp - Date.now()) < 5 * 60 * 1000) {
    const newToken = await refreshAdminToken();
    return newToken || token;
  }
  return token || null;
}
const SB_CACHE_PREFIX = "bariq_sb_cache_v1:",
  SB_TTL_SETTINGS = 10 * 60 * 1000,
  SB_TTL_CATALOG = 10 * 60 * 1000,
  SB_TTL_PRODUCTS = 2 * 60 * 1000,
  sbMemoryCache = new Map(),
  sbPendingRequests = new Map();
function isNetworkDebugEnabled() {
  try {
    return (
      location.search.includes("bariq_debug=1") ||
      localStorage.getItem("x2_debug_network") === "1"
    );
  } catch (_) {
    return !1;
  }
}
function recordSbNetwork(path, status, bytes) {
  if (!isNetworkDebugEnabled()) return;
  try {
    const stats =
      window.__bariqNetworkStats ||
      (window.__bariqNetworkStats = { total: 0, bytes: 0, endpoints: {} });
    const item =
      stats.endpoints[path] ||
      (stats.endpoints[path] = { count: 0, bytes: 0, status: status });
    stats.total += 1;
    stats.bytes += bytes || 0;
    item.count += 1;
    item.bytes += bytes || 0;
    item.status = status;
  } catch (_) {}
}
function readSbCache(key, ttl) {
  const now = Date.now(),
    mem = sbMemoryCache.get(key);
  if (mem && now - mem.ts < ttl) return mem.data;
  try {
    const raw = sessionStorage.getItem(SB_CACHE_PREFIX + key);
    if (!raw) return null;
    const row = JSON.parse(raw);
    if (!row || now - Number(row.ts || 0) >= ttl) return null;
    sbMemoryCache.set(key, { ts: row.ts, data: row.data });
    return row.data;
  } catch (_) {
    return null;
  }
}
function writeSbCache(key, data) {
  const row = { ts: Date.now(), data: data };
  sbMemoryCache.set(key, row);
  try {
    sessionStorage.setItem(SB_CACHE_PREFIX + key, JSON.stringify(row));
  } catch (_) {}
  return data;
}
function clearSbCache(prefix) {
  sbMemoryCache.forEach(function (_, key) {
    if (!prefix || key.indexOf(prefix) === 0) sbMemoryCache.delete(key);
  });
  try {
    Object.keys(sessionStorage).forEach(function (key) {
      if (
        key.indexOf(SB_CACHE_PREFIX) === 0 &&
        (!prefix || key.indexOf(SB_CACHE_PREFIX + prefix) === 0)
      )
        sessionStorage.removeItem(key);
    });
  } catch (_) {}
}
async function cachedSbFetch(path, ttl, opts) {
  const key = path;
  const cached = readSbCache(key, ttl);
  if (cached !== null) return cached;
  if (sbPendingRequests.has(key)) return sbPendingRequests.get(key);
  const promise = sbFetch(path, opts).then(function (data) {
    return writeSbCache(key, data);
  }).finally(function () {
    sbPendingRequests.delete(key);
  });
  sbPendingRequests.set(key, promise);
  return promise;
}
async function sbFetch(path, opts) {
  const retry = !(opts = opts || {}).__retriedAuth,
    adminSession = hasAdminSession();
  /* Treasury asset records contain nullable numeric/uuid columns. Older
     cached UI code used to serialize blank inputs as "", which Postgres
     correctly rejects for integer columns with 22P02. Sanitize at the final
     Data API boundary so every asset PATCH is safe regardless of its caller. */
  if (/^erp_fixed_assets(?:\?|$)/.test(String(path || "")) &&
      String(opts.method || "GET").toUpperCase() === "PATCH" && opts.body) {
    try {
      const assetPayload = typeof opts.body === "string" ? JSON.parse(opts.body) : opts.body;
      if (assetPayload && typeof assetPayload === "object" && !Array.isArray(assetPayload)) {
        ["useful_life_years"].forEach(function (key) {
          if (assetPayload[key] === "" || assetPayload[key] === undefined) assetPayload[key] = null;
          else if (assetPayload[key] !== null) assetPayload[key] = Number(assetPayload[key]);
        });
        ["supplier_id"].forEach(function (key) {
          if (assetPayload[key] === "" || assetPayload[key] === undefined) assetPayload[key] = null;
        });
        ["purchase_price", "down_payment", "financed_amount", "current_value",
          "salvage_value", "annual_depreciation", "book_value"].forEach(function (key) {
          if (!Object.prototype.hasOwnProperty.call(assetPayload, key)) return;
          if (assetPayload[key] === "" || assetPayload[key] === undefined) assetPayload[key] = null;
          else if (assetPayload[key] !== null) assetPayload[key] = Number(assetPayload[key]);
        });
        opts.body = JSON.stringify(assetPayload);
      }
    } catch (sanitizeError) {
      console.error("[Treasury] Invalid asset update payload", sanitizeError);
      throw sanitizeError;
    }
  }
  let storedToken = getStoredAuthToken();
  if (!storedToken && !adminSession && !opts.forceAnon)
    storedToken = await refreshUserToken();
  !storedToken &&
    !opts.forceAnon &&
    adminSession &&
    "function" == typeof refreshAdminToken &&
    (storedToken = (await refreshAdminToken()) || "");
  if (!storedToken && opts.requireAuth && !opts.forceAnon)
    throw new Error("جلسة الأدمن منتهية. سجّل الدخول مرة أخرى لتحديث الطلبات.");
  const authToken = opts.forceAnon ? "" : storedToken,
    res = await fetch(
      SUPABASE_URL + "/rest/v1/" + path,
      Object.assign({}, opts, {
        headers: Object.assign(
          {
            apikey: SUPABASE_ANON,
            ...(authToken ? { Authorization: "Bearer " + authToken } : {}),
            "Content-Type": "application/json",
            Prefer: opts.prefer || (opts.count ? "count=" + opts.count : "return=representation"),
          },
          opts.extraHeaders || {},
        ),
      }),
    );
  if (!res.ok) {
    const e = await res.text();
    if (
      (401 === res.status || 403 === res.status) &&
      adminSession &&
      retry &&
      "function" == typeof refreshAdminToken
    ) {
      try {
        sessionStorage.removeItem("admin_token");
      } catch (_) {}
      if (await refreshAdminToken())
        return sbFetch(path, Object.assign({}, opts, { __retriedAuth: !0 }));
    }
    if (
      (401 === res.status || 403 === res.status) &&
      storedToken &&
      retry &&
      !adminSession
    ) {
      const refreshed = await refreshUserToken();
      if (refreshed) return sbFetch(path, Object.assign({}, opts, { __retriedAuth: !0 }));
    }
    throw new Error("SB " + res.status + ": " + e);
  }
  const t = await res.text();
  recordSbNetwork(path, res.status, t.length);
  const data = t ? JSON.parse(t) : null;
  if (opts.returnMeta) {
    const range = res.headers.get("content-range") || "",
      countText = range.includes("/") ? range.split("/").pop() : "";
    return {
      data: data,
      count: countText && "*" !== countText ? parseInt(countText, 10) : null,
      status: res.status,
    };
  }
  return data;
}
  function applyGoogleAnalyticsSetting(id) {
    try {
      id = String(id || localStorage.getItem("x2_ga_id") || "").trim();
      if (!id || !/^(G|AW)-[A-Z0-9]+$/i.test(id)) return;
      localStorage.setItem("x2_ga_id", id);
      if (window.__x2GaInjected === id) return;
      window.__x2GaInjected = id;
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
      if (!document.querySelector('script[src="https://www.googletagmanager.com/gtag/js?id=' + id + '"]')) {
        var script = document.createElement('script');
        script.async = true;
        script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
        (document.head || document.documentElement).appendChild(script);
      }
      window.gtag('js', new Date());
      window.gtag('config', id);
    } catch (e) {}
  }
window.sbFetch = sbFetch;
function clampPageArgs(options, defaults) {
  const opts = options || {},
    page = Math.max(parseInt(opts.page || 1, 10) || 1, 1),
    requested = parseInt(opts.pageSize || defaults.pageSize || 30, 10) || defaults.pageSize || 30,
    pageSize = Math.max(1, Math.min(requested, defaults.maxPageSize || 100)),
    offset = (page - 1) * pageSize;
  return { opts: opts, page: page, pageSize: pageSize, offset: offset };
}
function cleanOrderParam(value, fallback, allowed) {
  const raw = String(value || fallback || "").trim(),
    parts = raw.split("."),
    field = parts[0],
    dir = (parts[1] || "desc").toLowerCase() === "asc" ? "asc" : "desc";
  return allowed.indexOf(field) >= 0 ? field + "." + dir : fallback;
}
function queryText(value) {
  return String(value || "").trim().replace(/[*,()]/g, " ").replace(/\s+/g, " ").slice(0, 80);
}
function addIlikeOr(parts, columns, value) {
  const q = queryText(value);
  if (!q) return;
  parts.push(
    "or=" +
      encodeURIComponent(
        columns.map(function (col) {
          return col + ".ilike.*" + q + "*";
        }).join(","),
      ),
  );
}
const ORDER_LIST_SELECT = [
    "id",
    "order_number",
    "customer_id",
    "customer_name",
    "customer_phone",
    "customer_email",
    "total",
    "status",
    "payment_status",
    "shipping_cost",
    "items",
    "cashback",
    "cashback_status",
    "created_at"
  ].join(","),
  CUSTOMER_LIST_SELECT = [
    "id",
    "full_name",
    "name",
    "phone",
    "email",
    "country",
    "city",
    "address",
    "active",
    "blocked",
    "created_at"
  ].join(",");
const SupaCustomers = {
    upsert: async function (c) {
      if (c.phone) {
        const rows = await sbFetch(
          "customers?phone=eq." + encodeURIComponent(c.phone) + "&limit=1",
        ).catch(function () {
          return [];
        });
        if (rows && rows[0])
          return sbFetch("customers?id=eq." + rows[0].id, {
            method: "PATCH",
            body: JSON.stringify({
              full_name: c.name || c.full_name || rows[0].full_name,
              email: c.email || rows[0].email,
              city: c.city || rows[0].city,
              address: c.address || rows[0].address,
            }),
          });
      }
      return sbFetch("customers", {
        method: "POST",
        body: JSON.stringify({
          full_name: c.name || c.full_name || "",
          email: c.email || "",
          phone: c.phone || "",
          country: c.country || "",
          city: c.city || "",
          address: c.address || "",
          active: !0,
        }),
      });
    },
    getPage: async function (options) {
      const p = clampPageArgs(options, { pageSize: 50, maxPageSize: 200 }),
        parts = [
          "select=" + encodeURIComponent(CUSTOMER_LIST_SELECT),
          "limit=" + p.pageSize,
          "offset=" + p.offset,
          "order=" +
            cleanOrderParam(p.opts.sort, "created_at.desc", [
              "created_at",
              "full_name",
              "phone",
              "email",
              "city",
            ]),
        ];
      if (p.opts.active !== undefined && p.opts.active !== null && p.opts.active !== "")
        parts.push("active=eq." + (p.opts.active ? "true" : "false"));
      if (p.opts.phone) parts.push("phone=ilike.*" + encodeURIComponent(queryText(p.opts.phone)) + "*");
      if (p.opts.email) parts.push("email=ilike.*" + encodeURIComponent(queryText(p.opts.email)) + "*");
      if (p.opts.dateFrom) parts.push("created_at=gte." + encodeURIComponent(p.opts.dateFrom));
      if (p.opts.dateTo) parts.push("created_at=lte." + encodeURIComponent(p.opts.dateTo));
      addIlikeOr(parts, ["full_name", "name", "phone", "email", "city"], p.opts.search);
      const meta = await sbFetch("customers?" + parts.join("&"), {
        count: p.opts.includeCount ? p.opts.countMode || "planned" : "",
        returnMeta: !0,
      });
      return {
        data: meta.data || [],
        count: meta.count,
        page: p.page,
        pageSize: p.pageSize,
        hasMore: (meta.data || []).length === p.pageSize,
      };
    },
    getAll: async function (limit) {
      const all = [];
      let offset = 0;
      const max = Math.min(Math.max(parseInt(limit || 20, 10) || 20, 1), 20);
      console.warn("[Supabase] Customers.getAll is deprecated; use Customers.getPage(). Limited to " + max + " rows.");
      for (;;) {
        const size = Math.min(20, max - offset);
        if (size <= 0) break;
        const batch = await sbFetch(
          "customers?select=" + encodeURIComponent(CUSTOMER_LIST_SELECT) + "&order=created_at.desc&limit=" + size + "&offset=" + offset,
        );
        if (!batch || !batch.length) break;
        if ((all.push(...batch), batch.length < 20)) break;
        offset += 20;
      }
      return all;
    },
    getByPhone: async function (phone) {
      return sbFetch(
        "customers?phone=eq." + encodeURIComponent(phone) + "&limit=1",
      );
    },
    delete: async function (id) {
      return sbFetch("customers?id=eq." + id, {
        method: "DELETE",
        prefer: "return=minimal",
      });
    },
  },
  SupaOrders = {
    insert: async function (order) {
      var customerId = null,
        customerName = order.customerName || "",
        customerPhone = order.customerPhone || "",
        customerEmail = order.customerEmail || "";
      if (order.customerPhone || order.customerName)
        try {
          var cr = await SupaCustomers.upsert({
            name: order.customerName,
            phone: order.customerPhone,
            email: order.customerEmail,
            city: (order.address || {}).city || "",
            address: order.address
              ? (
                  (order.address.street || "") +
                  " " +
                  (order.address.building || "")
                ).trim()
              : "",
          });
          customerId = cr && cr[0] ? cr[0].id : null;
        } catch (e) {}
      return sbFetch("orders", {
        method: "POST",
        prefer: "resolution=ignore-duplicates,return=minimal",
        body: JSON.stringify({
          order_number: order.id,
          customer_id: customerId,
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_email: customerEmail,
          total: parseFloat(order.total) || 0,
          status: order.status || "pending",
          payment_method: "whatsapp",
          payment_status: "unpaid",
          shipping_cost: 0,
          notes: order.notes || null,
          items: order.items || [],
          cashback: order.cashback || 5,
          cashback_status: order.cashbackStatus || "pending",
          affiliate_referral_id:
            order.affiliateReferralId ||
            (() => {
              try {
                const stored = JSON.parse(
                  localStorage.getItem("bariq_affiliate_referral_v1") || "null",
                );
                return stored && stored.id &&
                  (!stored.expiresAt || Date.parse(stored.expiresAt) > Date.now())
                  ? stored.id
                  : null;
              } catch (e) {
                return null;
              }
            })(),
        }),
      });
    },
    getPage: async function (options) {
      const p = clampPageArgs(options, { pageSize: 50, maxPageSize: 200 }),
        parts = [
          "select=" + encodeURIComponent(ORDER_LIST_SELECT),
          "limit=" + p.pageSize,
          "offset=" + p.offset,
          "order=" +
            cleanOrderParam(p.opts.sort, "created_at.desc", [
              "created_at",
              "status",
              "total",
              "order_number",
              "payment_status",
            ]),
        ];
      if (p.opts.status) parts.push("status=eq." + encodeURIComponent(p.opts.status));
      if (p.opts.customerId) parts.push("customer_id=eq." + encodeURIComponent(p.opts.customerId));
      if (p.opts.customerPhone)
        parts.push("customer_phone=ilike.*" + encodeURIComponent(queryText(p.opts.customerPhone)) + "*");
      if (p.opts.dateFrom) parts.push("created_at=gte." + encodeURIComponent(p.opts.dateFrom));
      if (p.opts.dateTo) parts.push("created_at=lte." + encodeURIComponent(p.opts.dateTo));
      addIlikeOr(parts, ["order_number", "customer_name", "customer_phone", "customer_email"], p.opts.search);
      const meta = await sbFetch("orders?" + parts.join("&"), {
        count: p.opts.includeCount ? p.opts.countMode || "planned" : "",
        returnMeta: !0,
      });
      return {
        data: meta.data || [],
        count: meta.count,
        page: p.page,
        pageSize: p.pageSize,
        hasMore: (meta.data || []).length === p.pageSize,
      };
    },
    getAll: async function (limit) {
      const all = [];
      const max = Math.min(Math.max(parseInt(limit || 20, 10) || 20, 1), 20);
      let page = 1;
      for (;;) {
        const size = Math.min(20, max - all.length);
        if (size <= 0) break;
        const res = await this.getPage({ page, pageSize: size, sort: "created_at.desc" });
        const batch = res && Array.isArray(res.data) ? res.data : [];
        if (!batch || !batch.length) break;
        all.push(...batch);
        if (batch.length < size) break;
        page += 1;
      }
      return all;
    },
    getByPhone: async function (phone, limit) {
      const max = Math.min(Math.max(parseInt(limit || 20, 10) || 20, 1), 20);
      try {
        return await sbFetch("rpc/get_orders_by_phone", {
          method: "POST",
          body: JSON.stringify({ p_phone: phone, p_limit: max }),
        });
      } catch (e) {
        return (
          console.warn(
            "[Supabase] get_orders_by_phone RPC unavailable, falling back to direct query:",
            e.message,
          ),
          sbFetch(
            "orders?customer_phone=eq." +
              encodeURIComponent(phone) +
              "&select=" + encodeURIComponent(ORDER_LIST_SELECT) +
              "&order=created_at.desc&limit=" + max,
          )
        );
      }
    },
    updateStatus: async function (orderNum, status) {
      return sbFetch("orders?order_number=eq." + encodeURIComponent(orderNum), {
        method: "PATCH",
        body: JSON.stringify({ status: status }),
      });
    },
    updateCashback: async function (orderNum, cbStatus) {
      return sbFetch("orders?order_number=eq." + encodeURIComponent(orderNum), {
        method: "PATCH",
        body: JSON.stringify({ cashback_status: cbStatus }),
      });
    },
  },
  SupaSettings = {
    get: async function () {
      var r = await cachedSbFetch("settings?limit=1", SB_TTL_SETTINGS, { forceAnon: true }).catch(function () {
        return [];
      });
      var settings = r && r[0] ? r[0] : {};
      applyGoogleAnalyticsSetting(settings.google_analytics);
      return settings;
    },
    save: async function (obj) {
      var cur = await this.get();
      clearSbCache("settings?");
      return cur.id
        ? sbFetch("settings?id=eq." + cur.id, {
            method: "PATCH",
            body: JSON.stringify(obj),
          })
        : sbFetch("settings", {
            method: "POST",
            body: JSON.stringify(
              Object.assign(
                { site_name: "Bariq", currency: "AED", language: "ar" },
                obj,
              ),
            ),
          });
    },
  },
  SupaCategories = {
    getAll: async function () {
      return cachedSbFetch(
        "categories?active=eq.true&order=sort_order.asc",
        SB_TTL_CATALOG,
      );
    },
    insert: async function (c) {
      clearSbCache("categories?");
      return sbFetch("categories", {
        method: "POST",
        body: JSON.stringify({
          name_ar: c.nameAr,
          name_en: c.nameEn || c.nameAr,
          image: c.image || "",
          icon: c.icon || "",
          sort_order: c.order || 0,
          active: !0,
        }),
      });
    },
    update: async function (id, d) {
      clearSbCache("categories?");
      return sbFetch("categories?id=eq." + id, {
        method: "PATCH",
        body: JSON.stringify(d),
      });
    },
    remove: async function (id) {
      clearSbCache("categories?");
      return sbFetch("categories?id=eq." + id, {
        method: "PATCH",
        body: JSON.stringify({ active: !1 }),
      });
    },
  },
  SupaSubcategories = {
    getAll: async function () {
      return cachedSbFetch(
        "subcategories?active=eq.true&order=sort_order.asc",
        SB_TTL_CATALOG,
      );
    },
    getByCategory: async function (catId) {
      return cachedSbFetch(
        "subcategories?category_id=eq." +
          catId +
          "&active=eq.true&order=sort_order.asc",
        SB_TTL_CATALOG,
      );
    },
    insert: async function (s) {
      clearSbCache("subcategories?");
      return sbFetch("subcategories", {
        method: "POST",
        body: JSON.stringify({
          category_id: s.categoryId,
          name_ar: s.nameAr,
          name_en: s.nameEn || s.nameAr,
          image: s.image || "",
          sort_order: s.order || 0,
          active: !0,
        }),
      });
    },
  },
  PRODUCT_LIST_SELECT = [
    "id",
    "name_ar",
    "name_en",
    "category_id",
    "subcategory_id",
    "price",
    "old_price",
    "stock",
    "image",
    "rating",
    "featured",
    "active",
    "sort_order",
    "created_at",
  ].join(","),
  PRODUCT_LEGACY_SELECT = [
    "id",
    "name_ar",
    "name_en",
    "description_ar",
    "description_en",
    "category_id",
    "subcategory_id",
    "price",
    "old_price",
    "stock",
    "image",
    "gallery",
    "rating",
    "featured",
    "active",
    "sort_order",
    "created_at",
    "updated_at"
  ].join(","),
  PRODUCT_DETAIL_SELECT = "*",
  productListCache = new Map(),
  SupaProducts = {
    getAll: async function (limit) {
      const max = Math.min(
          Math.max(parseInt(limit || 20, 10) || 20, 1),
          5000,
        ),
        pageSize = Math.min(100, max),
        cacheKey = "active:" + max,
        cached = productListCache.get(cacheKey),
        all = [];
      if (cached && Date.now() - cached.ts < SB_TTL_PRODUCTS) {
        return cached.promise || cached.data;
      }
      const promise = (async function () {
        for (let offset = 0; offset < max; offset += pageSize) {
          const size = Math.min(pageSize, max - offset),
            baseQuery =
              "active=eq.true&order=sort_order.asc&limit=" +
              size +
              "&offset=" +
              offset;
          let batch;
          batch = await sbFetch("products?" + baseQuery);
          if (!batch || !batch.length) break;
          all.push(...batch);
          if (batch.length < size) break;
        }
        productListCache.set(cacheKey, { ts: Date.now(), data: all });
        return all;
      })();
      productListCache.set(cacheKey, { ts: Date.now(), promise: promise });
      return promise;
    },
    getFeatured: async function () {
      return cachedSbFetch(
        "products?select=" + encodeURIComponent(PRODUCT_LIST_SELECT) + "&featured=eq.true&active=eq.true&order=sort_order.asc&limit=12",
        SB_TTL_PRODUCTS,
      );
    },
    getByCategory: async function (catId) {
      return cachedSbFetch(
        "products?select=" + encodeURIComponent(PRODUCT_LIST_SELECT) + "&category_id=eq." +
          catId +
          "&active=eq.true&order=sort_order.asc&limit=30",
        SB_TTL_PRODUCTS,
      );
    },
    getPage: async function (options) {
      const p = clampPageArgs(options, { pageSize: 24, maxPageSize: 60 }),
        parts = [
          "select=" + encodeURIComponent(PRODUCT_LIST_SELECT),
          "limit=" + p.pageSize,
          "offset=" + p.offset,
          "order=" +
            cleanOrderParam(p.opts.sort, "sort_order.asc", [
              "sort_order",
              "created_at",
              "price",
              "old_price",
              "stock",
              "rating",
            ]),
        ];
      if (p.opts.active !== undefined && p.opts.active !== null && p.opts.active !== "")
        parts.push("active=eq." + (p.opts.active ? "true" : "false"));
      else parts.push("active=eq.true");
      if (p.opts.featured !== undefined && p.opts.featured !== null && p.opts.featured !== "")
        parts.push("featured=eq." + (p.opts.featured ? "true" : "false"));
      if (p.opts.categoryId) parts.push("category_id=eq." + encodeURIComponent(p.opts.categoryId));
      if (p.opts.subcategoryId) parts.push("subcategory_id=eq." + encodeURIComponent(p.opts.subcategoryId));
      const meta = await cachedSbFetch("products?" + parts.join("&"), SB_TTL_PRODUCTS, {
        count: p.opts.includeCount ? p.opts.countMode || "planned" : "",
        returnMeta: !0,
      });
      return {
        data: meta.data || [],
        count: meta.count,
        page: p.page,
        pageSize: p.pageSize,
        hasMore: (meta.data || []).length === p.pageSize,
      };
    },
    getByCategoryPage: async function (options) {
      return this.getPage(options || {});
    },
    search: async function (query, options) {
      const p = clampPageArgs(options, { pageSize: 12, maxPageSize: 30 }),
        q = queryText(query);
      if (!q) return { data: [], count: 0, page: p.page, pageSize: p.pageSize, hasMore: !1 };
      const parts = [
        "select=" + encodeURIComponent(PRODUCT_LIST_SELECT),
        "active=eq.true",
        "limit=" + p.pageSize,
        "offset=" + p.offset,
        "order=" + cleanOrderParam(p.opts.sort, "sort_order.asc", ["sort_order", "created_at", "price", "rating"]),
      ];
      addIlikeOr(parts, ["name_ar", "name_en"], q);
      const meta = await cachedSbFetch("products?" + parts.join("&"), SB_TTL_PRODUCTS, {
        count: p.opts.includeCount ? p.opts.countMode || "planned" : "",
        returnMeta: !0,
      });
      return {
        data: meta.data || [],
        count: meta.count,
        page: p.page,
        pageSize: p.pageSize,
        hasMore: (meta.data || []).length === p.pageSize,
      };
    },
    getById: async function (id) {
      var r = await cachedSbFetch(
        "products?select=" + encodeURIComponent(PRODUCT_DETAIL_SELECT) + "&id=eq." + id + "&limit=1",
        SB_TTL_PRODUCTS,
      );
      return r && r[0] ? r[0] : null;
    },
    insert: async function (p) {
      productListCache.clear();
      clearSbCache("products?");
      var name =
          p.name && "object" == typeof p.name
            ? p.name
            : { ar: p.name || "", en: p.name || "" },
        desc =
          p.desc && "object" == typeof p.desc
            ? p.desc
            : { ar: p.desc || "", en: p.desc || "" },
        cats = Array.isArray(p.category)
          ? p.category
          : p.category
            ? [p.category]
            : [],
        imgs = Array.isArray(p.img)
          ? p.img.filter(function (s) {
              return s && !s.startsWith("data:");
            })
          : [];
      return sbFetch("products", {
        method: "POST",
        body: JSON.stringify({
          name_ar: name.ar,
          name_en: name.en,
          description_ar: desc.ar,
          description_en: desc.en,
          category_id: p.categoryId || null,
          subcategory_id: p.subcategoryId || null,
          price: parseFloat(p.price) || 0,
          old_price: parseFloat(p.oldPrice) || 0,
          stock: parseInt(p.stock) || 0,
          image:
            imgs.find(function (src) {
              return !(/\.(mp4|webm|ogg|ogv|mov|m4v)(\?|#|$)/i.test(String(src || "")) || /\/video\/upload\//i.test(String(src || "")));
            }) || "",
          gallery: imgs,
          categories: cats,
          rating: parseFloat(p.rating) || 5,
          rating_count: parseInt(p.ratingCount) || 0,
          featured: p.featured || !1,
          active: !0,
          sort_order: p.sort || 0,
          timer_end: p.timerEnd || null,
        }),
      });
    },
    update: async function (id, d) {
      productListCache.clear();
      clearSbCache("products?");
      return sbFetch("products?id=eq." + id, {
        method: "PATCH",
        body: JSON.stringify(d),
      });
    },
    remove: async function (id) {
      productListCache.clear();
      clearSbCache("products?");
      return sbFetch("products?id=eq." + id, {
        method: "PATCH",
        body: JSON.stringify({ active: !1 }),
      });
    },
  },
  SupaSync = {
    pushLocalOrders: async function () {
      if (!getStoredAuthToken() && !hasAdminSession()) return;
      try {
        for (
          var local = JSON.parse(localStorage.getItem("x2_orders") || "[]"),
            profile = JSON.parse(localStorage.getItem("x2_profile") || "{}"),
            pushedIds = JSON.parse(
              localStorage.getItem("x2_orders_synced") || "[]",
            ),
            changed = !1,
            i = 0;
          i < local.length;
          i++
        )
          if (!local[i]._synced && -1 === pushedIds.indexOf(local[i].id))
            try {
              (await SupaOrders.insert(
                Object.assign({}, local[i], {
                  customerName: local[i].customerName || profile.name || "",
                  customerPhone: local[i].customerPhone || profile.phone || "",
                  customerEmail: local[i].customerEmail || profile.email || "",
                }),
              ),
                (local[i]._synced = !0),
                pushedIds.push(local[i].id),
                (changed = !0));
            } catch (e) {
              e.message &&
                e.message.includes("409") &&
                ((local[i]._synced = !0),
                pushedIds.push(local[i].id),
                (changed = !0));
            }
        changed &&
          (localStorage.setItem("x2_orders", JSON.stringify(local)),
          localStorage.setItem("x2_orders_synced", JSON.stringify(pushedIds)));
      } catch (e) {
        console.warn("[Supabase]", e.message);
      }
    },
    pullOrders: async function () {
      try {
        var profile = {};
        try {
          profile = JSON.parse(localStorage.getItem("x2_profile") || "{}");
        } catch (_) {}
        var phone = profile.phone || profile.customerPhone || "";
        if (!phone) return null;
        var remote = await SupaOrders.getByPhone(phone, 50);
        if (!remote || !remote.length) return null;
        var local = remote.map(function (r) {
          return {
            id: r.order_number || String(r.id),
            date: r.created_at,
            items: r.items || [],
            total: r.total,
            status: r.status,
            cashback: r.cashback || 5,
            cashbackStatus: r.cashback_status || "pending",
          };
        });
        return (
          localStorage.setItem("x2_orders", JSON.stringify(local)),
          local
        );
      } catch (e) {
        return (console.warn("[Supabase]", e.message), null);
      }
    },
    loadSettings: async function () {
      try {
        var s = await SupaSettings.get();
        return (
          s.whatsapp && localStorage.setItem("x2_wa_phone", s.whatsapp),
          s.currency && localStorage.setItem("currency", s.currency),
          applyGoogleAnalyticsSetting(s.google_analytics),
          s
        );
      } catch (e) {
        return {};
      }
    },
  },
  SupaAuth = {
    signIn: async function (email, password) {
      const res = await fetch(
          SUPABASE_URL + "/auth/v1/token?grant_type=password",
          {
            method: "POST",
            headers: {
              apikey: SUPABASE_ANON,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ email: email, password: password }),
          },
        ),
        data = await res.json();
      if (!res.ok)
        throw new Error(data.error_description || data.msg || "Login failed");
      rememberUserSession(data);
      return data;
    },
    signUp: async function (email, password, metadata) {
      const res = await fetch(SUPABASE_URL + "/auth/v1/signup", {
          method: "POST",
          headers: {
            apikey: SUPABASE_ANON,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email,
            password: password,
            data: metadata || {},
          }),
        }),
        data = await res.json();
      if (!res.ok)
        throw new Error(data.error_description || data.msg || "Signup failed");
      rememberUserSession(data);
      return data;
    },
    resetPassword: async function (email) {
      const redirectTo = location.origin + "/admin.html?reset=1",
        res = await fetch(
          SUPABASE_URL +
            "/auth/v1/recover?redirect_to=" +
            encodeURIComponent(redirectTo),
          {
            method: "POST",
            headers: {
              apikey: SUPABASE_ANON,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ email: email }),
          },
        ),
        data = await res.json().catch(function () {
          return {};
        });
      if (!res.ok)
        throw new Error(
          data.error_description || data.msg || "Password reset failed",
        );
      return data;
    },
    updatePassword: async function (accessToken, password) {
      const res = await fetch(SUPABASE_URL + "/auth/v1/user", {
          method: "PUT",
          headers: {
            apikey: SUPABASE_ANON,
            Authorization: "Bearer " + accessToken,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ password: password }),
        }),
        data = await res.json().catch(function () {
          return {};
        });
      if (!res.ok)
        throw new Error(
          data.error_description || data.msg || "Password update failed",
        );
      return data;
    },
    signOut: async function (token) {
      await fetch(SUPABASE_URL + "/auth/v1/logout", {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON,
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
      }).catch(function () {});
    },
    getAdmin: async function (userId, token) {
      const res = await fetch(
          SUPABASE_URL +
            "/rest/v1/admins?user_id=eq." +
            userId +
            "&active=eq.true&limit=1",
          {
            headers: {
              apikey: SUPABASE_ANON,
              ...(token ? { Authorization: "Bearer " + token } : {}),
            },
          },
        ),
        rows = await res.json();
      return rows && rows[0] ? rows[0] : null;
    },
  },
  SupaCoupons = {
    getAll: async function () {
      return sbFetch("coupons?order=created_at.desc");
    },
    getActive: async function () {
      return sbFetch("coupons?active=eq.true&order=created_at.desc");
    },
    getByCode: async function (code) {
      const r = await sbFetch(
        "coupons?code=eq." +
          encodeURIComponent(code.toUpperCase()) +
          "&limit=1",
      );
      return r && r[0] ? r[0] : null;
    },
    insert: async function (c) {
      return sbFetch("coupons", {
        method: "POST",
        body: JSON.stringify({
          code: (c.code || "").toUpperCase(),
          type: c.type || "percent",
          value: parseFloat(c.value) || 0,
          min_order: parseFloat(c.minOrder) || 0,
          expiry: c.expiry || null,
          max_use: parseInt(c.maxUse) || 0,
          used_count: 0,
          active: !1 !== c.active,
        }),
      });
    },
    update: async function (id, d) {
      return sbFetch("coupons?id=eq." + id, {
        method: "PATCH",
        body: JSON.stringify(d),
      });
    },
    updateByCode: async function (code, d) {
      return sbFetch(
        "coupons?code=eq." + encodeURIComponent(code.toUpperCase()),
        { method: "PATCH", body: JSON.stringify(d) },
      );
    },
    remove: async function (id) {
      return sbFetch("coupons?id=eq." + id, { method: "DELETE" });
    },
    incrementUsage: async function (code) {
      const c = await this.getByCode(code);
      if (c)
        return sbFetch("coupons?id=eq." + c.id, {
          method: "PATCH",
          body: JSON.stringify({ used_count: (c.used_count || 0) + 1 }),
        });
    },
  },
  SupaCampaigns = {
    getAll: async function () {
      return sbFetch("campaigns?order=created_at.desc");
    },
    getActive: async function () {
      const now = new Date().toISOString();
      return sbFetch(
        "campaigns?active=eq.true&or=(start_date.is.null,start_date.lte." +
          now +
          ")&or=(end_date.is.null,end_date.gte." +
          now +
          ")&order=created_at.desc",
      );
    },
    insert: async function (c) {
      return sbFetch("campaigns", {
        method: "POST",
        body: JSON.stringify({
          name: c.name || "",
          description: c.desc || c.description || "",
          banner: c.banner || "",
          start_date: c.start || c.start_date || null,
          end_date: c.end || c.end_date || null,
          discount: parseFloat(c.discount) || 0,
          active: !1 !== c.active,
        }),
      });
    },
    update: async function (id, d) {
      return sbFetch("campaigns?id=eq." + id, {
        method: "PATCH",
        body: JSON.stringify(d),
      });
    },
    remove: async function (id) {
      return sbFetch("campaigns?id=eq." + id, { method: "DELETE" });
    },
  },
  SupaVisitors = {
    getAll: async function (limit) {
      const max = Math.min(Math.max(parseInt(limit || 20, 10) || 20, 1), 20);
      return sbFetch("visitors?order=visited_at.desc&limit=" + max);
    },
    getToday: async function () {
      return sbFetch(
        "visitors?visited_at=gte." +
          new Date().toISOString().slice(0, 10) +
          "T00:00:00&order=visited_at.desc",
      );
    },
    insert: async function (v) {
      return sbFetch("visitors", {
        method: "POST",
        body: JSON.stringify({
          page: v.page || "/",
          ip: v.ip || "",
          country: v.country || "",
          city: v.city || "",
          user_agent: v.userAgent || navigator.userAgent || "",
        }),
      });
    },
    getStats: async function () {
      const all = await this.getAll(1000),
        today = new Date().toDateString(),
        todayCount = (all || []).filter(
          (v) => new Date(v.visited_at).toDateString() === today,
        ).length;
      return { total: (all || []).length, today: todayCount, data: all || [] };
    },
  };
((SupaOrders.update = async function (id, d) {
  return sbFetch("orders?id=eq." + id, {
    method: "PATCH",
    requireAuth: !0,
    body: JSON.stringify(d),
  });
}),
  (SupaOrders.remove = async function (id) {
    return sbFetch("orders?id=eq." + id, { method: "DELETE", requireAuth: !0 });
  }),
  (SupaOrders.getById = async function (id) {
    const r = await sbFetch("orders?id=eq." + id + "&limit=1");
    return r && r[0] ? r[0] : null;
  }),
  (SupaOrders.getByOrderNumber = async function (num) {
    const r = await sbFetch(
      "orders?order_number=eq." + encodeURIComponent(num) + "&limit=1",
    );
    return r && r[0] ? r[0] : null;
  }),
  (SupaCustomers.addBulk = async function (list) {
    const rows = list
      .map((c) => ({
        full_name: c.name || "",
        phone: c.phone || "",
        email: c.email || "",
        city: c.city || "",
      }))
      .filter((r) => r.phone && r.phone.length >= 7);
    if (!rows.length) return [];
    const results = [];
    for (let i = 0; i < rows.length; i += 200) {
      const batch = rows.slice(i, i + 200);
      try {
        const r = await sbFetch("customers", {
          method: "POST",
          prefer: "resolution=merge-duplicates,return=minimal",
          body: JSON.stringify(batch),
        });
        results.push(r);
      } catch (e) {
        throw (console.error("bulk batch failed:", e.message), e);
      }
    }
    return results;
  }),
  (SupaCustomers.update = async function (id, d) {
    return sbFetch("customers?id=eq." + id, {
      method: "PATCH",
      body: JSON.stringify(d),
    });
  }),
  (SupaCustomers.block = async function (id) {
    return sbFetch("customers?id=eq." + id, {
      method: "PATCH",
      body: JSON.stringify({ blocked: !0 }),
    });
  }),
  (SupaCustomers.unblock = async function (id) {
    return sbFetch("customers?id=eq." + id, {
      method: "PATCH",
      body: JSON.stringify({ blocked: !1 }),
    });
  }),
  (SupaCustomers.getBlocked = async function () {
    return sbFetch("customers?blocked=eq.true&order=created_at.desc");
  }));
const BUCKET_NAME = "products";
async function getStorageAuthToken() {
  let token = getStoredAuthToken();
  if (!token && hasAdminSession() && "function" == typeof refreshAdminToken)
    token = (await refreshAdminToken()) || "";
  return token;
}
async function uploadStorageObject(file, path, retried) {
  let authToken = await getStorageAuthToken(),
    res = await fetch(SUPABASE_URL + "/storage/v1/object/" + BUCKET_NAME + "/" + path, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON,
        ...(authToken ? { Authorization: "Bearer " + authToken } : {}),
        "Content-Type": file.type || "application/octet-stream",
      },
      body: file,
    });
  if (!res.ok) {
    const errText = await res.text();
    if (
      !retried &&
      (400 === res.status || 401 === res.status || 403 === res.status) &&
      hasAdminSession() &&
      /exp|jwt|token|unauthorized|claim/i.test(errText) &&
      "function" == typeof refreshAdminToken
    ) {
      try {
        sessionStorage.removeItem("admin_token");
      } catch (_) {}
      if (await refreshAdminToken()) return uploadStorageObject(file, path, !0);
    }
    throw new Error("File upload failed: " + errText);
  }
  return SUPABASE_URL + "/storage/v1/object/public/" + BUCKET_NAME + "/" + path;
}
let SupaStorage = {
    upload: async function (file, folder) {
      const ext =
          file.name && file.name.includes(".")
            ? file.name.split(".").pop()
            : file.type.split("/")[1] || "jpg",
        path =
          (folder ? folder + "/" : "") +
          Date.now() +
          "-" +
          Math.random().toString(36).slice(2, 8) +
          "." +
          ext;
      return uploadStorageObject(file, path, !1);
    },
    uploadDataUrl: async function (dataUrl, folder) {
      const res = await fetch(dataUrl),
        blob = await res.blob(),
        isVideo = dataUrl.startsWith("data:video"),
        mimeExt = blob.type.split("/")[1] || (isVideo ? "mp4" : "jpg"),
        fakeFile = new File(
          [blob],
          (isVideo ? "video" : "image") +
            "." +
            ("jpeg" === mimeExt ? "jpg" : mimeExt),
          { type: blob.type },
        );
      return SupaStorage.upload(fakeFile, folder);
    },
  },
  USER_SYNC_MIN_PULL_GAP = 30 * 1000;
let userSyncLastPullAt = 0,
  userSyncPullPromise = null,
  SupaUserSync = {
    
    _getEmail: function () {
      try {
        return (
          JSON.parse(localStorage.getItem("x2_profile") || "{}").email || ""
        );
      } catch (e) {
        return "";
      }
    },
    push: async function (type) {
      const email = this._getEmail();
      if (email)
        try {
          let data = {};
          ("cart" === type &&
            (data = {
              items: JSON.parse(localStorage.getItem("x2_cart") || "[]"),
            }),
            "wishlist" === type &&
              (data = {
                items: JSON.parse(localStorage.getItem("x2_wishlist") || "[]"),
              }),
            (data.ts = Date.now()),
            await sbFetch("user_sync", {
              method: "POST",
              extraHeaders: {
                Prefer: "resolution=merge-duplicates,return=minimal",
              },
              body: JSON.stringify({
                user_email: email,
                data_type: type,
                data: data,
                updated_at: new Date().toISOString(),
              }),
            }));
        } catch (e) {}
    },
    pull: async function () {
      if ("hidden" === document.visibilityState) return null;
      if (userSyncPullPromise) return userSyncPullPromise;
      if (Date.now() - userSyncLastPullAt < USER_SYNC_MIN_PULL_GAP) return null;
      const email = this._getEmail();
      if (email) {
        try {
          userSyncLastPullAt = Date.now();
        } catch (_) {
          return null;
        }
        userSyncPullPromise = (async function () {
        try {
          const rows = await sbFetch(
            "user_sync?user_email=eq." + encodeURIComponent(email),
          );
          if (!rows || !rows.length) return;
          rows.forEach((row) => {
            const remoteTs = row.data && row.data.ts ? Number(row.data.ts) : 0,
              items = row.data && row.data.items ? row.data.items : [];
            if (
              "cart" === row.data_type &&
              remoteTs > parseInt(localStorage.getItem("x2_cart_ts") || "0") &&
              items.length >= 0
            ) {
              (localStorage.setItem("x2_cart", JSON.stringify(items)),
                localStorage.setItem("x2_cart_ts", String(remoteTs)));
              const count = items.reduce(
                (s, it) => s + (Number(it.qty) || 1),
                0,
              );
              document
                .querySelectorAll(".cart-count, .cart-badge, #checkout-count")
                .forEach((el) => {
                  ((el.textContent = count || ""),
                    el.setAttribute &&
                      el.setAttribute(
                        "data-count",
                        count > 0 ? String(count) : "",
                      ),
                    el.style &&
                      (el.style.display = count > 0 ? "flex" : "none"));
                });
              try {
                window.dispatchEvent(
                  new CustomEvent("cart:updated", { detail: { items: items } }),
                );
              } catch (e) {}
            }
            if (
              "wishlist" === row.data_type &&
              (JSON.parse(localStorage.getItem("x2_wishlist") || "[]"),
              remoteTs >
                parseInt(localStorage.getItem("x2_wishlist_ts") || "0"))
            ) {
              (localStorage.setItem("x2_wishlist", JSON.stringify(items)),
                localStorage.setItem("x2_wishlist_ts", String(remoteTs)));
              try {
                window.dispatchEvent(
                  new CustomEvent("wishlist:updated", {
                    detail: { items: items },
                  }),
                );
              } catch (e) {}
            }
          });
        } catch (e) {}
        finally {
          userSyncPullPromise = null;
        }
        })();
        return userSyncPullPromise;
      }
      return null;
    },
    startPolling: function () {
      this._pollTimer ||
        (this._pollTimer = setInterval(() => {
          "visible" === document.visibilityState &&
            "1" === localStorage.getItem("x2_logged") &&
            this.pull();
        }, 3e4));
    },
  },
  SupaCounter = {
    nextOrderNumber: async function () {
      try {
        const res = await sbFetch("rpc/increment_order_counter", {
          method: "POST",
          body: JSON.stringify({}),
        });
        if (res && res.value) return "#" + res.value;
      } catch (e) {}
      try {
        const current = await sbFetch(
          "counters?name=eq.order_number&select=value",
        );
        if (current && current[0]) {
          const next = (parseInt(current[0].value) || 999) + 1;
          return (
            await sbFetch("counters?name=eq.order_number", {
              method: "PATCH",
              body: JSON.stringify({ value: next }),
            }),
            "#" + next
          );
        }
      } catch (e) {}
      const local =
        parseInt(localStorage.getItem("x2_order_counter") || "999") + 1;
      return (
        localStorage.setItem("x2_order_counter", String(local)),
        "#" + local
      );
    },
  };
window.Supabase = {
  Orders: SupaOrders,
  Customers: SupaCustomers,
  Categories: SupaCategories,
  Subcategories: SupaSubcategories,
  Products: SupaProducts,
  Settings: SupaSettings,
  Sync: SupaSync,
  Auth: SupaAuth,
  Storage: SupaStorage,
  Coupons: SupaCoupons,
  Campaigns: SupaCampaigns,
  Visitors: SupaVisitors,
  UserSync: SupaUserSync,
  Counter: SupaCounter,
};
function loadTrackingBridge() {
  try {
    if (document.querySelector('script[data-x2-tracking-bridge="1"]')) return;
    var script = document.createElement('script');
    script.src = '/java/google-tag-bridge.js?v=20260806b';
    script.defer = true;
    script.setAttribute('data-x2-tracking-bridge', '1');
    (document.head || document.documentElement).appendChild(script);
  } catch (e) {}
}
loadTrackingBridge();
function isAdminPagePath() {
  const path = location.pathname.replace(/\/$/, "");
  return "/admin" === path || "/admin.html" === path;
}
(window.addEventListener("load", function () {
  setTimeout(function () {
    (setTimeout(function () {
      SupaSync.loadSettings();
    }, 3e3),
      isAdminPagePath() ||
        (SupaSync.pushLocalOrders(),
        "1" === localStorage.getItem("x2_logged") &&
          (SupaUserSync.pull(), SupaUserSync.startPolling())));
  }, 2e3);
}),
  document.addEventListener("visibilitychange", function () {
    "visible" === document.visibilityState &&
      !isAdminPagePath() &&
      "1" === localStorage.getItem("x2_logged") &&
      SupaUserSync.pull();
  }));

// First-party affiliate attribution. It records only when a shared link has
// a ref code and stores the opaque referral id for the later order insert.
(function captureAffiliateReferral() {
  try {
    const params = new URLSearchParams(location.search);
    const code = (params.get("ref") || "").trim().toUpperCase();
    if (!code || !window.sbFetch) return;
    const sessionKey = "bariq_affiliate_session_v1";
    let sessionId = sessionStorage.getItem(sessionKey);
    if (!sessionId) {
      sessionId = (crypto.randomUUID ? crypto.randomUUID() :
        Date.now().toString(36) + Math.random().toString(36).slice(2));
      sessionStorage.setItem(sessionKey, sessionId);
    }
    const pathMatch = location.pathname.match(/\/product\/(\d+)/);
    const productId = params.get("id") || (pathMatch && pathMatch[1]) || null;
    window.sbFetch("rpc/affiliate_record_click", {
      method: "POST",
      body: JSON.stringify({
        p_code: code,
        p_session_key: sessionId,
        p_product_id: productId,
        p_source: params.get("utm_source") || "shared_link",
        p_landing_path: location.pathname + location.search,
      }),
    }).then(function (rows) {
      const row = Array.isArray(rows) ? rows[0] : rows;
      const referralId = row && typeof row === "object" ? row.referral_id : row;
      if (!referralId) return;
      localStorage.setItem("bariq_affiliate_referral_v1", JSON.stringify({
        id: referralId,
        expiresAt: null,
        code: code,
      }));
    }).catch(function () {});
  } catch (e) {}
})();
