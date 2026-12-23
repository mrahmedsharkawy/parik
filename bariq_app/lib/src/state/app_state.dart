import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../config/locale_config.dart';
import '../models/cart_item.dart';
import '../models/app_runtime_settings.dart';
import '../models/product.dart';
import '../services/local_store.dart';
import '../services/account_service.dart';
import '../services/app_settings_service.dart';
import '../services/app_badge_service.dart';
import '../services/currency_service.dart';
import '../services/supabase_catalog_service.dart';
import '../services/user_sync_service.dart';

class AppState extends ChangeNotifier {
  AppState({
    SupabaseCatalogService? catalog,
    LocalStore? store,
    UserSyncService? sync,
    AppSettingsService? appSettings,
  })  : _catalog = catalog ?? SupabaseCatalogService(),
        _store = store ?? LocalStore(),
        _sync = sync ?? UserSyncService(),
        _appSettingsService = appSettings ?? AppSettingsService() {
    _language = _deviceLanguage();
    BariqLocaleConfig.setLanguage(_language);
    languageListenable.value = _language;
  }

  final SupabaseCatalogService _catalog;
  final LocalStore _store;
  final UserSyncService _sync;
  final AppSettingsService _appSettingsService;
  final CurrencyService _currencyService = CurrencyService();

  final Map<String, CartItem> _cart = {};
  final Map<String, Product> _favoriteProducts = {};
  final Set<String> _favoriteIds = {};
  final Map<String, Product> _recentProducts = {};
  final List<String> _recentIds = [];

  String _language = 'ar';
  final ValueNotifier<String> languageListenable = ValueNotifier<String>('ar');
  String _currency = 'AED';
  CurrencyRates _currencyRates = CurrencyRates.fallback;
  AppRuntimeSettings _runtimeSettings = AppRuntimeSettings.defaults;
  int _notificationCount = 0;

  bool _initialized = false;
  bool _initializing = false;
  bool _remoteSyncRunning = false;
  Set<String> _pendingSync = <String>{};
  Timer? _backgroundSyncTimer;

  bool get initialized => _initialized;
  String get language => _language;
  String get currency => _currency;
  DateTime? get currencyRatesUpdatedAt => _currencyRates.updatedAt;
  AppRuntimeSettings get runtimeSettings => _runtimeSettings;
  int get notificationCount => _notificationCount;
  bool get isEnglish => _language == 'en';
  TextDirection get textDirection =>
      isEnglish ? TextDirection.ltr : TextDirection.rtl;

  List<CartItem> get cartItems => _cart.values.toList(growable: false);
  Set<String> get favoriteIds => Set.unmodifiable(_favoriteIds);
  List<Product> get favoriteProducts => _favoriteIds
      .map((id) => _favoriteProducts[id])
      .whereType<Product>()
      .toList(growable: false);
  List<Product> get recentlyViewedProducts => _recentIds
      .map((id) => _recentProducts[id])
      .whereType<Product>()
      .toList(growable: false);

  int get cartCount => _cart.values.fold(0, (sum, item) => sum + item.quantity);

  double get cartTotal => _cart.values.fold(0, (sum, item) => sum + item.total);

  bool inCart(String id) => _cart.containsKey(id);
  bool isFavorite(String id) => _favoriteIds.contains(id);

  Future<void> initialize() async {
    if (_initialized || _initializing) return;
    _initializing = true;

    try {
      final prefs = await SharedPreferences.getInstance();
      _pendingSync = await _store.loadPendingSync();

      // Respect an explicit customer choice. On a fresh installation, use the
      // device language instead of forcing Arabic for everyone.
      _language = _normalizeLanguage(prefs.getString('lang') ?? _language);
      BariqLocaleConfig.setLanguage(_language);
      languageListenable.value = _language;

      _currency = _normalizeCurrency(prefs.getString('currency'));
      _currencyRates = await _currencyService.loadCached();
      unawaited(refreshCurrencyRates());
      _runtimeSettings = await _appSettingsService.fetch();

      final localLines = await _store.loadCartLines();
      final legacyIds =
          localLines.isEmpty ? await _store.loadCartIds() : const <String>[];

      final localCart = localLines.isNotEmpty
          ? localLines
          : legacyIds
              .map(
                (id) => StoredCartLine(
                  productId: id,
                  quantity: 1,
                ),
              )
              .toList(growable: false);

      final localFavs = (await _store.loadFavoriteIds()).toSet();
      final localRecent = await _store.loadRecentlyViewedIds();

      await _hydrate(
        cartLines: localCart,
        favouriteIds: localFavs,
        recentlyViewedIds: localRecent,
      );

      _initialized = true;
      notifyListeners();

      // Account sync should not block startup.
      unawaited(_syncRemoteState());
      _backgroundSyncTimer ??= Timer.periodic(
        const Duration(seconds: 45),
        (_) => unawaited(_syncRemoteState()),
      );
    } catch (_) {
      // A broken cache must never prevent the app from opening.
      _initialized = true;
      notifyListeners();
    } finally {
      _initializing = false;
    }
  }

