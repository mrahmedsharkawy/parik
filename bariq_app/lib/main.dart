import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'src/config/app_config.dart';
import 'src/features/product/product_screen.dart';
import 'src/utils/product_link.dart';
import 'src/features/shell/app_shell.dart';
import 'src/services/affiliate_service.dart';
import 'src/services/app_review_prompt.dart';
import 'src/services/native_push_service.dart';
import 'src/state/app_state.dart';
import 'src/theme/app_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await Supabase.initialize(
    url: AppConfig.supabaseUrl,
    publishableKey: AppConfig.supabaseAnonKey,
    authOptions: const FlutterAuthClientOptions(
      authFlowType: AuthFlowType.implicit,
    ),
  );

  final state = AppState();

  // Start the UI immediately after the only mandatory bootstrap step.
  runApp(AppStateScope(state: state, child: const BariqApp()));

  unawaited(AppReviewPrompt.instance.recordLaunch());

  // Cart/wishlist/language/account sync must never block first paint.
  unawaited(state.initialize().then((_) => state.refreshInboxInBackground()));
  Supabase.instance.client.auth.onAuthStateChange.listen((change) {
    if (change.event == AuthChangeEvent.signedIn ||
        change.event == AuthChangeEvent.signedOut) {
      state.refreshInboxInBackground();
    }
  });
  // Firebase startup can briefly compete with the first home render on slower
  // phones. Give the first frame priority; push remains ready moments later.
  unawaited(
    Future<void>.delayed(
      const Duration(milliseconds: 1200),
      NativePushService.instance.initialize,
    ),
  );

  _captureReferral(Uri.base);
  // app_links replays the launch link, then forwards links while running.
  AppLinks().uriLinkStream.listen((uri) {
    final id = productIdFromLink(uri);
    if (id == null) return;
    _captureReferral(uri);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      NativePushService.navigatorKey.currentState?.push(
        MaterialPageRoute<void>(builder: (_) => ProductScreen(productId: id)),
      );
    });
    WidgetsBinding.instance.ensureVisualUpdate();
  }, onError: (Object _) => debugPrint('Could not read incoming link'));
}

void _captureReferral(Uri launchUri) {
  final partnerCode = launchUri.queryParameters['ref']?.trim() ?? '';
  if (partnerCode.isNotEmpty) {
    final productId = productIdFromLink(launchUri) ??
        launchUri.queryParameters['id'] ?? '';
    unawaited(
      AffiliateService().captureAttribution(
        code: partnerCode,
        productId: productId,
        source: 'app_link',
        landingPath: launchUri.path,
      ).catchError((Object _) => null),
    );
  }
}

class BariqApp extends StatelessWidget {
  const BariqApp({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppStateScope.read(context);

    return ValueListenableBuilder<String>(
      valueListenable: state.languageListenable,
      builder: (context, _, __) => MaterialApp(
        debugShowCheckedModeBanner: false,
        navigatorKey: NativePushService.navigatorKey,
        title: state.isEnglish ? 'Bariq Gifts' : 'بريق',
        locale: Locale(state.language),
        supportedLocales: const [
          Locale('ar'),
          Locale('en'),
        ],
        localizationsDelegates: const [
          GlobalMaterialLocalizations.delegate,
          GlobalWidgetsLocalizations.delegate,
          GlobalCupertinoLocalizations.delegate,
        ],
        builder: (context, child) {
          final media = MediaQuery.of(context);
          return MediaQuery(
            data: media.copyWith(
              // Keep typography compact on small phones and sensible on tablets.
              textScaler: TextScaler.linear(
                (media.textScaler.scale(1) * .94).clamp(.86, 1.0),
              ),
            ),
            child: Directionality(
              textDirection: state.textDirection,
              child: child ?? const SizedBox.shrink(),
            ),
          );
        },
        theme: AppTheme.light,
        home: const AppShell(),
      ),
    );
  }
}
