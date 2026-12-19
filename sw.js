/* Service Worker - Bariq PWA */
const CACHE = 'bariq-v415-product-cache-reset';
let _badgeCount = 0;
const STATIC_URLS = [
  '/',
  '/categories',
  '/categories.html',
  '/product',
  '/product.html',
  '/Cart',
  '/Cart.html',
  '/bot-admin',
  '/bot-admin.html',
  '/bot-manifest.json',
  '/erp',
  '/erp.html',
  '/erp-manifest.json',
  '/java/erp.js',
  '/java/erp-pwa.js',
  '/style/erp.css',
  '/account',
  '/account.html',
  '/sales-invoices',
  '/sales-invoices.html',
  '/sales-invoices-manifest.json',
  '/login',
  '/login.html',
  '/offers',
  '/offers.html',
  '/checkout',
  '/checkout.html',
  '/affiliate',
  '/affiliate.html',
  '/policy',
  '/policy.html',
  '/assets/logo.png',
  '/assets/icon.png',
  '/assets/icon-96.png',
  '/assets/cairo-arabic.woff2',
  '/assets/cairo-latin.woff2',
  '/style/style.css',
  '/java/auth-reset.js',
  '/java/main.min.js',
  '/java/sw-refresh.js',
  '/java/instant-nav.js',
  '/java/visitor-location-sync.js',
  '/java/Products.js',
  '/java/Products.min.js',
  '/java/Cart.min.js',
  '/java/supabase.min.js',
  '/java/footer-pages.min.js',
  '/java/notifications.min.js',
  '/java/push-welcome.js',
  '/translations/translation.min.js',
  '/translations/ar.json',
  '/translations/en.json',
  '/mobile-nav-bar/main-navbar.min.js',
  '/mobile-nav-bar/navbar.html',
  '/mobile-nav-bar/styles.css',
  '/assets/home/1.webp',
  '/assets/home/2.webp',
  '/assets/home/صور الغلاف/1-412.webp',
  '/assets/home/صور الغلاف/1-618.webp',
  '/assets/home/صور الغلاف/1-420.webp',
  '/assets/home/صور الغلاف/1-480.webp',
  '/assets/categories/Acrylic/Born in.webp',
  '/assets/categories/Acrylic/Box.webp',
  '/assets/categories/Acrylic/censer.webp',
  '/assets/categories/Acrylic/Stand.webp',
  '/assets/categories/Acrylic/Tables.webp',
  '/assets/categories/Acrylic/Trays.webp',
  '/assets/categories/Forex/models.webp',
  '/assets/categories/Forex/rotations.webp',
  '/assets/categories/Forex/stands.webp',
  '/assets/categories/Forex/tables.webp',
  '/assets/categories/leather/born-in.webp',
  '/assets/categories/leather/boxes.webp',
  '/assets/categories/leather/tables.webp',
  '/assets/categories/leather/trays.webp',
  '/assets/categories/Occasions/Eid.webp',
  '/assets/categories/Occasions/Graduation.webp',
  '/assets/categories/Occasions/Hajj.webp',
  "/assets/categories/Occasions/Haq Al-Laila.webp",
  "/assets/categories/Occasions/Mother's Day.webp",
  '/assets/categories/Occasions/National Day.webp',
  '/assets/categories/paper/Bags.webp',
  '/assets/categories/paper/Cups.webp',
  '/assets/categories/paper/Stickers.webp',
  '/assets/categories/paper/Tissues.webp',
  '/assets/categories/Ramadan/acrylic.webp',
  '/assets/categories/Ramadan/forex.webp',
  '/assets/categories/Ramadan/leather.webp',
  '/assets/categories/Ramadan/wood.webp',
  '/assets/categories/Sticker/born-in.webp',
  '/assets/categories/Sticker/empty.webp',
  '/assets/categories/Sticker/full.webp',
  '/assets/categories/Sticker/occasions.webp',
  '/assets/categories/wood/benches.webp',
  '/assets/categories/wood/cabinets.webp',
  '/assets/categories/wood/chairs.webp',
  '/assets/categories/wood/tables.webp'
];

const PUSH_DB = 'bariq-push-inbox';
const PUSH_STORE = 'notifications';

function openPushDb() {
  return new Promise(function(resolve, reject) {
    const req = indexedDB.open(PUSH_DB, 2);
    req.onupgradeneeded = function() {
      const db = req.result;
      if (!db.objectStoreNames.contains(PUSH_STORE)) db.createObjectStore(PUSH_STORE, { keyPath: 'id' });
    };
    req.onsuccess = function() {
      const db = req.result;
      if (db.objectStoreNames.contains(PUSH_STORE)) {
        resolve(db);
        return;
      }
      const nextVersion = db.version + 1;
      db.close();
      const retry = indexedDB.open(PUSH_DB, nextVersion);
      retry.onupgradeneeded = function() {
        const retryDb = retry.result;
        if (!retryDb.objectStoreNames.contains(PUSH_STORE)) retryDb.createObjectStore(PUSH_STORE, { keyPath: 'id' });
      };
      retry.onsuccess = function() { resolve(retry.result); };
      retry.onerror = function() { reject(retry.error); };
    };
    req.onerror = function() { reject(req.error); };
  });
}

