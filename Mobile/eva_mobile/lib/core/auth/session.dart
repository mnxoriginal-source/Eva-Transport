import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../network/api_exception.dart';
import 'auth_api.dart';
import 'auth_models.dart';
import 'token_storage.dart';

/// Where the session stands.
sealed class SessionState {
  const SessionState();
}

/// App just started; trying to restore the session from the stored refresh token.
class SessionRestoring extends SessionState {
  const SessionRestoring();
}

/// A session is stored but the server could not be reached (offline / wrong address). Retry with [SessionController.restore].
class SessionUnreachable extends SessionState {
  const SessionUnreachable();
}

class SignedOut extends SessionState {
  const SignedOut({this.expired = false});

  /// True when the session ended on its own (refresh token revoked/expired), to show a message on the sign-in screen.
  final bool expired;
}

class SignedIn extends SessionState {
  const SignedIn(this.user);
  final AppUser user;
}

/// The session: access token in memory, refresh token in [TokenStorage]. Refreshes are single-flight,
/// so many parallel 401s cause one /refresh call (the server rotates refresh tokens and treats re-use as theft).
class SessionController extends Notifier<SessionState> {
  String? _accessToken;
  DateTime? _expiresAt;
  Future<bool>? _refreshing;

  AuthApi get _api => ref.read(authApiProvider);
  TokenStorage get _storage => ref.read(tokenStorageProvider);

  @override
  SessionState build() {
    Future.microtask(restore);
    return const SessionRestoring();
  }

  AppUser? get user => switch (state) { SignedIn(:final user) => user, _ => null };

  /// Access token for API calls; refreshed first when it expires within 30 seconds.
  Future<String?> validAccessToken() async {
    final exp = _expiresAt;
    if (_accessToken != null && exp != null && exp.isAfter(DateTime.now().toUtc().add(const Duration(seconds: 30)))) {
      return _accessToken;
    }
    return await refresh() ? _accessToken : null;
  }

  /// Restores the session at start-up (or after "Retry" on the unreachable screen).
  /// Shares the single-flight refresh, so a refresh started elsewhere at the same time never sends the token twice.
  Future<void> restore() async {
    state = const SessionRestoring();
    if (await _storage.read() == null) {
      state = const SignedOut();
      return;
    }
    await _singleFlight(startup: true);
  }

  Future<void> login(String email, String password) async {
    final tokens = await _api.login(email, password);
    await _accept(tokens);
  }

  Future<void> changePassword(String currentPassword, String newPassword) async {
    final token = await validAccessToken();
    if (token == null) throw ApiException(message: 'm.auth.sessionExpired', status: 401);
    await _accept(await _api.changePassword(token, currentPassword, newPassword));
  }

  /// Single-flight refresh. Returns false (and signs out) when the session can no longer be refreshed.
  Future<bool> refresh() => _singleFlight(startup: false);

  Future<bool> _singleFlight({required bool startup}) =>
      _refreshing ??= _doRefresh(startup: startup).whenComplete(() => _refreshing = null);

  Future<bool> _doRefresh({required bool startup}) async {
    final stored = await _storage.read();
    if (stored == null) {
      if (startup) state = const SignedOut();
      return false;
    }
    try {
      await _accept(await _api.refresh(stored));
      return true;
    } on ApiException catch (e) {
      if (e.isNetwork) {
        // Offline: keep the stored token so we can try again later.
        if (startup) state = const SessionUnreachable();
        return false;
      }
      await _clear(expired: !startup && state is SignedIn);
      return false;
    }
  }

  Future<void> logout() async {
    final stored = await _storage.read();
    await _clear();
    if (stored != null) {
      try {
        await _api.logout(stored);
      } catch (_) {
        // The local session is gone either way; the server token expires on its own.
      }
    }
  }

  /// Called by the API client when the server says the session is no longer valid.
  Future<void> expire() => _clear(expired: true);

  Future<void> _accept(AuthTokens t) async {
    _accessToken = t.accessToken;
    _expiresAt = t.expiresAt;
    await _storage.write(t.refreshToken);
    state = SignedIn(t.user);
  }

  Future<void> _clear({bool expired = false}) async {
    _accessToken = null;
    _expiresAt = null;
    await _storage.clear();
    state = SignedOut(expired: expired);
  }
}

final sessionProvider = NotifierProvider<SessionController, SessionState>(SessionController.new);
