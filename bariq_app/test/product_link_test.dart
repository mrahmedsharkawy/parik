import 'package:bariq_app/src/utils/product_link.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('product links preserve the product identity', () {
    for (final path in [
      'product/42',
      'product/42/هدية?ref=abc',
      'product.html?id=42',
      'product?product_id=42'
    ]) {
      expect(
          productIdFromLink(Uri.parse('https://bariqgifts.com/$path')), '42');
    }
  });
  test('ignore login callbacks, other domains and invalid product IDs', () {
    for (final url in [
      'bariqapp://login-callback?id=42',
      'https://example.com/product/42',
      'https://bariqgifts.com/cart?id=42',
      'https://bariqgifts.com/product/',
      'https://bariqgifts.com/product/a%2Fb'
    ]) {
      expect(productIdFromLink(Uri.parse(url)), isNull);
    }
  });
}
