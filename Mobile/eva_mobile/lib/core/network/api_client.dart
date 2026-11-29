import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/session.dart';
import '../config/app_config.dart';
import 'api_exception.dart';

/// Dio for all API calls except /api/auth: adds the Bearer token (refreshed when it is about to expire),
/// retries once after a 401 with a fresh token, and turns every error into an [ApiException].
Dio buildApiClient(String baseUrl, SessionController session) {
  final dio = Dio(BaseOptions(
    baseUrl: baseUrl,
    connectTimeout: const Duration(seconds: 10),
    receiveTimeout: const Duration(seconds: 25),
    headers: {'X-Client': 'mobile', 'Accept': 'application/json'},
  ));

  dio.interceptors.add(InterceptorsWrapper(
    onRequest: (options, handler) async {
      final token = await session.validAccessToken();
      if (token != null) options.headers['Authorization'] = 'Bearer $token';
      handler.next(options);
    },
    onError: (e, handler) async {
      final req = e.requestOptions;
      if (e.response?.statusCode == 401 && req.extra['retried'] != true) {
        if (await session.refresh()) {
          req.extra['retried'] = true;
          try {
            return handler.resolve(await dio.fetch(req));
          } on DioException catch (again) {
            return handler.next(again.copyWith(error: ApiException.fromDio(again)));
          }
        }
        await session.expire();
      }
      handler.next(e.copyWith(error: ApiException.fromDio(e)));
    },
  ));
  return dio;
}

final apiClientProvider = Provider<Dio>((ref) => buildApiClient(ref.watch(apiUrlProvider), ref.read(sessionProvider.notifier)));

/// Runs an API call and converts Dio errors to [ApiException].
Future<T> apiCall<T>(Future<T> Function() call) async {
  try {
    return await call();
  } on DioException catch (e) {
    throw ApiException.fromDio(e);
  }
}