async function savePushInboxItem(item) {
  try {
    const db = await openPushDb();
    await new Promise(function(resolve, reject) {
      const tx = db.transaction(PUSH_STORE, 'readwrite');
      tx.objectStore(PUSH_STORE).put(item);
      tx.oncomplete = resolve;
      tx.onerror = function() { reject(tx.error); };
    });
    db.close();
  } catch(e) {}
}

async function clearPushInbox() {
  try {
    const db = await openPushDb();
    await new Promise(function(resolve, reject) {
      const tx = db.transaction(PUSH_STORE, 'readwrite');
      tx.objectStore(PUSH_STORE).clear();
      tx.oncomplete = resolve;
      tx.onerror = function() { reject(tx.error); };
    });
    db.close();
  } catch(e) {}
}

async function setStoredPushLanguage(lang) {
  try {
    const cleanLang = String(lang || '').toLowerCase().startsWith('en') ? 'en' : 'ar';
    const db = await openPushDb();
    await new Promise(function(resolve, reject) {
      const tx = db.transaction(PUSH_STORE, 'readwrite');
      tx.objectStore(PUSH_STORE).put({ id: '__push_lang__', lang: cleanLang, date: new Date().toISOString() });
      tx.oncomplete = resolve;
      tx.onerror = function() { reject(tx.error); };
    });
    db.close();
  } catch(e) {}
}

async function getStoredPushLanguage() {
  try {
    const db = await openPushDb();
    const item = await new Promise(function(resolve, reject) {
      const tx = db.transaction(PUSH_STORE, 'readonly');
      const req = tx.objectStore(PUSH_STORE).get('__push_lang__');
      req.onsuccess = function() { resolve(req.result || null); };
      req.onerror = function() { reject(req.error); };
    });
    db.close();
    return item && item.lang === 'en' ? 'en' : 'ar';
  } catch(e) {
    return 'ar';
  }
}

async function closeVisibleNotifications() {
  try {
    const notifications = await self.registration.getNotifications();
    notifications.forEach(notification => notification.close());
  } catch(e) {}
}

