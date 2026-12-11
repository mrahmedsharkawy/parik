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
      '<div class="bariq-app-banner-icon"><img src="/assets/logo.png" alt="" width="48" height="48"></div>' +
      '<div class="bariq-app-banner-copy"><strong>' + (en ? 'Bariq Gifts app' : 'تطبيق بريق للهدايا') + '</strong>' +
      '<span>' + (en ? 'Open the app for a faster shopping experience.' : 'افتح التطبيق لتجربة تسوق أسرع وأسهل.') + '</span></div>' +
      '<div class="bariq-app-banner-actions">' +
      '<button class="bariq-app-banner-open" type="button">' + (en ? 'Open app' : 'فتح التطبيق') + '</button>' +
      '<a class="bariq-app-banner-store" href="' + storeUrl + '">' + (en ? 'Download' : 'تحميل') + '</a></div>';

    var style = document.createElement('style');
    style.id = 'bariq-app-banner-style';
    style.textContent =
      '#bariq-app-banner{position:fixed;left:10px;right:10px;bottom:calc(82px + env(safe-area-inset-bottom,0px));z-index:2147483000;display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:10px;padding:12px 14px;background:#fff;border:1px solid rgba(21,37,70,.18);border-radius:18px;box-shadow:0 12px 34px rgba(7,26,53,.24);font-family:inherit;color:#152546}' +
      '.bariq-app-banner-icon img{display:block;border-radius:12px;object-fit:cover}.bariq-app-banner-copy{display:flex;flex-direction:column;min-width:0;line-height:1.35}.bariq-app-banner-copy strong{font-size:15px}.bariq-app-banner-copy span{font-size:12px;color:#667085;margin-top:2px}' +
      '.bariq-app-banner-actions{display:flex;gap:6px;align-items:center}.bariq-app-banner-open,.bariq-app-banner-store{border-radius:999px;padding:9px 12px;font:700 13px/1 inherit;white-space:nowrap;text-decoration:none;cursor:pointer}.bariq-app-banner-open{border:0;background:#152546;color:#fff}.bariq-app-banner-store{border:1px solid #c69b2d;color:#8a6917;background:#fff}' +
      '.bariq-app-banner-close{position:absolute;top:-8px;inset-inline-end:-5px;width:26px;height:26px;border:0;border-radius:50%;background:#152546;color:#fff;font:700 20px/24px Arial;cursor:pointer}@media(max-width:480px){#bariq-app-banner{grid-template-columns:auto 1fr;padding:11px}.bariq-app-banner-actions{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr}.bariq-app-banner-open,.bariq-app-banner-store{text-align:center}.bariq-app-banner-copy span{font-size:11px}}';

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
