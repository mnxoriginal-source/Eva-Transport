import 'package:eva_mobile/app/connection.dart';
import 'package:eva_mobile/core/auth/auth_api.dart';
import 'package:eva_mobile/core/auth/auth_models.dart';
import 'package:eva_mobile/core/auth/token_storage.dart';
import 'package:eva_mobile/core/config/app_config.dart';
import 'package:eva_mobile/core/i18n/i18n.dart';
import 'package:eva_mobile/core/network/api_exception.dart';
import 'package:eva_mobile/core/realtime/realtime.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:shared_preferences/shared_preferences.dart';

Map<String, dynamic> userJson({String role = 'Employee', bool mustChange = false}) => {
      'id': 'u1',
      'fullName': 'Ahmed Employee',
      'email': 'employee@eva-dev.test',
      'role': role,
      'isActive': true,
      'companyId': 1,
      'companyName': 'EVA Dev Company',
      'mustChangePassword': mustChange,
    };

AuthTokens tokens(String refresh, {String role = 'Employee', bool mustChange = false, Duration ttl = const Duration(minutes: 15)}) =>
    AuthTokens(
      accessToken: 'access-$refresh',
      expiresAt: DateTime.now().toUtc().add(ttl),
      refreshToken: refresh,
      user: AppUser.fromJson(userJson(role: role, mustChange: mustChange)),
    );

/// Records calls and returns scripted results.
class FakeAuthApi extends AuthApi {
  FakeAuthApi() : super('http://test');

  int loginCalls = 0, refreshCalls = 0, logoutCalls = 0, changeCalls = 0;
  String? lastLogoutToken;
  String role = 'Employee';
  bool mustChange = false;
  ApiException? loginError;
  ApiException? refreshError;
  Duration refreshDelay = Duration.zero;
  int _n = 0;

  @override
  Future<AuthTokens> login(String email, String password) async {
    loginCalls++;
    if (loginError != null) throw loginError!;
    return tokens('r${++_n}', role: role, mustChange: mustChange);
  }

  @override
  Future<AuthTokens> refresh(String refreshToken) async {
    refreshCalls++;
    await Future<void>.delayed(refreshDelay);
    if (refreshError != null) throw refreshError!;
    return tokens('r${++_n}', role: role, mustChange: mustChange);
  }

  @override
  Future<AuthTokens> changePassword(String accessToken, String currentPassword, String newPassword) async {
    changeCalls++;
    return tokens('r${++_n}', role: role);
  }

  @override
  Future<void> logout(String refreshToken) async {
    logoutCalls++;
    lastLogoutToken = refreshToken;
  }
}

const testTexts = TextBundles(
  {'common.retry': 'Retry', 'hello': 'Hello {name}', 'only.en': 'English only', 'm.state.errorNetwork': 'Cannot reach the server.'},
  {'common.retry': 'إعادة المحاولة', 'hello': 'أهلاً {name}', 'm.state.errorNetwork': 'تعذر الوصول إلى الخادم.'},
);

/// A container with fake storage/API and in-memory preferences.
Future<ProviderContainer> makeContainer({
  required FakeAuthApi api,
  required MemoryTokenStorage storage,
  Map<String, Object> prefs = const {},
  TextBundles? texts,
  List<Override> extra = const [],
  Stream<bool> Function()? connectivity,
}) async {
  SharedPreferences.setMockInitialValues(prefs);
  final p = await SharedPreferences.getInstance();
  return ProviderContainer(retry: (_, _) => null, overrides: [
    sharedPreferencesProvider.overrideWithValue(p),
    textBundlesProvider.overrideWithValue(texts ?? testTexts),
    authApiProvider.overrideWithValue(api),
    tokenStorageProvider.overrideWithValue(storage),
    realtimeConnectorProvider.overrideWith((ref) {}), // no SignalR in tests
    connectivityProvider.overrideWithValue(connectivity ?? () => Stream.value(true)), // online unless a test says otherwise
    ...extra,
  ]);
}
