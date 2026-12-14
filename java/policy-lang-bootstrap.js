(function () {
  try {
    var language = new URLSearchParams(window.location.search).get('lang') || localStorage.getItem('lang');
    if (language === 'en') document.documentElement.classList.add('x2-i18n-pending');
  } catch (error) {}
})();
