import '../models/product.dart';

String searchText(String value) => value
    .toLowerCase()
    .replaceAll(RegExp('[أإآٱ]'), 'ا')
    .replaceAll('ى', 'ي')
    .replaceAll('ة', 'ه')
    .replaceAll(RegExp('[ـً-ْٰ]'), '')
    .replaceAllMapped(
        RegExp('[٠-٩]'), (m) => '٠١٢٣٤٥٦٧٨٩'.indexOf(m[0]!).toString())
    .replaceAll(RegExp('[^a-z0-9ء-ي]+'), ' ')
    .trim();

Iterable<String> rankedProductIds(List<Product> products, String input) {
  final q = searchText(input);
  if (q.isEmpty) return const [];
  final terms = q.split(' ').toSet();
  final matches = <({String id, int score})>[];
  for (final p in products) {
    if (!p.active) continue;
    final names = [searchText(p.nameAr), searchText(p.nameEn)];
    final title = names.join(' ');
    final category = searchText(p.categoryTerms.join(' '));
    final description =
        searchText([p.descriptionAr, p.descriptionEn].join(' '));
    final words = title.split(' ').toSet();
    int score = names.contains(q)
        ? 1000
        : title.contains(q)
            ? 100
            : 0;
    bool ok = true;
    for (final term in terms) {
      bool has(String field) => RegExp(r'^[0-9]+$').hasMatch(term)
          ? field.split(' ').contains(term)
          : field.contains(term);
      if (words.contains(term)) {
        score += 10;
      } else if (has(title)) {
        score += 8;
      } else if (has(category)) {
        score += 4;
      } else if (!has(description)) {
        ok = false;
        break;
      }
    }
    if (ok) matches.add((id: p.id, score: score));
  }
  matches.sort((a, b) =>
      a.score == b.score ? a.id.compareTo(b.id) : b.score.compareTo(a.score));
  return matches.map((m) => m.id);
}
