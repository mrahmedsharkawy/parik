(function resetLegacyProductCache() {
  try {
    var version = '20261220-active-products-v1';
    if (localStorage.getItem('x2_product_cache_schema') === version) return;
    [sessionStorage, localStorage].forEach(function (store) {
      var keys = [];
      for (var i = 0; i < store.length; i++) keys.push(store.key(i));
      keys.forEach(function (key) {
        if (key && (key.indexOf('x2_prods_ss') === 0 || key.indexOf('x2_products_cache') === 0 || key === 'admin_products')) {
          store.removeItem(key);
        }
      });
    });
    localStorage.setItem('x2_products_updated', String(Date.now()));
    localStorage.setItem('x2_product_cache_schema', version);
  } catch (e) {}
})();
