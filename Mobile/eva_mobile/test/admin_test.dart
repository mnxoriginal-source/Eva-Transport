import 'package:eva_mobile/app/app.dart';
import 'package:eva_mobile/core/auth/auth_models.dart';
import 'package:eva_mobile/core/auth/token_storage.dart';
import 'package:eva_mobile/core/i18n/i18n.dart';
import 'package:eva_mobile/core/models/models.dart';
import 'package:eva_mobile/features/admin/data/admin_repository.dart';
import 'package:eva_mobile/features/admin/presentation/admin_manage_screens.dart';
import 'package:eva_mobile/features/notifications/data/notifications_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'helpers.dart';

ManagerDashboard dashboard() => ManagerDashboard.fromJson({
      'totalEmployees': 2, 'activeEmployees': 2, 'activeBuses': 1, 'totalBuses': 1, 'activeTrucks': 1, 'totalTrucks': 1,
      'busDrivers': 1, 'truckDrivers': 1, 'openReports': 3, 'openMaintenance': 1, 'tripsToday': 4, 'tripsInProgress': 1,
      'totalUsers': 4, 'companies': 1, 'onTimeRatePercent': 93.6, 'averageTripMinutes': 52.0, 'vehiclesReportingLocation': 2,
      'last7Days': [for (var i = 0; i < 7; i++) {'date': '2026-11-${24 + i}', 'scheduled': i + 1, 'completed': i, 'onTime': i}],
    });

PagedResult<UserRow> users() => PagedResult([
      UserRow.fromJson({'id': 'a1', 'fullName': 'Dev Administrator', 'email': 'admin@eva-dev.test', 'role': 'Admin', 'isActive': true, 'mustChangePassword': false}),
      UserRow.fromJson({'id': 'u2', 'fullName': 'Karim Truck Driver', 'email': 'truckdriver@eva-dev.test', 'role': 'TruckDriver', 'isActive': true, 'mustChangePassword': true}),
      UserRow.fromJson({'id': 'u3', 'fullName': 'Old Account', 'email': 'old@eva-dev.test', 'role': 'Employee', 'isActive': false, 'mustChangePassword': false}),
    ], 1, 100, 3);

void main() {
  late TextBundles texts;
  late Translations en;
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await initializeDateFormatting('en_GB');
    await initializeDateFormatting('ar');
    texts = await TextBundles.load();
    en = Translations(const Locale('en'), texts.en, texts.en);
  });

  group('Admin helpers', () {
    test('report status moves follow the server rules', () {
      expect(nextReportStatuses('Open'), ['UnderReview', 'Assigned', 'InProgress', 'Resolved', 'Rejected']);
      expect(nextReportStatuses('Resolved'), ['Closed', 'InProgress']);
      expect(nextReportStatuses('Closed'), isEmpty);
    });
    test('list filters are stable strings (provider keys must compare equal across rebuilds)', () {
      expect(filtersOf({'status': 'Open', 'assignedToMe': null}), 'status=Open');
      expect(filtersOf({'role': 'Admin', 'isActive': 'true'}), filtersOf({'isActive': 'true', 'role': 'Admin'}));
      final a = (path: '/api/users', search: '', filters: filtersOf({'role': 'Admin'}));
      final b = (path: '/api/users', search: '', filters: filtersOf({'role': 'Admin'}));
      expect(a == b, isTrue);
    });
    test('generated passwords pass the API password rules', () {
      for (var i = 0; i < 50; i++) {
        expect(PasswordRules.valid(generatePassword()), isTrue);
      }
    });
    test('dashboard JSON and labels', () {
      final d = dashboard();
      expect((d.tripsToday, d.openReports, d.last7Days.length, d.onTimeRatePercent), (4, 3, 7, 93.6));
      expect(roleLabel(en, 'TruckDriver'), 'Truck Driver');
      expect(initialsOf('Karim Truck Driver'), 'KT');
    });
    test('report detail with attachments', () {
      final r = ReportDetail.fromJson({
        'report': {'id': 18, 'type': 'VehicleBreakdown', 'title': 'Engine', 'description': 'Hot', 'priority': 'Critical', 'status': 'Assigned',
          'createdAt': '2026-11-30T05:00:00Z', 'attachmentCount': 1, 'assignedToUserId': 'a1'},
        'history': [],
        'attachments': [{'id': 7, 'fileName': 'engine.jpg', 'contentType': 'image/jpeg', 'sizeBytes': 2048}],
      });
      expect((r.report.assignedToUserId, r.attachments.single.isImage, r.attachments.single.fileName), ('a1', true, 'engine.jpg'));
    });
  });

  testWidgets('admin: dashboard KPIs, manage hub, users list', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);
    final api = FakeAuthApi()..role = 'Admin';
    final c = await makeContainer(api: api, storage: MemoryTokenStorage(), texts: texts, extra: [
      managerDashboardProvider.overrideWith((ref) async => dashboard()),
      notificationsProvider.overrideWith((ref) async => const <AppNotification>[]),
      unreadNotificationsProvider.overrideWith((ref) async => 0),
      usersProvider.overrideWith((ref, q) async => q.search.isEmpty ? users() : PagedResult(users().items.where((u) => u.fullName.contains(q.search)).toList(), 1, 100, 1)),
    ]);
    addTearDown(c.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(container: c, child: const EvaApp()));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('login-email')), 'admin@eva-dev.test');
    await tester.enterText(find.byKey(const Key('login-password')), 'Secret#2026');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();

    expect(find.text('Total Workers'), findsOneWidget);
    expect(find.text('1/1'), findsOneWidget); // active / total buses
    expect(find.text('1 live'), findsOneWidget);
    expect(find.text('Open Reports'), findsOneWidget);

    await tester.tap(find.text('Manage').last);
    await tester.pumpAndSettle();
    expect(find.text('4 accounts'), findsOneWidget);
    await tester.tap(find.byKey(const Key('manage-users')));
    await tester.pumpAndSettle();
    expect(find.text('3 accounts'), findsOneWidget);
    expect(find.text('First sign-in'), findsOneWidget);
    expect(find.text('Inactive'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('search')), 'Karim');
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(find.text('Karim Truck Driver'), findsOneWidget);
    expect(find.text('Dev Administrator'), findsNothing);
  });
}