  Future<void> refreshRuntimeSettings() async {
    _runtimeSettings = await _appSettingsService.fetch();
    notifyListeners();
  }

  String? _inboxOwner;
  Future<void>? _loadingInbox;
  List<AccountNotification> _inbox = const [];
  List<AccountNotification> get inbox => _inbox;

  Future<void> refreshInbox({bool force = false}) {
    final service = AccountService();
    final owner = service.user?.id;
    if (_inboxOwner != owner) {
      _inboxOwner = owner;
      _loadingInbox = null;
      _inbox = const [];
      setNotificationCount(0);
      notifyListeners();
    }
    if (owner == null) return Future.value();
    if (!force && _loadingInbox != null) return _loadingInbox!;
    late final Future<void> pending;
    pending = service.fetchNotifications().then<void>((items) {
      if (service.user?.id != owner || _loadingInbox != pending) return;
      _inbox = items.where((n) {
        if (!_runtimeSettings.notificationInboxEnabled) return false;
        if (const {'offer','discount','product','new_product'}.contains(n.type)) {
          return _runtimeSettings.offerNotificationsEnabled;
        }
        if (const {'order_status','order_update','cashback'}.contains(n.type)) {
          return _runtimeSettings.orderNotificationsEnabled;
        }
        return true;
      }).toList(growable: false);
      final count = _inbox.where((n) => !n.read).length;
      if (count == notificationCount) notifyListeners();
      setNotificationCount(count);
    }).whenComplete(() {
      if (_loadingInbox == pending) _loadingInbox = null;
    });
    return _loadingInbox = pending;
  }

  void refreshInboxInBackground() {
    unawaited(refreshInbox().catchError((Object _) {
      // Keep the current inbox when offline.
    }));
  }

  void setNotificationCount(int value) {
    final next = value < 0 ? 0 : value;
    if (_notificationCount == next) {
      unawaited(AppBadgeService.update(next));
      return;
    }
    _notificationCount = next;
    unawaited(AppBadgeService.update(next));
    notifyListeners();
  }

  Future<void> _syncRemoteState() async {
    if (_remoteSyncRunning) return;
    _remoteSyncRunning = true;
    try {
      if (_pendingSync.contains('cart')) await _persistCart();
      if (_pendingSync.contains('wishlist')) await _persistFavorites();
      if (_pendingSync.contains('recent')) await _persistRecentlyViewed();
      final results = await Future.wait<dynamic>([
        _sync.pullCart(),
        _sync.pullWishlist(),
        _sync.pullRecentlyViewed(),
      ]);

      final remoteCart = results[0] as List<StoredCartLine>?;
      final remoteFavs = results[1] as Set<String>?;
      final remoteRecent = results[2] as List<String>?;

      final localCart = _cart.values
          .map(
            (item) => StoredCartLine(
              productId: item.product.id,
              quantity: item.quantity,
            ),
          )
          .toList(growable: false);

      final mergedCart = (remoteCart != null && remoteCart.isNotEmpty)
          ? remoteCart
          : localCart;

      final mergedFavs = <String>{..._favoriteIds, ...?remoteFavs};
      final mergedRecent = <String>[];
      for (final id in <String>[...?remoteRecent, ..._recentIds]) {
        if (!mergedRecent.contains(id)) mergedRecent.add(id);
        if (mergedRecent.length == 20) break;
      }

      await _hydrate(
        cartLines: mergedCart,
        favouriteIds: mergedFavs,
        recentlyViewedIds: mergedRecent,
      );

      await _persistCart();
      await _persistFavorites();
      await _persistRecentlyViewed();

      notifyListeners();
    } catch (_) {
      // Offline: local state remains the source until the next successful sync.
    } finally {
      _remoteSyncRunning = false;
    }
  }

