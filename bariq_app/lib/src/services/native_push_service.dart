import '../state/app_state.dart';
import 'dart:async';
import 'dart:ui';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../features/account/account_screen.dart';
import '../features/affiliate/affiliate_screen.dart';
import '../features/product/product_screen.dart';
import '../features/shell/app_shell.dart';
import 'app_badge_service.dart';

@pragma('vm:entry-point')
Future<void> bariqFirebaseMessagingBackgroundHandler(RemoteMessage message) async {
  await NativePushService.ensureFirebaseInitialized();
  await AppBadgeService.increment();
}

class NativePushService {
  NativePushService._();

  static final NativePushService instance = NativePushService._();
  static final GlobalKey<NavigatorState> navigatorKey = GlobalKey<NavigatorState>();

  static const _apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const _appId = String.fromEnvironment('FIREBASE_APP_ID');
  static const _messagingSenderId =
      String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
  static const _projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const _iosBundleId = String.fromEnvironment('FIREBASE_IOS_BUNDLE_ID');

  static bool get isConfigured =>
      _apiKey.isNotEmpty &&
      _appId.isNotEmpty &&
      _messagingSenderId.isNotEmpty &&
      _projectId.isNotEmpty;

  static FirebaseOptions get firebaseOptions => FirebaseOptions(
        apiKey: _apiKey,
        appId: _appId,
        messagingSenderId: _messagingSenderId,
        projectId: _projectId,
        iosBundleId: _iosBundleId.isEmpty ? null : _iosBundleId,
      );

  static Future<FirebaseApp> ensureFirebaseInitialized() async {
    if (Firebase.apps.isNotEmpty) return Firebase.apps.first;
    try {
      // Android/iOS read their bundled google-services configuration here.
      // Passing the same options again can create a duplicate native default app.
      return await Firebase.initializeApp();
    } on FirebaseException catch (error) {
      if (error.code == 'duplicate-app') return Firebase.app();
      if (!isConfigured) rethrow;
      return Firebase.initializeApp(options: firebaseOptions);
    }
  }

  StreamSubscription<String>? _tokenSubscription;
  StreamSubscription<AuthState>? _authSubscription;
  StreamSubscription<RemoteMessage>? _foregroundMessageSubscription;
  StreamSubscription<RemoteMessage>? _messageOpenedSubscription;
  bool _initialized = false;

