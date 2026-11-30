import 'dart:async';

import 'package:eva_mobile/app/app.dart';
import 'package:eva_mobile/core/auth/token_storage.dart';
import 'package:eva_mobile/core/i18n/i18n.dart';
import 'package:eva_mobile/core/models/models.dart';
import 'package:eva_mobile/core/network/api_exception.dart';
import 'package:eva_mobile/core/realtime/realtime.dart';
import 'package:eva_mobile/features/employee/data/employee_repository.dart';
import 'package:eva_mobile/features/messages/data/messages_repository.dart';
import 'package:eva_mobile/features/notifications/data/notifications_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'helpers.dart';

/// SignalR stand-in: connecting does nothing (no network, no retry timers in tests).
class _NoHub extends RealtimeService {
  _NoHub() : super('http://test', () async => null);
  int connects = 0;
  @override
  Future<void> connect() async => connects++;
}

const _dash = EmployeeDashboard(
  employee: EmployeeInfo(id: 1, name: 'Ahmed Employee', pickupLocation: 'Abbas El Akkad St', companyName: 'EVA Dev Company'),
  upcomingTrips: [],
  unreadNotifications: 0,
);

Future<void> signIn(WidgetTester tester) async {
  await tester.enterText(find.byKey(const Key('login-email')), 'employee@eva-dev.test');
  await tester.enterText(find.byKey(const Key('login-password')), 'Secret#2026');
  await tester.tap(find.byKey(const Key('login-submit')));
  await tester.pumpAndSettle();
}

void main() {
  late TextBundles texts;
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await initializeDateFormatting('en_GB');
    await initializeDateFormatting('ar');
    texts = await TextBundles.load();
  });

  testWidgets('unread counts show on the Messages and Alerts tabs', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);
    final c = await makeContainer(api: FakeAuthApi(), storage: MemoryTokenStorage(), texts: texts, extra: [
      employeeDashboardProvider.overrideWith((ref) async => _dash),
      unreadMessagesProvider.overrideWith((ref) async => 3),
      unreadNotificationsProvider.overrideWith((ref) async => 120),
    ]);
    addTearDown(c.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(container: c, child: const EvaApp()));
    await tester.pumpAndSettle();
    await signIn(tester);
    expect(find.descendant(of: find.byKey(const Key('badge-/employee/messages')).first, matching: find.text('3')), findsOneWidget);
    expect(find.descendant(of: find.byKey(const Key('badge-/employee/alerts')).first, matching: find.text('99+')), findsOneWidget);
  });

  testWidgets('offline: banner + last saved data; back online: banner gone and data reloaded', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);
    final net = StreamController<bool>.broadcast();
    addTearDown(net.close);
    var loads = 0;
    var failNext = false;
    final hub = _NoHub();
    final c = await makeContainer(
      api: FakeAuthApi(),
      storage: MemoryTokenStorage(),
      texts: texts,
      connectivity: () => net.stream,
      extra: [
        employeeDashboardProvider.overrideWith((ref) async {
          loads++;
          if (failNext) throw ApiException(message: 'offline', isNetwork: true);
          return _dash;
        }),
        unreadMessagesProvider.overrideWith((ref) async => 0),
        unreadNotificationsProvider.overrideWith((ref) async => 0),
        realtimeProvider.overrideWithValue(hub),
      ],
    );
    addTearDown(c.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(container: c, child: const EvaApp()));
    net.add(true);
    await tester.pumpAndSettle();
    await signIn(tester);
    expect(find.text('No upcoming transport assigned.'), findsOneWidget);
    final before = loads;

    // The network drops and a refresh fails: the banner shows and the last data stays on screen.
    failNext = true;
    net.add(false);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('offline-banner')), findsOneWidget);
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text('No upcoming transport assigned.'), findsOneWidget);

    // Back online → banner gone, data reloaded.
    failNext = false;
    net.add(true);
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('offline-banner')), findsNothing);
    expect(loads, greaterThan(before + 1));
    expect(hub.connects, greaterThanOrEqualTo(2)); // Retry + back online reconnect the live connection
  });
}
