import 'package:eva_mobile/app/app.dart';
import 'package:eva_mobile/core/auth/token_storage.dart';
import 'package:eva_mobile/core/i18n/i18n.dart';
import 'package:eva_mobile/core/models/models.dart';
import 'package:eva_mobile/core/utils/format.dart';
import 'package:eva_mobile/core/widgets/eva_widgets.dart';
import 'package:eva_mobile/features/employee/data/employee_repository.dart';
import 'package:eva_mobile/features/employee/presentation/employee_widgets.dart';
import 'package:eva_mobile/features/notifications/data/notifications_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'helpers.dart';

BusTrip trip({String status = 'InProgress'}) => BusTrip.fromJson({
      'id': 7, 'startTime': '2026-11-29T05:20:00Z', 'endTime': '2026-11-29T06:30:00Z', 'status': status,
      'busId': 3, 'busPlateNumber': 'DEV-BUS-1', 'busDriverName': 'Hassan Mahmoud', 'busDriverUserId': 'd1', 'busDriverPhone': '0101', 'employeeCount': 3,
    });

TripEta eta(String status, {int? seconds}) => TripEta.fromJson({
      'tripId': 7, 'busId': 3, 'status': status, 'tripStatus': 'InProgress',
      'stops': [{'employeeId': 1, 'name': 'Ahmed', 'pickupLocation': 'Abbas El Akkad', 'pickupStatus': 'Waiting', 'order': 1, 'distanceMeters': 2100.0, 'etaSeconds': seconds}],
    });

void main() {
  late TextBundles texts;
  late Translations en, ar;
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    await initializeDateFormatting('en_GB');
    await initializeDateFormatting('ar');
    texts = await TextBundles.load();
    en = Translations(const Locale('en'), texts.en, texts.en);
    ar = Translations(const Locale('ar'), texts.ar, texts.en);
  });

  group('ETA text (same rules as the web WorkerEta)', () {
    test('live ETA in minutes, then "arriving now"', () {
      final next = EmployeeTransport(trip(), 'Waiting', null);
      expect(workerEtaText(en, next, eta('Ok', seconds: 330), 1).$1, 'Your bus arrives in ~6 min');
      expect(workerEtaText(en, next, eta('Ok', seconds: 40), 1).$1, 'Your bus is arriving now');
      expect(workerEtaText(ar, next, eta('Ok', seconds: 330), 1).$1, 'تصل حافلتك خلال ~6 دقيقة');
    });
    test('no GPS, picked up, absent, not started', () {
      expect(workerEtaText(en, EmployeeTransport(trip(), 'Waiting', null), eta('WaitingForGps'), 1).$1, 'Waiting for GPS');
      expect(workerEtaText(en, EmployeeTransport(trip(), 'PickedUp', null), eta('Ok', seconds: 99), 1).$1, 'You were picked up');
      expect(workerEtaText(en, EmployeeTransport(trip(), 'Absent', null), null, 1).$1, 'You are marked absent for this trip');
      expect(workerEtaText(en, EmployeeTransport(trip(status: 'Scheduled'), 'Waiting', null), eta('NotRunning'), 1).$1, startsWith('Departure'));
    });
  });

  group('Notifications', () {
    test('server templates are translated with their arguments', () {
      final n = AppNotification.fromJson({
        'id': 1, 'type': 'Trip', 'title': 'x', 'message': 'y', 'isRead': false, 'createdAt': '2026-11-29T05:00:00Z',
        'textKey': 'busTripStatus', 'textArgs': {'id': '5', 'plate': 'DEV-BUS-1', 'tripStatus': 'Delayed', 'note': 'Heavy traffic'},
      });
      final (title, message) = notificationText(n, en);
      expect(title, 'Bus trip #5: Delayed');
      expect(message, contains('Heavy traffic'));
      expect(notificationText(n, ar).$1, contains('رحلة الحافلة رقم 5'));
    });
    test('older rows without a template keep their stored text', () {
      final n = AppNotification.fromJson({'id': 2, 'type': 'Trip', 'title': 'Bus trip #1: InProgress', 'message': 'm', 'isRead': true, 'createdAt': '2026-11-28T12:39:48Z'});
      expect(notificationText(n, en), ('Bus trip #1: InProgress', 'm'));
    });
  });

  test('conversation name is the other participant', () {
    final c = Conversation.fromJson({
      'id': 1, 'isGroup': false, 'unreadCount': 2,
      'participants': [{'userId': 'me', 'fullName': 'Ahmed', 'role': 'Employee'}, {'userId': 'd1', 'fullName': 'Hassan Mahmoud', 'role': 'BusDriver'}],
    });
    expect(c.displayName('me'), 'Hassan Mahmoud');
  });

  test('time ago', () {
    final now = DateTime.utc(2026, 11, 29, 12);
    expect(timeAgo(now.subtract(const Duration(seconds: 20)), en, now: now), 'now');
    expect(timeAgo(now.subtract(const Duration(minutes: 8)), en, now: now), '8 min ago');
    expect(timeAgo(now.subtract(const Duration(hours: 26)), en, now: now), 'yesterday');
  });

  testWidgets('employee home without a trip shows the empty state and disabled quick messages', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);
    final api = FakeAuthApi();
    final c = await makeContainer(api: api, storage: MemoryTokenStorage(), texts: texts, extra: [
      employeeDashboardProvider.overrideWith((ref) async => const EmployeeDashboard(
            employee: EmployeeInfo(id: 1, name: 'Ahmed Employee', pickupLocation: 'Abbas El Akkad St', companyName: 'EVA Dev Company'),
            upcomingTrips: [],
            unreadNotifications: 3,
          )),
    ]);
    addTearDown(c.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(container: c, child: const EvaApp()));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('login-email')), 'employee@eva-dev.test');
    await tester.enterText(find.byKey(const Key('login-password')), 'Secret#2026');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();
    expect(find.text('No upcoming transport assigned.'), findsOneWidget);
    expect(find.textContaining('EVA Dev Company'), findsWidgets);
    final late = tester.widget<ButtonStyleButton>(find.byKey(const Key('qm-qm.late')));
    expect(late.onPressed, isNull);
    expect(find.byType(StateView), findsNothing);
  });
}