  bool get _isMobile =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);

  Future<void> initialize() async {
    if (_initialized || !_isMobile) return;
    _initialized = true;

    try {
      await ensureFirebaseInitialized();
      FirebaseMessaging.onBackgroundMessage(
        bariqFirebaseMessagingBackgroundHandler,
      );

      final messaging = FirebaseMessaging.instance;
      await messaging.setAutoInitEnabled(true);
      final settings = await messaging.requestPermission(
        alert: true,
        badge: true,
        sound: true,
        provisional: false,
      );
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;

      await _subscribeToGeneralNotifications(messaging);
      await _registerCurrentToken();
      _tokenSubscription = messaging.onTokenRefresh.listen(_saveToken);
      _authSubscription = Supabase.instance.client.auth.onAuthStateChange.listen(
        (_) => unawaited(_registerCurrentToken()),
      );
      _foregroundMessageSubscription = FirebaseMessaging.onMessage.listen(
        _handleForegroundMessage,
      );
      _messageOpenedSubscription = FirebaseMessaging.onMessageOpenedApp.listen(_handleOpenedMessage);
      final initialMessage = await messaging.getInitialMessage();
      if (initialMessage != null) {
        WidgetsBinding.instance.addPostFrameCallback((_) => _handleOpenedMessage(initialMessage));
      }
    } catch (error, stackTrace) {
      debugPrint('Native push initialization failed: $error\n$stackTrace');
      _initialized = false;
    }
  }

  void _handleForegroundMessage(RemoteMessage message) {
    unawaited(AppBadgeService.increment());
    final context = navigatorKey.currentContext;
    if (context == null) return;
    AppStateScope.read(context).refreshInboxInBackground();
    final notification = message.notification;
    final title = notification?.title ?? 'Bariq';
    final body = notification?.body ?? '';
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(
      SnackBar(
        behavior: SnackBarBehavior.floating,
        content: Text(body.isEmpty ? title : '$title\n$body'),
        action: SnackBarAction(
          label: 'فتح',
          onPressed: () => _handleOpenedMessage(message),
        ),
      ),
    );
  }

  void _handleOpenedMessage(RemoteMessage message) {
    final context = navigatorKey.currentContext;
    if (context == null) {
      Future<void>.delayed(const Duration(milliseconds: 250), () => _handleOpenedMessage(message));
      return;
    }
    AppStateScope.read(context).refreshInboxInBackground();
    final data = message.data;
    final type = '${data['type'] ?? ''}'.trim().toLowerCase();
    final rawUrl = '${data['url'] ?? data['link'] ?? ''}'.trim();
    final uri = Uri.tryParse(rawUrl);
    final path = (uri?.path ?? rawUrl).toLowerCase();
    var productId = '${data['product_id'] ?? data['productId'] ?? ''}'.trim();
    productId = productId.isNotEmpty
        ? productId
        : (uri?.queryParameters['id'] ?? uri?.queryParameters['product_id'] ?? '').trim();
    final segments = uri?.pathSegments ?? const <String>[];
    final productIndex = segments.indexWhere((segment) => segment.toLowerCase() == 'product');
    if (productId.isEmpty && productIndex >= 0 && productIndex + 1 < segments.length) {
      productId = segments[productIndex + 1].trim();
    }
    if (productId.isNotEmpty) {
      navigatorKey.currentState?.push(MaterialPageRoute<void>(builder: (_) => ProductScreen(productId: productId)));
      return;
    }
    if (type == 'abandoned_cart' || type == 'cart' || path.contains('/cart')) {
      AppShellNavigation.openTab(context, 0);
      return;
    }
    if (type == 'cashback' || path.contains('cashback') || path.contains('wallet')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.wallet);
      return;
    }
    if (type == 'order_status' || type == 'order_update' || type == 'order' || data['order_id'] != null || path.contains('/order')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.orders);
      return;
    }
    if (type == 'occasion' || path.contains('occasion')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.occasions);
      return;
    }
    if (type.contains('affiliate') || path.contains('affiliate') || path.contains('partner')) {
      navigatorKey.currentState?.push(MaterialPageRoute<void>(builder: (_) => const AffiliateScreen()));
      return;
    }
    if (type == 'offer' || type == 'promotion' || type == 'campaign' || path.contains('offer')) {
      AppShellNavigation.openTab(context, 2);
      return;
    }
    if (type == 'invoice' || path.contains('invoice')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.invoices);
      return;
    }
    if (type == 'review' || path.contains('review')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.reviews);
      return;
    }
    if (type == 'favorite' || type == 'wishlist' || path.contains('favorite') || path.contains('wishlist')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.favorites);
      return;
    }
    if (type == 'profile' || path.contains('profile')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.profile);
      return;
    }
    if (type == 'address' || path.contains('address')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.address);
      return;
    }
    if (type == 'payment' || path.contains('payment')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.payments);
      return;
    }
    if (type == 'support' || path.contains('support')) {
      AppShellNavigation.openTab(context, 1, accountSection: AccountSection.support);
    }
  }

  Future<void> _registerCurrentToken() async {
    final token = await FirebaseMessaging.instance.getToken();
    if (token != null && token.isNotEmpty) {
      if (Supabase.instance.client.auth.currentUser != null) {
        await _saveToken(token);
      }
    }
  }

  Future<void> _subscribeToGeneralNotifications(FirebaseMessaging messaging) async {
    final isEnglish = PlatformDispatcher.instance.locale.languageCode
        .toLowerCase()
        .startsWith('en');
    final selectedTopic = isEnglish ? 'bariq_general_en' : 'bariq_general_ar';
    final staleTopic = isEnglish ? 'bariq_general_ar' : 'bariq_general_en';
    try {
      await messaging.unsubscribeFromTopic(staleTopic);
      await messaging.subscribeToTopic(selectedTopic);
    } catch (error) {
      // Topic registration should never block account-specific token setup.
      debugPrint('Unable to subscribe to general notifications: $error');
    }
  }

  Future<void> _saveToken(String token) async {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null || token.isEmpty) return;
    final platform = defaultTargetPlatform == TargetPlatform.iOS
        ? 'ios'
        : 'android';
    try {
      await Supabase.instance.client.from('app_device_tokens').upsert(
        {
          'token': token,
          'user_id': user.id,
          'platform': platform,
          'locale': PlatformDispatcher.instance.locale.languageCode,
          'active': true,
          'last_seen_at': DateTime.now().toUtc().toIso8601String(),
        },
        onConflict: 'token',
      );
    } catch (error) {
      debugPrint('Unable to save FCM token: $error');
    }
  }
}