function appHtmlCachePath(path) {
  if (path === '/' || path === '' || path === '/index.html') return '/';
  if (path === '/categories' || path === '/categories.html' || /^\/categories\//.test(path)) return '/categories';
  if (path === '/Cart' || path === '/Cart.html') return '/Cart';
  if (path === '/bot-admin' || path === '/bot-admin.html') return '/bot-admin';
  if (path === '/erp' || path === '/erp.html') return '/erp';
  if (path === '/product' || path === '/product.html' || /^\/product\//.test(path)) return '/product';
  if (/\.html$/.test(path)) return path.replace(/\.html$/, '');
  return path;
}

function warmHtmlRoute(path) {
  try {
    const url = new URL(path, self.location.origin);
    if (url.origin !== self.location.origin) return Promise.resolve();
    const cacheKey = appHtmlCachePath(url.pathname || '/');
    const request = new Request(cacheKey, { cache: 'reload', credentials: 'same-origin' });
    return caches.open(CACHE).then(function(cache) {
      return fetch(request).then(function(res) {
        if (res.ok && !res.redirected && res.type !== 'opaqueredirect') {
          return cache.put(cacheKey, res.clone());
        }
      }).catch(function() {});
    });
  } catch(e) {
    return Promise.resolve();
  }
}

function warmHtmlRoutes(paths) {
  if (!Array.isArray(paths) || !paths.length) return Promise.resolve();
  return Promise.all(paths.slice(0, 12).map(warmHtmlRoute));
}

self.addEventListener('install', function(e) {
  self.skipWaiting();
});

self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    }).then(function() {
      if (self.registration.navigationPreload) return self.registration.navigationPreload.disable().catch(function(){});
    }).then(function() {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function(e) {
  const url = e.request.url;
  const requestUrl = new URL(url);
  // API routes must be handled by the server directly. Intercepting OAuth
  // navigations here hides redirects (and previously replaced them with the
  // generic offline page), which prevents Meta login from opening.
  if (requestUrl.origin === self.location.origin && requestUrl.pathname.startsWith('/api/')) {
    return;
  }
  if (requestUrl.searchParams.has('gtm_debug') || requestUrl.searchParams.has('gtm_preview') || requestUrl.searchParams.has('gtm_auth') || requestUrl.searchParams.has('gtm_cookies_win')) {
    return;
  }
  if (url.includes('ipapi.co/json')) {
    e.respondWith(new Response(JSON.stringify({}), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    }));
    return;
  }
  if (url.includes('supabase.co') || url.includes('/rest/') || url.includes('/auth/') || url.includes('/storage/')) return;
  if (e.request.method !== 'GET') return;

  function refreshCache(cache, request, cacheKey) {
    const fetchRequest = cacheKey ? new Request(cacheKey, { cache: 'reload' }) : new Request(request, { cache: 'reload' });
    return fetch(fetchRequest).then(function(res) {
      if (res.ok && !res.redirected && res.type !== 'opaqueredirect') {
        cache.put(cacheKey || request, res.clone()).catch(() => {});
        return res;
      }
      if (cacheKey && !/\.html$/.test(cacheKey)) {
        const htmlKey = cacheKey === '/' ? '/index.html' : (cacheKey === '/Cart' ? '/Cart.html' : cacheKey + '.html');
        return fetch(new Request(htmlKey, { cache: 'reload' })).then(function(htmlRes) {
          if (htmlRes.ok && !htmlRes.redirected && htmlRes.type !== 'opaqueredirect') {
            cache.put(cacheKey, htmlRes.clone()).catch(() => {});
            return htmlRes;
          }
          throw new Error('redirected or missing response skipped');
        });
      }
      throw new Error('redirected or missing response skipped');
    });
  }

  const isHtml = e.request.destination === 'document'
    || url.endsWith('.html')
    || /^\/categories(?:\/|$)/.test(new URL(url).pathname)
    || /\/(product|Cart|account|login|offers|checkout|affiliate|policy|admin)$/.test(new URL(url).pathname)
    || new URL(url).pathname === '/';
  const isAsset = url.includes('/style/') || url.includes('/java/') || url.includes('/translations/') || url.includes('/mobile-nav-bar/');
  const isMutableRuntime = /\/java\/(instant-nav\.js|sw-refresh\.js|main\.min\.js|visitor-location-sync\.js|push-welcome\.js|notifications\.js|notifications\.min\.js|supabase\.js|supabase\.min\.js|Products\.js|Products\.min\.js|Products\.json|Cart\.js|Cart\.min\.js)(\?|$)/.test(url)
    || /\/mobile-nav-bar\/main-navbar\.min\.js(\?|$)/.test(url);
  const path = new URL(url).pathname.replace(/\/index\.html$/, '/') || '/';
  const htmlCacheKey = appHtmlCachePath(path);
  const offlineFallback = function() {
    return caches.match('/index.html').then(function(indexCached) {
      return indexCached || new Response('Offline', {status: 503});
    });
  };

  const isAuthPage = path === '/login' || path === '/login.html';
  const isFreshHtmlPage = path === '/' || path === '/index.html' || path === '/categories' || path === '/categories.html' || isAuthPage || path === '/account' || path === '/account.html' || path === '/Cart' || path === '/Cart.html' || path === '/product' || path === '/product.html' || path === '/admin' || path === '/admin.html' || path === '/bot-admin' || path === '/bot-admin.html' || path === '/erp' || path === '/erp.html';

  // Key order/account/cart/admin pages must be fresh so checkout and status fixes cannot be stuck behind old HTML.
  if (isHtml && isFreshHtmlPage) {
    e.respondWith(
      caches.open(CACHE).then(function(cache) {
        return refreshCache(cache, e.request, htmlCacheKey).catch(function() {
          return cache.match(htmlCacheKey).then(function(cached) {
            if (cached) return cached;
            return offlineFallback();
          });
        });
      })
    );
    return;
  }

  // Static HTML routes: cache-first for app-like mobile navigation, refresh in background.
  if (isHtml) {
    e.respondWith(
      caches.open(CACHE).then(function(cache) {
        return cache.match(htmlCacheKey).then(function(cached) {
          const fresh = refreshCache(cache, e.request, htmlCacheKey).catch(function() {
            return cached || offlineFallback();
          });
          return cached || fresh;
        });
      })
    );
    return;
  }

  // CSS/JS/translations: cache-first for fast mobile rendering, refresh in background.
  if (isAsset) {
    if (isMutableRuntime) {
      e.respondWith(
        caches.open(CACHE).then(function(cache) {
          return refreshCache(cache, e.request).catch(function() {
            return cache.match(e.request).then(function(cached) {
              return cached || new Response('', {status: 503});
            });
          });
        })
      );
      return;
    }
    e.respondWith(
      caches.open(CACHE).then(function(cache) {
        return cache.match(e.request).then(function(cached) {
          const fresh = refreshCache(cache, e.request).catch(function() {
            return cached || new Response('', {status: 503});
          });
          return cached || fresh;
        });
      })
    );
    return;
  }

  // Images/fonts: cache-first (immutable)
  e.respondWith(
    caches.match(e.request).then(function(cached) {
      if (cached) return cached;
      return fetch(e.request).then(function(res) {
        const clone = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone).catch(() => {})).catch(() => {});
        return res;
      }).catch(function() {
        return offlineFallback();
      });
    }).catch(function() {
      return offlineFallback();
    })
  );
});

/* ===================== Push Notifications ===================== */
function hasBrokenNotificationText(value) {
  return /^\s*[\?\s\uFFFD\.]+\s*$/.test(String(value || ''));
}

