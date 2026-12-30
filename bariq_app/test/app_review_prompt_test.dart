import 'package:bariq_app/src/services/app_review_prompt.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel('dev.britannio.in_app_review');
  final messenger =
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
  for (final platform in [TargetPlatform.android, TargetPlatform.iOS]) {
    group(platform.name, () {
      final calls = <String>[];
      var available = true;
      setUp(() {
        debugDefaultTargetPlatformOverride = platform;
        SharedPreferences.setMockInitialValues({});
        available = true;
        calls.clear();
        messenger.setMockMethodCallHandler(channel, (call) async {
          calls.add(call.method);
          return call.method == 'isAvailable' ? available : null;
        });
      });
      tearDown(() {
        messenger.setMockMethodCallHandler(channel, null);
        debugDefaultTargetPlatformOverride = null;
      });
      test(
          'only after third launch and once across concurrent events and restarts',
          () async {
        for (var i = 0; i < 2; i++) {
          final service = AppReviewPrompt();
          await service.recordLaunch();
          await service.recordLaunch();
          await service.afterCartAddition(() => true);
        }
        final service = AppReviewPrompt();
        await service.recordLaunch();
        await service.afterCartAddition(() => false);
        expect(calls, isEmpty);
        await Future.wait(
            List.generate(3, (_) => service.afterCartAddition(() => true)));
        await service.afterCartAddition(() => true);
        final next = AppReviewPrompt();
        await next.recordLaunch();
        await next.afterCartAddition(() => true);
        expect(calls, ['isAvailable', 'requestReview']);
      });
      test('cooldown expires and unavailable store has no fallback', () async {
        SharedPreferences.setMockInitialValues({
          'review.launches': 5,
          'review.lastAttemptMs': DateTime.now()
              .subtract(const Duration(days: 121))
              .millisecondsSinceEpoch
        });
        available = false;
        final service = AppReviewPrompt();
        expect(await service.recordLaunch(), true);
        await service.afterCartAddition(() => true);
        expect(calls, ['isAvailable']);
      });
    });
  }
}
