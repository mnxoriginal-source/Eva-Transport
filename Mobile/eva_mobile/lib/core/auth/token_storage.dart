import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Keeps the refresh token. The access token is never stored – it lives in memory only.
abstract class TokenStorage {
  Future<String?> read();
  Future<void> write(String refreshToken);
  Future<void> clear();
}

/// Android Keystore-backed storage (encrypted shared preferences).
class SecureTokenStorage implements TokenStorage {
  SecureTokenStorage([FlutterSecureStorage? storage]) : _storage = storage ?? const FlutterSecureStorage();

  static const _key = 'eva_refresh_token';
  final FlutterSecureStorage _storage;

  @override
  Future<String?> read() => _storage.read(key: _key);

  @override
  Future<void> write(String refreshToken) => _storage.write(key: _key, value: refreshToken);

  @override
  Future<void> clear() => _storage.delete(key: _key);
}

/// In-memory storage for tests.
class MemoryTokenStorage implements TokenStorage {
  String? value;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String refreshToken) async => value = refreshToken;

  @override
  Future<void> clear() async => value = null;
}

final tokenStorageProvider = Provider<TokenStorage>((ref) => SecureTokenStorage());