function isMostlyBrokenNotificationText(value) {
  const text = String(value || '');
  if (!text) return false;
  const brokenCount = (text.match(/[\?\uFFFD]/g) || []).length;
  const letterCount = (text.match(/[A-Za-z\u0600-\u06FF]/g) || []).length;
  return brokenCount >= 3 && brokenCount > letterCount;
}

function extractOrderIdFromNotification(text, tag) {
  const match = String(text || '').match(/#?\s*([A-Z]*-?\d{3,})/i) || String(tag || '').match(/(?:cb|ord)-([A-Z]*-?\d{3,})/i);
  return match ? match[1] : '';
}

function hasMojibakeText(value) {
  const s = String(value || '');
  return /(?:\u00d8|\u00d9|\u00d0|\u00d1|\u00c3|\u00c2|\u00ca|\u00cb|\u0192|\u00f0\u0178|\u00e2|\u0153|\u2122|\u20ac|\u00a2|\u00a3|\u00a4|\u00a5|\u00a6|\u00a7|\u00a8|\u00a9|\u00aa|\u00ab|\u00ac|\u00ae|\u00af|\u00b3|\u00b5|\u00bc|\u00bd|\u00be)/.test(s);
}

const WINDOWS_1252_BYTES = {};
[
  [0x20AC, 0x80], [0x201A, 0x82], [0x0192, 0x83], [0x201E, 0x84], [0x2026, 0x85], [0x2020, 0x86], [0x2021, 0x87],
  [0x02C6, 0x88], [0x2030, 0x89], [0x0160, 0x8A], [0x2039, 0x8B], [0x0152, 0x8C], [0x017D, 0x8E],
  [0x2018, 0x91], [0x2019, 0x92], [0x201C, 0x93], [0x201D, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
  [0x02DC, 0x98], [0x2122, 0x99], [0x0161, 0x9A], [0x203A, 0x9B], [0x0153, 0x9C], [0x017E, 0x9E], [0x0178, 0x9F]
].forEach(pair => { WINDOWS_1252_BYTES[String.fromCharCode(pair[0])] = pair[1]; });

function mojibakeBytes(text) {
  const bytes = new Uint8Array(text.length);
  for (let j = 0; j < text.length; j++) {
    const ch = text[j];
    bytes[j] = Object.prototype.hasOwnProperty.call(WINDOWS_1252_BYTES, ch) ? WINDOWS_1252_BYTES[ch] : (text.charCodeAt(j) & 255);
  }
  return bytes;
}

function repairMojibakeText(value) {
  let s = String(value || '');
  if (!s) return s;
  for (let i = 0; i < 4; i++) {
    if (!hasMojibakeText(s)) break;
    try {
      const bytes = mojibakeBytes(s);
      let fixed = '';
      if (typeof TextDecoder !== 'undefined') {
        fixed = new TextDecoder('utf-8').decode(bytes);
      } else {
        fixed = decodeURIComponent(escape(s));
      }
      if (!fixed || fixed === s) break;
      s = fixed;
    } catch(e) {
      try {
        const fixed2 = decodeURIComponent(escape(s));
        if (!fixed2 || fixed2 === s) break;
        s = fixed2;
      } catch(e2) {
        break;
      }
      break;
    }
  }
  return s;
}

function normalizePushNotificationData(data) {
  data = data || {};
  if (data.notification && typeof data.notification === 'object') {
    data = Object.assign({}, data.notification, data);
  }
  if (data.payload && typeof data.payload === 'object') {
    data = Object.assign({}, data.payload, data);
  }
  if (data.data && typeof data.data === 'object') {
    data = Object.assign({}, data.data, data);
  }
  data.title = repairMojibakeText(data.title || data.notification_title || '');
  data.body = repairMojibakeText(data.body || data.msg || data.message || '');
  data.iconText = repairMojibakeText(data.iconText || '');
  data.emoji = repairMojibakeText(data.emoji || '');
  const notifLang = String(data.lang || data.user_lang || '').toLowerCase().startsWith('en') ? 'en' : 'ar';
  const raw = `${data.title || ''} ${data.body || ''}`;
  const rawLower = raw.toLowerCase();
  const tag = data.tag || data.id || '';
  const orderId = data.orderId || data.order_id || extractOrderIdFromNotification(raw, tag);
  if (data.type === 'admin_new_order' || /admin_new_order|new order|طلب جديد/i.test(String(data.type || '') + ' ' + raw)) {
    const cleanOrderId = String(orderId || '').replace(/^#/, '').trim();
    const customer = repairMojibakeText(data.customerName || data.customer_name || data.customer || '').trim();
    const product = repairMojibakeText(data.productName || data.product_name || data.product || '').trim();
    const total = repairMojibakeText(data.totalText || data.total_text || data.orderTotal || data.total || '').trim();
    const phone = repairMojibakeText(data.customerPhone || data.customer_phone || data.phone || '').trim();
    const city = repairMojibakeText(data.city || data.customerCity || data.customer_city || '').trim();
    const detailedFallbackBody = data.lang === 'en'
      ? [
          cleanOrderId ? `New order #${cleanOrderId}` : 'New order received',
          `Customer: ${customer || 'Not provided'} | Product: ${product || 'Product'} | Price: ${total || 'Not provided'}`,
          phone || city ? `Phone: ${phone || 'Not provided'}${city ? ` | City: ${city}` : ''}` : '',
          'Tap to open the order'
        ].filter(Boolean).join('\n')
      : [
          cleanOrderId ? `طلب جديد #${cleanOrderId}` : 'وصل طلب جديد',
          `العميل: ${customer || 'غير متوفر'} | المنتج: ${product || 'منتج'} | السعر: ${total || 'غير متوفر'}`,
          phone || city ? `الهاتف: ${phone || 'غير متوفر'}${city ? ` | المدينة: ${city}` : ''}` : '',
          'اضغط لفتح الطلب'
        ].filter(Boolean).join('\n');
    const fallbackBody = data.lang === 'en'
      ? (cleanOrderId ? `New order #${cleanOrderId}\nTap to open the order` : 'New order received\nTap to open the order')
      : (cleanOrderId ? `طلب جديد #${cleanOrderId}\nاضغط لفتح الطلب` : 'وصل طلب جديد\nاضغط لفتح الطلب');
    const hasUsefulBody = data.body && !hasBrokenNotificationText(data.body) && !hasMojibakeText(data.body) && !/^\s*(?:order\s*#?\S+\s*-\s*[^\n]+|admin_new_order)\s*$/i.test(String(data.body));
    const bodyWithDetails = customer || product || total ? detailedFallbackBody : fallbackBody;
    return Object.assign({}, data, {
      title: data.lang === 'en' ? '📦 New order from Bariq' : '📦 طلب جديد من بريق',
      body: hasUsefulBody ? data.body : bodyWithDetails,
      iconText: '📦',
      emoji: '📦'
    });
  }
  const statusFromType = String(data.type || '').match(/^order_status_([a-z_]+)$/i)?.[1] || '';
  const inferredStatus = data.status || data.orderStatus || data.order_status || statusFromType ||
    (/delivered|تم التوصيل|وصل بنجاح/.test(rawLower) ? 'delivered' :
    /shipped|تم شحن|في الطريق/.test(rawLower) ? 'shipped' :
    /ready|جاهز/.test(rawLower) ? 'ready' :
    /manufactur|تصنيع|يصن/.test(rawLower) ? 'manufacturing' :
    /confirm|تأكيد|مؤكد/.test(rawLower) ? 'confirmed' :
    /cancel|إلغاء|الغاء|ملغ/.test(rawLower) ? 'cancelled' :
    /return|إرجاع|ارجاع|مرتجع/.test(rawLower) ? 'returned' :
    /pending|مراجعة|انتظار/.test(rawLower) ? 'pending' :
    /processing|معالجة|تجهيز/.test(rawLower) ? 'processing' : '');
  const isCashback = data.type === 'cashback' || /cashback|cash\s*back|كاش|cb-|n-cb/i.test(raw + ' ' + tag) || /\?\.\?/.test(raw);
  const isBroken = isMostlyBrokenNotificationText(raw) || hasBrokenNotificationText(data.title) || hasBrokenNotificationText(data.body) || hasMojibakeText(raw) || /\b(?:pending|processing|confirmed|manufacturing|ready|shipped|delivered|cancelled|returned)\b\s*-\s*#?\s*\d+/i.test(raw);
  if (!isBroken && !isCashback && !(orderId && (/^order_/i.test(String(data.type || '')) || inferredStatus))) return data;

  if (isBroken && !isCashback && !orderId && !inferredStatus) {
    return Object.assign({}, data, {
      type: 'order_status',
      status: 'processing',
      lang: notifLang,
      iconText: '🔄',
      emoji: '🔄',
      title: notifLang === 'en' ? '🔄 Your order is being processed' : '🔄 طلبك قيد المعالجة',
      body: notifLang === 'en' ? 'We are preparing your order' : 'جارٍ تجهيز طلبك'
    });
  }

  if (isCashback) {
    const amountMatch = raw.match(/(\d+(?:\.\d+)?)/);
    const amount = parseFloat(data.amount || data.cashback || (amountMatch && amountMatch[1]) || 5) || 5;
    return Object.assign({}, data, {
      type: 'cashback',
      iconText: '🤑',
      emoji: '🤑',
      title: '🤑 كاش باك بانتظارك',
      body: `حصلت على ${amount.toFixed(amount % 1 ? 2 : 0)} د.إ كاش باك${orderId ? ` من طلبك رقم ${orderId}` : ''}. سيتم تفعيله بعد اعتماد الطلب.`,
      orderId
    });
  }

  if (orderId) {
    const status = inferredStatus || 'processing';
    const orderAr = ` رقم ${orderId}`;
    const orderEn = ` #${String(orderId).replace(/^#/, '')}`;
    const mapAr = {
      pending:       { icon: '⏳', title: '\u0637\u0644\u0628\u0643 \u0642\u064a\u062f \u0627\u0644\u0645\u0631\u0627\u062c\u0639\u0629',     body: `\u0637\u0644\u0628\u0643 \u0631\u0642\u0645 ${orderId} \u064a\u064f\u0631\u0627\u062c\u064e\u0639 \u0627\u0644\u0622\u0646` },
      processing:    { icon: '🔄', title: '\u0637\u0644\u0628\u0643 \u0642\u064a\u062f \u0627\u0644\u0645\u0639\u0627\u0644\u062c\u0629',     body: `\u062c\u0627\u0631\u064d \u062a\u062c\u0647\u064a\u0632 \u0637\u0644\u0628\u0643 \u0631\u0642\u0645 ${orderId}` },
      confirmed:     { icon: '✅', title: '\u062a\u0645 \u062a\u0623\u0643\u064a\u062f \u0637\u0644\u0628\u0643',          body: `\u0637\u0644\u0628\u0643 \u0631\u0642\u0645 ${orderId} \u062a\u0645 \u062a\u0623\u0643\u064a\u062f\u0647 \u0648\u0633\u064a\u064f\u062c\u0647\u0651\u0632 \u0642\u0631\u064a\u0628\u0627\u064b 🎉` },
      manufacturing: { icon: '🔨', title: '\u0637\u0644\u0628\u0643 \u0641\u064a \u0645\u0631\u062d\u0644\u0629 \u0627\u0644\u062a\u0635\u0646\u064a\u0639', body: `\u0637\u0644\u0628\u0643 \u0631\u0642\u0645 ${orderId} \u064a\u064f\u0635\u0646\u0651\u0639 \u0627\u0644\u0622\u0646 \u0628\u0639\u0646\u0627\u064a\u0629 ✨` },
      ready:         { icon: '🎁', title: '\u0637\u0644\u0628\u0643 \u062c\u0627\u0647\u0632 \u0644\u0644\u0627\u0633\u062a\u0644\u0627\u0645',    body: `\u0637\u0644\u0628\u0643 \u0631\u0642\u0645 ${orderId} \u062c\u0627\u0647\u0632 \u0648\u0628\u0627\u0646\u062a\u0638\u0627\u0631\u0643 🎉` },
      shipped:       { icon: '🚚', title: '\u062a\u0645 \u0634\u062d\u0646 \u0637\u0644\u0628\u0643',           body: `\u0637\u0644\u0628\u0643 \u0631\u0642\u0645 ${orderId} \u0641\u064a \u0627\u0644\u0637\u0631\u064a\u0642 \u0625\u0644\u064a\u0643` },
      delivered:     { icon: '✅', title: '\u062a\u0645 \u062a\u0648\u0635\u064a\u0644 \u0637\u0644\u0628\u0643',         body: `\u0637\u0644\u0628\u0643 \u0631\u0642\u0645 ${orderId} \u0648\u0635\u0644 \u0628\u0646\u062c\u0627\u062d 🎉` },
      cancelled:     { icon: '❌', title: '\u062a\u0645 \u0625\u0644\u063a\u0627\u0621 \u0637\u0644\u0628\u0643',         body: `\u0637\u0644\u0628\u0643 \u0631\u0642\u0645 ${orderId} \u062a\u0645 \u0625\u0644\u063a\u0627\u0624\u0647` },
      returned:      { icon: '↩️', title: '\u062a\u0645\u062a \u0639\u0645\u0644\u064a\u0629 \u0627\u0644\u0625\u0631\u062c\u0627\u0639',      body: `\u062a\u0645\u062a \u0645\u0639\u0627\u0644\u062c\u0629 \u0625\u0631\u062c\u0627\u0639 \u0637\u0644\u0628\u0643 \u0631\u0642\u0645 ${orderId}` }
    };
    const mapEn = {
      pending:       { icon: '⏳', title: 'Your order is under review',    body: `Your order${orderEn} is being reviewed` },
      processing:    { icon: '🔄', title: 'Your order is being processed', body: `We are preparing your order${orderEn}` },
      confirmed:     { icon: '✅', title: 'Your order is confirmed',       body: `Your order${orderEn} has been confirmed and will be prepared soon 🎉` },
      manufacturing: { icon: '🔨', title: 'Your order is in production',   body: `Your order${orderEn} is being carefully made ✨` },
      ready:         { icon: '🎁', title: 'Your order is ready',           body: `Your order${orderEn} is ready and waiting for you 🎉` },
      shipped:       { icon: '🚚', title: 'Your order has shipped',        body: `Your order${orderEn} is on its way to you` },
      delivered:     { icon: '✅', title: 'Your order was delivered',      body: `Your order${orderEn} was delivered successfully 🎉` },
      cancelled:     { icon: '❌', title: 'Your order was cancelled',      body: `Your order${orderEn} was cancelled` },
      returned:      { icon: '↩️', title: 'Return processed',              body: `The return for your order${orderEn} has been processed` }
    };
    const map = notifLang === 'en' ? mapEn : mapAr;
    const item = map[status] || map.processing;
    return Object.assign({}, data, {
      type: 'order_status',
      status,
      lang: notifLang,
      iconText: item.icon,
      emoji: item.icon,
      title: `${item.icon} ${item.title}`,
      body: item.body,
      orderId
    });
  }

  // بعض الأجهزة قد تستلم payload مشوّه بدون رقم طلب واضح.
  // في هذه الحالة نعرض رسالة عربية سليمة حسب الحالة بدل النص المشوّه.
  if (isBroken && (data.type === 'order_status' || inferredStatus)) {
    const status = inferredStatus || 'processing';
    const mapNoIdAr = {
      pending:       { icon: '⏳', title: '\u0637\u0644\u0628\u0643 \u0642\u064a\u062f \u0627\u0644\u0645\u0631\u0627\u062c\u0639\u0629',     body: '\u0637\u0644\u0628\u0643 \u064a\u064f\u0631\u0627\u062c\u064e\u0639 \u0627\u0644\u0622\u0646' },
      processing:    { icon: '🔄', title: '\u0637\u0644\u0628\u0643 \u0642\u064a\u062f \u0627\u0644\u0645\u0639\u0627\u0644\u062c\u0629',     body: '\u062c\u0627\u0631\u064d \u062a\u062c\u0647\u064a\u0632 \u0637\u0644\u0628\u0643' },
      confirmed:     { icon: '✅', title: '\u062a\u0645 \u062a\u0623\u0643\u064a\u062f \u0637\u0644\u0628\u0643',          body: '\u062a\u0645 \u062a\u0623\u0643\u064a\u062f \u0637\u0644\u0628\u0643 \u0648\u0633\u064a\u064f\u062c\u0647\u0651\u0632 \u0642\u0631\u064a\u0628\u0627\u064b 🎉' },
      manufacturing: { icon: '🔨', title: '\u0637\u0644\u0628\u0643 \u0641\u064a \u0645\u0631\u062d\u0644\u0629 \u0627\u0644\u062a\u0635\u0646\u064a\u0639', body: '\u0637\u0644\u0628\u0643 \u064a\u064f\u0635\u0646\u0651\u0639 \u0627\u0644\u0622\u0646 \u0628\u0639\u0646\u0627\u064a\u0629 ✨' },
      ready:         { icon: '🎁', title: '\u0637\u0644\u0628\u0643 \u062c\u0627\u0647\u0632 \u0644\u0644\u0627\u0633\u062a\u0644\u0627\u0645',    body: '\u0637\u0644\u0628\u0643 \u062c\u0627\u0647\u0632 \u0648\u0628\u0627\u0646\u062a\u0638\u0627\u0631\u0643 🎉' },
      shipped:       { icon: '🚚', title: '\u062a\u0645 \u0634\u062d\u0646 \u0637\u0644\u0628\u0643',           body: '\u0637\u0644\u0628\u0643 \u0641\u064a \u0627\u0644\u0637\u0631\u064a\u0642 \u0625\u0644\u064a\u0643' },
      delivered:     { icon: '✅', title: '\u062a\u0645 \u062a\u0648\u0635\u064a\u0644 \u0637\u0644\u0628\u0643',         body: '\u0637\u0644\u0628\u0643 \u0648\u0635\u0644 \u0628\u0646\u062c\u0627\u062d 🎉' },
      cancelled:     { icon: '❌', title: '\u062a\u0645 \u0625\u0644\u063a\u0627\u0621 \u0637\u0644\u0628\u0643',         body: '\u062a\u0645 \u0625\u0644\u063a\u0627\u0621 \u0637\u0644\u0628\u0643' },
      returned:      { icon: '↩️', title: '\u062a\u0645\u062a \u0639\u0645\u0644\u064a\u0629 \u0627\u0644\u0625\u0631\u062c\u0627\u0639',      body: '\u062a\u0645\u062a \u0645\u0639\u0627\u0644\u062c\u0629 \u0625\u0631\u062c\u0627\u0639 \u0637\u0644\u0628\u0643' }
    };
    const mapNoIdEn = {
      pending:       { icon: '⏳', title: 'Your order is under review',    body: 'Your order is being reviewed' },
      processing:    { icon: '🔄', title: 'Your order is being processed', body: 'We are preparing your order' },
      confirmed:     { icon: '✅', title: 'Your order is confirmed',       body: 'Your order has been confirmed and will be prepared soon 🎉' },
      manufacturing: { icon: '🔨', title: 'Your order is in production',   body: 'Your order is being carefully made ✨' },
      ready:         { icon: '🎁', title: 'Your order is ready',           body: 'Your order is ready and waiting for you 🎉' },
      shipped:       { icon: '🚚', title: 'Your order has shipped',        body: 'Your order is on its way to you' },
      delivered:     { icon: '✅', title: 'Your order was delivered',      body: 'Your order was delivered successfully 🎉' },
      cancelled:     { icon: '❌', title: 'Your order was cancelled',      body: 'Your order was cancelled' },
      returned:      { icon: '↩️', title: 'Return processed',              body: 'The return for your order has been processed' }
    };
    const mapNoId = notifLang === 'en' ? mapNoIdEn : mapNoIdAr;
    const item = mapNoId[status] || mapNoId.processing;
    return Object.assign({}, data, {
      type: 'order_status',
      status,
      lang: notifLang,
      iconText: item.icon,
      emoji: item.icon,
      title: `${item.icon} ${item.title}`,
      body: item.body
    });
  }

  return Object.assign({}, data, { title: data.title || 'بريق', body: data.body || '' });
}

self.addEventListener('push', function(e) {
  e.waitUntil(
    (async () => {
      let hasVisiblePage = false;
      let data = {};
      try {
        data = e.data ? e.data.json() : {};
      } catch(err) {
        let txt = '';
        try { txt = e.data ? await e.data.text() : ''; } catch(e2) {}
        try {
          data = txt ? JSON.parse(txt) : {};
        } catch(e3) {
          data = { title: '\u0628\u0631\u064a\u0642', body: txt || '' };
        }
      }
      if (!data.lang && !data.user_lang) data.lang = await getStoredPushLanguage();
      data = normalizePushNotificationData(data);
      const title   = data.title || '\u0628\u0631\u064a\u0642';
      const options = {
        body:    repairMojibakeText(data.body || ''),
        icon:    data.icon   || '/assets/icon.png',
        badge:   '/assets/icon.png',
        image:   data.image  || undefined,
        data:    { url: data.url || '/' },
        dir:     data.lang === 'en' ? 'ltr' : 'rtl',
        lang:    data.lang === 'en' ? 'en' : 'ar',
        vibrate: [200, 100, 200],
        tag:     data.tag    || 'bariq-notif',
        renotify: true,
        actions: data.actions || []
      };
      // نضمن ظهور الإشعار بالعنوان/الإيموجي الصحيح دائماً حتى لو فشلت
      // خطوات إضافية (حفظ IndexedDB أو تحديث الشارة) — أي خطأ هناك كان
      // يمنع الوصول لـ showNotification فيظهر إشعار المتصفح الافتراضي
      // الإنجليزي بدل رسالتنا العربية.
      try {
        const inboxItem = {
          id: data.id || ('push-' + Date.now()),
          type: data.type || 'push',
          icon: data.iconText || data.emoji || '🔔',
          title: title,
          msg: data.body || '',
          date: data.date || (new Date()).toISOString(),
          read: false,
          orderId: data.orderId || data.order_id || '',
          url: data.url || '/'
        };
        await savePushInboxItem(inboxItem);
        try {
          const pages = await clients.matchAll({ type: 'window', includeUncontrolled: true });
          hasVisiblePage = pages.some(client => client.visibilityState === 'visible' || client.focused === true);
          pages.forEach(client => client.postMessage({ type: 'X2_PUSH_NOTIFICATION', notification: inboxItem }));
        } catch(e2) {}
        // Update the app badge count before showing the notification.
        _badgeCount++;
        if ('setAppBadge' in self.registration) {
          await self.registration.setAppBadge(_badgeCount).catch(() => {});
        }
      } catch(err) {
        // تجاهل أي خطأ هنا — الأهم إظهار الإشعار نفسه بالمحتوى الصحيح
      }
      // When the website is open, the notification is already delivered to its
      // inbox above. Only show the operating-system notification while the site
      // is closed or running in the background, so the customer sees it once.
      if (!hasVisiblePage) await self.registration.showNotification(title, options);
    })()
  );
});

self.addEventListener('notificationclick', function(e) {
  e.notification.close();
  // Clear the badge count when the notification is opened.
  _badgeCount = 0;
  if ('clearAppBadge' in self.registration) {
    self.registration.clearAppBadge().catch(() => {});
  }
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(list) {
      for (const client of list) {
        if ('focus' in client) { client.navigate(url); return client.focus(); }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});

/* Badge count sync from the page */
self.addEventListener('message', function(e) {
  if (e.data && e.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (e.data && e.data.type === 'SET_BADGE') {
    _badgeCount = e.data.count || 0;
    if ('setAppBadge' in self.registration) {
      self.registration.setAppBadge(_badgeCount).catch(() => {});
    }
  }
  if (e.data && e.data.type === 'SET_PUSH_LANG') {
    e.waitUntil(setStoredPushLanguage(e.data.lang));
  }
  if (e.data && e.data.type === 'WARM_ROUTES') {
    e.waitUntil(warmHtmlRoutes(e.data.urls));
  }
  if (e.data && e.data.type === 'CLEAR_BADGE') {
    _badgeCount = 0;
    if ('clearAppBadge' in self.registration) {
      self.registration.clearAppBadge().catch(() => {});
    }
    e.waitUntil(closeVisibleNotifications());
  }
  if (e.data && e.data.type === 'CLEAR_PUSH_INBOX') {
    e.waitUntil(Promise.all([clearPushInbox(), closeVisibleNotifications()]));
  }
});
