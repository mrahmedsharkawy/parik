import 'dart:convert';

import 'package:bariq_app/src/services/supabase_catalog_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  test('counts real discounts across pages, excluding invalid prices', () async {
    final rows = [
      for (var i = 0; i < 507; i++)
        {'id': i, 'price': 80, 'old_price': 100},
      {'id': 507, 'price': 100, 'old_price': 100},
      {'id': 508, 'price': 0, 'old_price': 100},
      {'id': 509, 'price': 110, 'old_price': 100},
    ];
    final client = SupabaseClient('https://example.test', 'test',
        httpClient: MockClient((request) async {
      final query = request.url.queryParameters;
      expect(query['active'], 'eq.true');
      expect(query['old_price'], 'gt.0');
      final page = rows.skip(int.parse(query['offset']!))
          .take(int.parse(query['limit']!)).toList();
      return http.Response(jsonEncode(page), 200,
          request: request, headers: {'content-type': 'application/json'});
    }));
    addTearDown(client.dispose);
    expect(await SupabaseCatalogService(client: client).fetchOfferTotal(), 507);
  });
}
