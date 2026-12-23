(function () {
  'use strict';
  if (window.__bariqAppStoreLinksReady) return;
  window.__bariqAppStoreLinksReady = true;

  var APP_STORE_URL = 'https://apps.apple.com/ae/app/bariq-gifts-creativity/id6820217233';
  var PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.bariqgifts.app';
  var IOS_DEEP_LINK = 'bariqapp://login-callback';
  var ANDROID_INTENT = 'intent://login-callback#Intent;scheme=bariqapp;package=com.bariqgifts.app;S.browser_fallback_url=' + encodeURIComponent(PLAY_STORE_URL) + ';end';

  function isEnglish() {
    return (localStorage.getItem('lang') || document.documentElement.lang || 'ar').toLowerCase().indexOf('en') === 0;
  }

  function device() {
    var ua = navigator.userAgent || '';
    if (/android/i.test(ua)) return 'android';
    if (/iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
    return 'other';
  }

  function setStoreLinks() {
    document.querySelectorAll('a[href] img[alt]').forEach(function (image) {
      var link = image.closest('a');
      if (!link) return;
      var label = (image.alt || '') + ' ' + (image.getAttribute('src') || '');
      if (/google\s*play/i.test(label)) {
        link.href = PLAY_STORE_URL;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', isEnglish() ? 'Download Bariq on Google Play' : 'تحميل تطبيق بريق من Google Play');
      } else if (/app\s*store/i.test(label)) {
        link.href = APP_STORE_URL;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', isEnglish() ? 'Download Bariq on the App Store' : 'تحميل تطبيق بريق من App Store');
      }
    });
  }

  function openApp(platform) {
    if (platform === 'android') {
      window.location.href = ANDROID_INTENT;
      return;
    }
    if (platform === 'ios') {
      var leftPage = false;
      var onVisibility = function () { if (document.hidden) leftPage = true; };
      document.addEventListener('visibilitychange', onVisibility, { once: true });
      window.location.href = IOS_DEEP_LINK;
      window.setTimeout(function () {
        document.removeEventListener('visibilitychange', onVisibility);
        if (!leftPage && !document.hidden) window.location.href = APP_STORE_URL;
      }, 1600);
    }
  }

  function showMobileBanner() {
    var platform = device();
    if (platform === 'other' || document.getElementById('bariq-app-banner')) return;
    if (sessionStorage.getItem('bariq_app_banner_closed') === '1') return;

    // Prefer the native-store banner over the old PWA install prompt.
    sessionStorage.setItem('x2_pwa_banner_closed', '1');
    var oldPwaBanner = document.getElementById('x2-pwa-banner');
    if (oldPwaBanner) oldPwaBanner.remove();
    if (!window.__bariqPwaBannerGuard) {
      window.__bariqPwaBannerGuard = new MutationObserver(function () {
        var legacyBanner = document.getElementById('x2-pwa-banner');
        if (legacyBanner) legacyBanner.remove();
      });
      window.__bariqPwaBannerGuard.observe(document.body, { childList: true, subtree: true });
    }

    var en = isEnglish();
    var storeUrl = platform === 'ios' ? APP_STORE_URL : PLAY_STORE_URL;
    var banner = document.createElement('aside');
    banner.id = 'bariq-app-banner';
    banner.dir = en ? 'ltr' : 'rtl';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', en ? 'Open Bariq app' : 'فتح تطبيق بريق');
    banner.innerHTML =
      '<button class="bariq-app-banner-close" type="button" aria-label="' + (en ? 'Close' : 'إغلاق') + '">&times;</button>' +
      '<div class="bariq-app-banner-icon"><img src="/assets/bariq-share.png" alt="" width="48" height="48"></div>' +
      '<div class="bariq-app-banner-copy"><strong>' + (en ? 'Bariq Gifts app' : 'تطبيق بريق للهدايا') + '</strong>' +
      '<span>' + (en ? 'Save favorites and track your orders.' : 'احفظ هداياك المفضلة وتابع طلباتك.') + '</span></div>' +
      '<div class="bariq-app-banner-actions">' +
      '<button class="bariq-app-banner-open" type="button">' + (en ? 'Open app' : 'فتح التطبيق') + '</button>' +
      '<a class="bariq-app-banner-store" href="' + storeUrl + '">' + (en ? 'Download' : 'تحميل التطبيق') + '</a></div>';

    var style = document.createElement('style');
    style.id = 'bariq-app-banner-style';
    style.textContent = `
      #bariq-app-banner{position:fixed;inset-inline:12px;margin:auto;max-width:530px;bottom:calc(82px + env(safe-area-inset-bottom,0px));z-index:2147483000;display:grid;grid-template-columns:48px minmax(0,1fr) 32px;align-items:center;gap:12px;padding:14px;background:linear-gradient(125deg,#20385c,#0b192f);border:1px solid #caa75e;border-radius:20px;box-shadow:0 10px 28px #071a3540;font-family:inherit;color:white}
      #bariq-app-banner *{box-sizing:border-box}
      .bariq-app-banner-icon img{display:block;width:48px;height:48px;border-radius:13px;box-shadow:0 0 0 1px #ffffff38}
      .bariq-app-banner-copy{display:grid;gap:3px;line-height:1.5;text-align:start}
      .bariq-app-banner-copy strong{font-size:15px;color:#fff}
      .bariq-app-banner-copy span{font-size:12px;color:#dce6f4}
      .bariq-app-banner-actions{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:9px}
      .bariq-app-banner-actions>*{display:grid;place-items:center;border-radius:12px;min-height:42px;padding:6px;font:inherit;font-weight:700;font-size:13px;text-decoration:none;cursor:pointer}
      .bariq-app-banner-open{border:1px solid #ffffff66;background:#ffffff0d;color:white}
      a.bariq-app-banner-store{background:#f2ce80;color:#10213b;border:1px solid #ffe3aa}
      .bariq-app-banner-close{grid-area:1/3;width:32px;height:32px;border:0;border-radius:50%;background:#ffffff17;color:white;font:20px/1 Arial;padding:0;cursor:pointer}
    `;
    if (!document.getElementById(style.id)) document.head.appendChild(style);
    document.body.appendChild(banner);
    banner.querySelector('.bariq-app-banner-open').addEventListener('click', function () { openApp(platform); });
    banner.querySelector('.bariq-app-banner-close').addEventListener('click', function () {
      sessionStorage.setItem('bariq_app_banner_closed', '1');
      banner.remove();
    });
  }

  function init() { setStoreLinks(); showMobileBanner(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
  window.addEventListener('pageshow', setStoreLinks);
})();
