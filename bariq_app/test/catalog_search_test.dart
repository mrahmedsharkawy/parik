import 'package:flutter_test/flutter_test.dart';
import '../lib/src/utils/catalog_search.dart';
import '../lib/src/models/product.dart';

void main() {
  final items = [
    for (final id in ['1', '2', '3', '4'])
      Product.fromSupabase({
        'id': id,
        'name_ar': id == '1' ? 'هدية مواليد 12' : 'هدية مواليد 2',
        'name_en': 'Baby Gift',
        'active': id != '4',
        'description_ar': id == '3' ? 'تخرج' : ''
      })
  ];
  test('Arabic spelling, order and whole numbers', () {
    expect(rankedProductIds(items, 'مواليد هَدِيَّه ٢'), ['2', '3']);
    expect(rankedProductIds(items, 'تخرج مواليد'), ['3']);
  });
  test('English and missing terms', () {
    expect(rankedProductIds(items, 'GIFT baby'), ['1', '2', '3']);
    expect(rankedProductIds(items, 'baby wood'), isEmpty);
    expect(rankedProductIds(items, '!'), isEmpty);
  });
}
