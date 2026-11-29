import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_config.dart';
import '../network/api_exception.dart';
import 'auth_models.dart';

/// The /api/auth endpoints. Uses its own Dio without the refresh interceptor (no refresh loops).
/// Every request says `X-Client: mobile`, so the server returns the refresh token in the body.
class AuthApi {
  AuthApi(String baseUrl, [Dio? dio])
      : _dio = dio ??
            Dio(BaseOptions(
              baseUrl: baseUrl,
              connectTimeout: const Duration(seconds: 10),
              receiveTimeout: const Duration(seconds: 20),
              headers: {'X-Client': 'mobile', 'Accept': 'application/json'},
            ));

  final Dio _dio;

  Future<AuthTokens> login(String email, String password) =>
      _tokens(() => _dio.post('/api/auth/login', data: {'email': email.trim(), 'password': password}));

  Future<AuthTokens> refresh(String refreshToken) =>
      _tokens(() => _dio.post('/api/auth/refresh', data: {'refreshToken': refreshToken}));

  Future<AuthTokens> changePassword(String accessToken, String currentPassword, String newPassword) => _tokens(() => _dio.post(
        '/api/auth/change-password',
        data: {'currentPassword': currentPassword, 'newPassword': newPassword},
        options: Options(headers: {'Authorization': 'Bearer $accessToken'}),
      ));

  Future<void> logout(String refreshToken) async {
    try {
      await _dio.post('/api/auth/logout', data: {'refreshToken': refreshToken});
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }

  Future<AuthTokens> _tokens(Future<Response<dynamic>> Function() call) async {
    try {
      final res = await call();
      return AuthTokens.fromJson(res.data as Map<String, dynamic>);
    } on DioException catch (e) {
      throw ApiException.fromDio(e);
    }
  }
}

final authApiProvider = Provider<AuthApi>((ref) => AuthApi(ref.watch(apiUrlProvider)));
