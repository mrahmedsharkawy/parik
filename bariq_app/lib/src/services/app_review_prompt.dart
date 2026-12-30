import 'package:flutter/foundation.dart';
import 'package:in_app_review/in_app_review.dart';
import 'package:shared_preferences/shared_preferences.dart';

class AppReviewPrompt {
  static final instance = AppReviewPrompt();
  static const _launchKey = 'review.launches';
  static const _lastKey = 'review.lastAttemptMs';
  Future<bool>? _eligible;
  bool _busy = false;
  bool _attempted = false;

  Future<bool> recordLaunch() => _eligible ??= _record();

  Future<bool> _record() async {
    if (kIsWeb ||
        !{TargetPlatform.android, TargetPlatform.iOS}
            .contains(defaultTargetPlatform)) {
      return false;
    }
    try {
      final prefs = await SharedPreferences.getInstance();
      final count = (prefs.getInt(_launchKey) ?? 0) + 1;
      if (!await prefs.setInt(_launchKey, count)) return false;
      final last = prefs.getInt(_lastKey);
      return count >= 3 &&
          (last == null ||
              DateTime.now().millisecondsSinceEpoch - last >=
                  const Duration(days: 120).inMilliseconds);
    } catch (_) {
      return false;
    }
  }

  Future<void> afterCartAddition(bool Function() canPresent) async {
    if (_busy || _attempted || _eligible == null) return;
    _busy = true;
    try {
      if (!await _eligible! || !canPresent()) return;
      final review = InAppReview.instance;
      if (!await review.isAvailable() || !canPresent()) return;
      final prefs = await SharedPreferences.getInstance();
      // The stores don't report whether the prompt was shown or dismissed.
      if (!await prefs.setInt(
          _lastKey, DateTime.now().millisecondsSinceEpoch)) {
        return;
      }
      _attempted = true;
      if (canPresent()) await review.requestReview();
    } catch (_) {
      // Optional store functionality must never interrupt shopping.
    } finally {
      _busy = false;
    }
  }
}
