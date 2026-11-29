import 'package:dio/dio.dart';

/// An API error, normalised from RFC 7807 ProblemDetails (like the web's ApiError in src/lib/api.ts).
class ApiException implements Exception {
  ApiException({required this.message, this.status, this.code, this.fieldErrors = const {}, this.isNetwork = false});

  /// Text to show. Comes from the server (already translated server-side where it can be),
  /// or is a translation key starting with "m." for client-side problems (network, unknown).
  final String message;
  final int? status;

  /// ProblemDetails "code" extension, e.g. "password_change_required".
  final String? code;

  /// Validation errors per field (ProblemDetails "errors").
  final Map<String, List<String>> fieldErrors;

  /// True when the server could not be reached at all (offline, wrong address, timeout).
  final bool isNetwork;

  bool get isUnauthorized => status == 401;
  bool get mustChangePassword => code == 'password_change_required';

  /// Translation key for client-side messages, or null when [message] is server text.
  String? get messageKey => message.startsWith('m.') ? message : null;

  factory ApiException.fromDio(DioException e) {
    if (e.error is ApiException) return e.error as ApiException;
    final res = e.response;
    if (res == null) {
      final network = e.type == DioExceptionType.connectionError ||
          e.type == DioExceptionType.connectionTimeout ||
          e.type == DioExceptionType.receiveTimeout ||
          e.type == DioExceptionType.sendTimeout ||
          e.type == DioExceptionType.unknown;
      return ApiException(message: network ? 'm.state.errorNetwork' : 'm.state.errorUnknown', isNetwork: network);
    }
    return ApiException.fromResponse(res.statusCode, res.data);
  }

  factory ApiException.fromResponse(int? status, Object? data) {
    String? message;
    String? code;
    final fields = <String, List<String>>{};
    if (data is Map) {
      code = data['code'] as String?;
      final errors = data['errors'];
      if (errors is Map) {
        errors.forEach((k, v) {
          if (v is List) fields['$k'] = v.map((x) => '$x').toList();
        });
      }
      final first = fields.values.expand((x) => x).cast<String?>().firstWhere((x) => x != null && x.isNotEmpty, orElse: () => null);
      message = first ?? data['detail'] as String? ?? data['title'] as String?;
    } else if (data is String && data.trim().isNotEmpty && data.length < 300) {
      message = data.trim();
    }
    return ApiException(message: message ?? 'm.state.errorUnknown', status: status, code: code, fieldErrors: fields);
  }

  @override
  String toString() => 'ApiException($status, $code, $message)';
}
