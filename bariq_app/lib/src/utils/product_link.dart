String? productIdFromLink(Uri uri) {
  if (uri.scheme != 'https' ||
      uri.host != 'bariqgifts.com' ||
      uri.port != 443 ||
      uri.userInfo.isNotEmpty) {
    return null;
  }
  final parts = uri.pathSegments;
  if (parts.isEmpty) return null;
  final String? id;
  if (parts.first == 'product' && parts.length > 1 && parts[1].isNotEmpty) {
    id = parts[1];
  } else if (uri.path == '/product' ||
      uri.path == '/product.html' ||
      uri.path == '/product/') {
    id = uri.queryParameters['id'] ?? uri.queryParameters['product_id'];
  } else {
    return null;
  }
  return id != null && RegExp(r'^[a-zA-Z0-9_-]{1,128}$').hasMatch(id)
      ? id
      : null;
}
