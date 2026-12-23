import 'dart:convert';
import 'dart:io';

// Provide the Google Play app signing SHA-256, never the upload certificate.
void main(List<String> args) {
  if (args.length != 1 ||
      !RegExp(r'^(?:[a-fA-F0-9]{2}:){31}[a-fA-F0-9]{2}$')
          .hasMatch(args.single.trim())) {
    throw ArgumentError('Expected a colon-separated Play SHA-256 fingerprint');
  }
  final file = File.fromUri(
      Platform.script.resolve('../../.well-known/assetlinks.json'));
  file.createSync(recursive: true, exclusive: true);
  file.writeAsStringSync(const JsonEncoder.withIndent('  ').convert([
    {
      'relation': ['delegate_permission/common.handle_all_urls'],
      'target': {
        'namespace': 'android_app',
        'package_name': 'com.bariqgifts.app',
        'sha256_cert_fingerprints': [args.single.trim().toUpperCase()],
      },
    },
  ]));
}
