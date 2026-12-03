import 'package:eva_mobile/app/app.dart';
import 'package:eva_mobile/core/auth/session.dart';
import 'package:eva_mobile/core/auth/token_storage.dart';
import 'package:eva_mobile/core/i18n/i18n.dart';
import 'package:eva_mobile/core/network/api_exception.dart';
import 'package:eva_mobile/core/widgets/eva_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

/// Widget tests with the real UI texts (assets/i18n) and a fake API.
void main() {
  late TextBundles texts;
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    texts = await TextBundles.load();
  });

  Future<(FakeAuthApi, ProviderContainer)> pump(WidgetTester tester, {String lang = 'en'}) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);
    final api = FakeAuthApi();
    final c = await makeContainer(api: api, storage: MemoryTokenStorage(), prefs: {'eva-lang': lang}, texts: texts);
    addTearDown(c.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(container: c, child: const EvaApp()));
    await tester.pumpAndSettle();
    return (api, c);
  }

  testWidgets('shows the sign-in screen and validates the fields', (tester) async {
    final (api, _) = await pump(tester);
    expect(find.text('Sign in'), findsOneWidget);
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.text('This field is required.'), findsNWidgets(2));
    await tester.enterText(find.byKey(const Key('login-email')), 'not-an-email');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.text('Enter a valid email address.'), findsOneWidget);
    expect(api.loginCalls, 0);
  });

  testWidgets('shows the server message when sign-in fails', (tester) async {
    final (api, _) = await pump(tester);
    api.loginError = ApiException(message: 'Invalid email or password.', status: 401);
    await tester.enterText(find.byKey(const Key('login-email')), 'employee@eva-dev.test');
    await tester.enterText(find.byKey(const Key('login-password')), 'wrong');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.text('Invalid email or password.'), findsOneWidget);
  });

  testWidgets('signs in and lands on the role home with its bottom navigation', (tester) async {
    final (api, c) = await pump(tester);
    api.role = 'BusDriver';
    await tester.enterText(find.byKey(const Key('login-email')), 'busdriver@eva-dev.test');
    await tester.enterText(find.byKey(const Key('login-password')), 'Secret#2026');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(c.read(sessionProvider), isA<SignedIn>());
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.text('Workers'), findsOneWidget); // bus-driver tab
  });

  testWidgets('first sign-in goes to Change password', (tester) async {
    final (api, _) = await pump(tester);
    api.mustChange = true;
    await tester.enterText(find.byKey(const Key('login-email')), 'employee@eva-dev.test');
    await tester.enterText(find.byKey(const Key('login-password')), 'Start#Dev2026');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('pw-new')), findsOneWidget);
  });

  testWidgets('after choosing the new password at first sign-in it opens the role home', (tester) async {
    final (api, c) = await pump(tester);
    api.mustChange = true;
    api.role = 'BusDriver';
    await tester.enterText(find.byKey(const Key('login-email')), 'busdriver@eva-dev.test');
    await tester.enterText(find.byKey(const Key('login-password')), 'Start#Dev2026');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('pw-current')), 'Start#Dev2026');
    await tester.enterText(find.byKey(const Key('pw-new')), 'BusDriver123456789\$');
    await tester.enterText(find.byKey(const Key('pw-confirm')), 'BusDriver123456789\$');
    final save = find.byWidgetPredicate((w) => w is EvaButton && w.label == 'Save and continue');
    await tester.ensureVisible(save);
    await tester.tap(save);
    await tester.pumpAndSettle();
    expect(api.changeCalls, 1);
    expect((c.read(sessionProvider) as SignedIn).user.mustChangePassword, isFalse);
    expect(find.byKey(const Key('pw-new')), findsNothing); // left the Change password screen
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.text('Workers'), findsOneWidget); // bus-driver tab
  });

  testWidgets('Arabic is right-to-left with Arabic texts', (tester) async {
    await pump(tester, lang: 'ar');
    expect(find.text('تسجيل الدخول'), findsWidgets);
    final dir = Directionality.of(tester.element(find.byKey(const Key('login-submit'))));
    expect(dir, TextDirection.rtl);
  });
}