  Future<void> _hydrate({
    required Iterable<StoredCartLine> cartLines,
    required Iterable<String> favouriteIds,
    required Iterable<String> recentlyViewedIds,
  }) async {
    final lines = cartLines.toList(growable: false);
    final favs = favouriteIds.toSet();
    final recent = recentlyViewedIds
        .where((id) => id.isNotEmpty)
        .take(20)
        .toList(growable: false);

    final ids = <String>{
      ...lines.map((line) => line.productId),
      ...favs,
      ...recent,
    };

    if (ids.isEmpty) {
      _cart.clear();
      _favoriteIds
        ..clear()
        ..addAll(favs);
      _favoriteProducts.clear();
      _recentIds
        ..clear()
        ..addAll(recent);
      _recentProducts.clear();
      return;
    }

    // Critical performance fix:
    // fetch the requested IDs only, never 500/1000 catalogue rows.
    final products = await _catalog.fetchProductsByIds(ids);
    final byId = {
      for (final product in products) product.id: product,
    };

    _cart.clear();
    for (final line in lines) {
      final product = byId[line.productId];
      if (product != null) {
        _cart[product.id] = CartItem(
          product: product,
          quantity: line.quantity,
        );
      }
    }

    _favoriteIds
      ..clear()
      ..addAll(favs);

    _favoriteProducts
      ..clear()
      ..addEntries(
        favs.where(byId.containsKey).map((id) => MapEntry(id, byId[id]!)),
      );

    _recentIds
      ..clear()
      ..addAll(recent);
    _recentProducts
      ..clear()
      ..addEntries(
          recent.where(byId.containsKey).map((id) => MapEntry(id, byId[id]!)));
  }

  Future<void> setLanguage(String value) async {
    final next = _normalizeLanguage(value);
    if (next == _language) return;

    _language = next;
    BariqLocaleConfig.setLanguage(next);
    languageListenable.value = next;

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('lang', next);

    notifyListeners();
  }

  Future<void> setCurrency(String value) async {
    final next = _normalizeCurrency(value);
    if (next == _currency) return;

    _currency = next;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('currency', next);

    notifyListeners();
    unawaited(refreshCurrencyRates());
  }

  CurrencyMoneyFormatter money({int decimalDigits = 0}) =>
      CurrencyMoneyFormatter(
        currency: _currency,
        rate: _currencyRates.values[_currency] ?? 1,
        english: isEnglish,
        decimalDigits: decimalDigits,
      );

  double convertFromAed(double value) =>
      value * (_currencyRates.values[_currency] ?? 1);

  Future<void> refreshCurrencyRates() async {
    final updated = _currencyRates.updatedAt;
    if (updated != null &&
        _currencyRates.values.containsKey(_currency) &&
        DateTime.now().toUtc().difference(updated).inHours < 12) {
      return;
    }
    try {
      _currencyRates = await _currencyService.refresh();
      notifyListeners();
    } catch (_) {
      // Continue with the last cached rate when the device is offline.
    }
  }

  Future<void> addToCart(Product product, {int quantity = 1}) async {
    final current = _cart[product.id];
    final safeQuantity = quantity.clamp(1, 99).toInt();

    _cart[product.id] = current == null
        ? CartItem(product: product, quantity: safeQuantity)
        : current.copyWith(quantity: current.quantity + safeQuantity);

    notifyListeners();
    unawaited(_markPending('cart'));
    unawaited(_persistCart());
  }

  Future<void> toggleCart(Product product) async {
    if (_cart.containsKey(product.id)) {
      _cart.remove(product.id);
    } else {
      _cart[product.id] = CartItem(product: product);
    }

    notifyListeners();
    unawaited(_markPending('cart'));
    unawaited(_persistCart());
  }

  Future<void> removeFromCart(String id) async {
    _cart.remove(id);
    notifyListeners();
    unawaited(_markPending('cart'));
    unawaited(_persistCart());
  }

  Future<void> setQuantity(String id, int quantity) async {
    final item = _cart[id];
    if (item == null) return;

    if (quantity <= 0) {
      _cart.remove(id);
    } else {
      _cart[id] = item.copyWith(quantity: quantity);
    }

    notifyListeners();
    unawaited(_markPending('cart'));
    unawaited(_persistCart());
  }

  Future<void> clearCart() async {
    _cart.clear();
    notifyListeners();
    unawaited(_markPending('cart'));
    unawaited(_persistCart());
  }

  Future<void> toggleFavorite(Product product) async {
    if (_favoriteIds.add(product.id)) {
      _favoriteProducts[product.id] = product;
    } else {
      _favoriteIds.remove(product.id);
      _favoriteProducts.remove(product.id);
    }

    notifyListeners();
    unawaited(_markPending('wishlist'));
    unawaited(_persistFavorites());
  }

  Future<void> recordViewedProduct(Product product) async {
    _recentProducts[product.id] = product;
    _recentIds
      ..remove(product.id)
      ..insert(0, product.id);
    if (_recentIds.length > 20) {
      final removed = _recentIds.sublist(20);
      _recentIds.removeRange(20, _recentIds.length);
      for (final id in removed) {
        _recentProducts.remove(id);
      }
    }
    notifyListeners();
    unawaited(_markPending('recent'));
    unawaited(_persistRecentlyViewed());
  }

