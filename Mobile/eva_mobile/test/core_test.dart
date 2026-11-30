import 'package:dio/dio.dart';
import 'package:eva_mobile/app/router.dart';
import 'package:eva_mobile/core/auth/auth_models.dart';
import 'package:eva_mobile/core/auth/session.dart';
import 'package:eva_mobile/core/auth/token_storage.dart';
import 'package:eva_mobile/core/config/app_config.dart';
import 'package:eva_mobile/core/i18n/i18n.dart';
import 'package:eva_mobile/core/network/api_exception.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

void main() {
  group('ApiException from ProblemDetails', () {
    test('validation errors win over title', () {
      final e = ApiException.fromResponse(400, {
        'title': 'One or more validation errors occurred.',
        'errors': {'Email': ['The Email field is not a valid e-mail address.']},
      });
      expect(e.message, 'The Email field is not a valid e-mail address.');
      expect(e.fieldErrors['Email'], isNotEmpty);
      expect(e.status, 400);
    });

    test('detail, code and 401', () {
      final e = ApiException.fromResponse(403, {'title': 'Forbidden', 'detail': 'Change your password first.', 'code': 'password_change_required'});
      expect(e.message, 'Change your password first.');
      expect(e.mustChangePassword, isTrue);
      expect(ApiException.fromResponse(401, {'title': 'Invalid email or password.'}).isUnauthorized, isTrue);
    });

    test('no response = network problem with a translation key', () {
      final e = ApiException.fromDio(DioException(requestOptions: RequestOptions(path: '/x'), type: DioExceptionType.connectionError));
      expect(e.isNetwork, isTrue);
      expect(e.messageKey, 'm.state.errorNetwork');
    });
  });

  group('Session', () {
    late FakeAuthApi api;
    late MemoryTokenStorage storage;
    setUp(() {
      api = FakeAuthApi();
      storage = MemoryTokenStorage();
    });

    test('no stored token → signed out', () async {
      final c = await makeContainer(api: api, storage: storage);
      await c.read(sessionProvider.notifier).restore();
      expect(c.read(sessionProvider), isA<SignedOut>());
      expect(api.refreshCalls, 0);
    });

    test('login keeps the refresh token in storage and signs in with the server role', () async {
      api.role = 'BusDriver';
      final c = await makeContainer(api: api, storage: storage);
      await c.read(sessionProvider.notifier).login('busdriver@eva-dev.test', 'x');
      final s = c.read(sessionProvider);
      expect(s, isA<SignedIn>());
      expect((s as SignedIn).user.role, AppRole.busDriver);
      expect(storage.value, 'r1');
      expect(await c.read(sessionProvider.notifier).validAccessToken(), 'access-r1');
    });

    test('parallel refreshes call the server once (single flight) and rotate the stored token', () async {
      storage.value = 'r0';
      api.refreshDelay = const Duration(milliseconds: 50);
      final c = await makeContainer(api: api, storage: storage);
      final n = c.read(sessionProvider.notifier);
      final results = await Future.wait([n.refresh(), n.refresh(), n.refresh()]);
      expect(results, [true, true, true]);
      expect(api.refreshCalls, 1);
      expect(storage.value, 'r1');
    });

    test('a rejected refresh signs out and marks the session expired', () async {
      final c = await makeContainer(api: api, storage: storage);
      final n = c.read(sessionProvider.notifier);
      await n.login('a@b.c', 'x');
      api.refreshError = ApiException(message: 'Session expired', status: 401);
      expect(await n.refresh(), isFalse);
      expect(c.read(sessionProvider), isA<SignedOut>().having((s) => s.expired, 'expired', true));
      expect(storage.value, isNull);
    });

    test('offline at start-up keeps the stored token and shows the unreachable state', () async {
      storage.value = 'r0';
      api.refreshError = ApiException(message: 'm.state.errorNetwork', isNetwork: true);
      final c = await makeContainer(api: api, storage: storage);
      await c.read(sessionProvider.notifier).restore();
      expect(c.read(sessionProvider), isA<SessionUnreachable>());
      expect(storage.value, 'r0');
    });

    test('logout clears local state and revokes the token on the server', () async {
      final c = await makeContainer(api: api, storage: storage);
      final n = c.read(sessionProvider.notifier);
      await n.login('a@b.c', 'x');
      await n.logout();
      expect(c.read(sessionProvider), isA<SignedOut>());
      expect(storage.value, isNull);
      expect(api.lastLogoutToken, 'r1');
    });

    test('change password replaces the session (mustChangePassword cleared)', () async {
      api.mustChange = true;
      final c = await makeContainer(api: api, storage: storage);
      final n = c.read(sessionProvider.notifier);
      await n.login('a@b.c', 'Start#Dev2026');
      expect(n.user!.mustChangePassword, isTrue);
      await n.changePassword('Start#Dev2026', 'Mine#Pass2026');
      expect(n.user!.mustChangePassword, isFalse);
      expect(api.changeCalls, 1);
    });
  });

  group('Router redirect', () {
    final employee = SignedIn(AppUser.fromJson(userJson()));
    final admin = SignedIn(AppUser.fromJson(userJson(role: 'Admin')));
    final mustChange = SignedIn(AppUser.fromJson(userJson(mustChange: true)));

    test('restoring and offline stay on splash', () {
      expect(redirectFor(const SessionRestoring(), '/login'), '/splash');
      expect(redirectFor(const SessionUnreachable(), '/splash'), isNull);
    });
    test('signed out goes to login, settings stay reachable', () {
      expect(redirectFor(const SignedOut(), '/employee/home'), '/login');
      expect(redirectFor(const SignedOut(), '/settings'), isNull);
    });
    test('first sign-in must change the password before anything else', () {
      expect(redirectFor(mustChange, '/employee/home'), '/change-password');
      expect(redirectFor(mustChange, '/change-password'), isNull);
    });
    test('signed in goes to the role home and cannot open another role', () {
      expect(redirectFor(employee, '/login'), '/employee/home');
      expect(redirectFor(employee, '/admin/dashboard'), '/employee/home');
      expect(redirectFor(employee, '/employee/map'), isNull);
    // Shared screens: profile and a voluntary password change.
    expect(redirectFor(employee, '/profile'), isNull);
    expect(redirectFor(employee, '/change-password'), isNull);
    expect(redirectFor(mustChange, '/profile'), '/change-password');
      expect(redirectFor(admin, '/splash'), '/admin/dashboard');
    });
  });

  group('Translations', () {
    test('placeholders, English fallback and key fallback', () {
      final ar = Translations(const Locale('ar'), testTexts.ar, testTexts.en);
      expect(ar.t('hello', {'name': 'منى'}), 'أهلاً منى');
      expect(ar.t('only.en'), 'English only');
      expect(ar.t('missing.key'), 'missing.key');
      expect(ar.direction, TextDirection.rtl);
    });
  });

  group('Settings and rules', () {
    test('server address is normalised', () {
      expect(ApiUrlController.normalize(' 192.168.1.20:5017/ '), 'http://192.168.1.20:5017');
      expect(ApiUrlController.normalize('https://api.example.com//'), 'https://api.example.com');
      expect(ApiUrlController.normalize(''), isNull);
    });
    test('password rules match the web and the server', () {
      expect(PasswordRules.valid('Mine#Pass2026'), isTrue);
      expect(PasswordRules.valid('short1A'), isFalse);
      expect(PasswordRules.valid('alllowercase1'), isFalse);
      expect(PasswordRules.valid('NoDigitsHere'), isFalse);
    });
  });
}