  Future<void> refreshWishlist() async {
    final remoteFavs = await _sync.pullWishlist();
    if (remoteFavs == null) return;

    final mergedFavs = <String>{..._favoriteIds, ...remoteFavs};

    final missing =
        mergedFavs.where((id) => !_favoriteProducts.containsKey(id)).toSet();

    if (missing.isNotEmpty) {
      final products = await _catalog.fetchProductsByIds(missing);
      for (final product in products) {
        _favoriteProducts[product.id] = product;
      }
    }

    _favoriteIds
      ..clear()
      ..addAll(mergedFavs);

    _favoriteProducts.removeWhere(
      (id, _) => !_favoriteIds.contains(id),
    );

    await _store.saveFavoriteIds(
      _favoriteIds.toList(growable: false),
    );
    if (mergedFavs.length != remoteFavs.length) unawaited(_persistFavorites());

    notifyListeners();
  }

  Future<void> refreshRecentlyViewed() async {
    final remoteIds = await _sync.pullRecentlyViewed();
    if (remoteIds == null) return;
    final merged = <String>[];
    for (final id in <String>[...remoteIds, ..._recentIds]) {
      if (id.isNotEmpty && !merged.contains(id)) merged.add(id);
      if (merged.length == 20) break;
    }
    final missing =
        merged.where((id) => !_recentProducts.containsKey(id)).toSet();
    if (missing.isNotEmpty) {
      final products = await _catalog.fetchProductsByIds(missing);
      for (final product in products) {
        _recentProducts[product.id] = product;
      }
    }
    _recentIds
      ..clear()
      ..addAll(merged);
    _recentProducts.removeWhere((id, _) => !_recentIds.contains(id));
    await _persistRecentlyViewed();
    notifyListeners();
  }

  Future<void> clearFavorites() async {
    _favoriteIds.clear();
    _favoriteProducts.clear();

    notifyListeners();
    unawaited(_markPending('wishlist'));
    unawaited(_persistFavorites());
  }

  Future<void> clearDeletedAccountData() async {
    _cart.clear();
    _favoriteIds.clear();
    _favoriteProducts.clear();
    _recentIds.clear();
    _recentProducts.clear();
    _pendingSync.clear();
    _notificationCount = 0;
    await _store.clearAccountData();
    await AppBadgeService.update(0);
    notifyListeners();
  }

  Future<void> _persistCart() async {
    final lines = _cart.values
        .map(
          (item) => StoredCartLine(
            productId: item.product.id,
            quantity: item.quantity,
          ),
        )
        .toList(growable: false);

    await _store.saveCartLines(lines);

    try {
      await _sync.pushCart(lines);
      await _clearPending('cart');
    } catch (_) {
      // Keep local state if Supabase is temporarily unavailable.
    }
  }

  Future<void> _persistFavorites() async {
    await _store.saveFavoriteIds(
      _favoriteIds.toList(growable: false),
    );

    try {
      await _sync.pushWishlist(
        _favoriteIds,
        products: _favoriteProducts.values,
      );
      await _clearPending('wishlist');
    } catch (_) {
      // Keep local state if Supabase is temporarily unavailable.
    }
  }

  Future<void> _persistRecentlyViewed() async {
    await _store.saveRecentlyViewedIds(_recentIds);
    try {
      await _sync.pushRecentlyViewed(_recentIds);
      await _clearPending('recent');
    } catch (_) {
      // Keep the local viewing history if Supabase is temporarily unavailable.
    }
  }

  Future<void> _markPending(String type) async {
    _pendingSync.add(type);
    await _store.setPendingSync(type, true);
  }

  Future<void> _clearPending(String type) async {
    _pendingSync.remove(type);
    await _store.setPendingSync(type, false);
  }

  @override
  void dispose() {
    _backgroundSyncTimer?.cancel();
    languageListenable.dispose();
    super.dispose();
  }

  String _normalizeLanguage(String? value) => value == 'en' ? 'en' : 'ar';

  String _deviceLanguage() =>
      ui.PlatformDispatcher.instance.locale.languageCode == 'ar' ? 'ar' : 'en';

  String _normalizeCurrency(String? value) {
    final next = (value ?? '').trim().toUpperCase();
    return CurrencyService.supported.contains(next) ? next : 'AED';
  }
}

class AppStateScope extends InheritedNotifier<AppState> {
  const AppStateScope({
    super.key,
    required AppState state,
    required super.child,
  }) : super(notifier: state);

  static AppState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppStateScope>();
    assert(scope != null, 'AppStateScope missing');
    return scope!.notifier!;
  }

  static AppState read(BuildContext context) {
    final scope = context.getInheritedWidgetOfExactType<AppStateScope>();
    assert(scope != null, 'AppStateScope missing');
    return scope!.notifier!;
  }
}
