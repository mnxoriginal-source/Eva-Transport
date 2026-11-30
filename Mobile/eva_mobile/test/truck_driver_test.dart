import 'package:eva_mobile/app/app.dart';
import 'package:eva_mobile/core/auth/token_storage.dart';
import 'package:eva_mobile/core/i18n/i18n.dart';
import 'package:eva_mobile/core/location/gps_platform.dart';
import 'package:eva_mobile/core/models/models.dart';
import 'package:eva_mobile/features/notifications/data/notifications_repository.dart';
import 'package:eva_mobile/features/truck_driver/data/truck_driver_repository.dart';
import 'package:eva_mobile/features/truck_driver/presentation/truck_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'bus_driver_test.dart' show FakeGps;
import 'helpers.dart';

TruckTrip delivery(int id, String status, {String start = '2026-11-30T06:30:00Z'}) => TruckTrip.fromJson({
      'id': id, 'reference': 'DL-204$id', 'startTime': start, 'endTime': '2026-11-30T09:10:00Z', 'status': status,
      'cargoDescription': 'Ceramic tiles · 120 boxes', 'truckId': 1, 'truckPlateNumber': 'DEV-TRK-1',
      'origin': {'latitude': 30.0, 'longitude': 31.2, 'name': '6th of October factory'},
      'destination': {'latitude': 30.1, 'longitude': 31.4, 'name': 'Ring Road warehouse'},
    });

class FakeTruckRepo implements TruckDriverRepository {
  final calls = <String>[];
  @override
  Ref get ref => throw UnimplementedError();
  @override
  Future<TruckTrip> setStatus(int tripId, String status, {String? note}) async {
    calls.add('status $tripId $status ${note ?? ''}'.trim());
    return delivery(tripId, status);
  }

  @override
  Future<void> reportBreakdown(TruckTrip trip, {required String title, required String description, required String delayNote}) async => calls.add('breakdown');
}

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

  group('Truck helpers', () {
    test('the home shows the running delivery, else the next unfinished one', () {
      final d = TruckDriverDashboard(trucks: const [], todayTrips: [delivery(1, 'Completed'), delivery(2, 'Scheduled')], upcomingTrips: [delivery(3, 'Scheduled')]);
      expect(currentDelivery(d)!.id, 2);
      final running = TruckDriverDashboard(trucks: const [], currentTrip: delivery(5, 'Delayed'), todayTrips: [delivery(2, 'Scheduled')], upcomingTrips: const []);
      expect(currentDelivery(running)!.id, 5);
      expect(driverTruck(running)!.plateNumber, 'DEV-TRK-1');
      expect(currentDelivery(const TruckDriverDashboard(trucks: [], todayTrips: [], upcomingTrips: [])), isNull);
    });
    test('truck wording and titles', () {
      expect(truckStatusLabel(en, 'InProgress'), 'On the road');
      expect(truckStatusLabel(en, 'Completed'), 'Delivered');
      expect(truckStatusLabel(en, 'Scheduled'), 'Scheduled');
      expect(truckStatusLabel(ar, 'InProgress'), 'في الطريق');
      expect(deliveryTitle(delivery(1, 'Scheduled')), '6th of October factory → Ring Road warehouse');
    });
    test('truck-driver dashboard JSON', () {
      final d = TruckDriverDashboard.fromJson({
        'driver': {'id': 2, 'name': 'Karim', 'phone': '0102'},
        'trucks': [{'id': 1, 'vehicleType': 'Truck', 'plateNumber': 'DEV-TRK-1', 'capacity': 10}],
        'currentTrip': null, 'todayTrips': [], 'upcomingTrips': [], 'completedToday': 1, 'plannedDistanceKmToday': 42.5,
      });
      expect((d.driver!.name, d.trucks.single.vehicleType, d.completedToday, d.plannedDistanceKmToday), ('Karim', 'Truck', 1, 42.5));
    });
  });

  testWidgets('truck driver home: current delivery, start, delivered', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);
    final api = FakeAuthApi()..role = 'TruckDriver';
    final repo = FakeTruckRepo();
    final gps = FakeGps()..permission = GpsPermission.granted; // already allowed → no explanation sheet
    var status = 'Scheduled';
    final c = await makeContainer(api: api, storage: MemoryTokenStorage(), texts: texts, extra: [
      truckDriverDashboardProvider.overrideWith((ref) async => TruckDriverDashboard(
            driver: const DriverInfo(2, 'Karim', '0102'),
            trucks: const [Vehicle(1, 'Truck', 'DEV-TRK-1', 10, null)],
            currentTrip: status == 'Scheduled' ? null : delivery(4, status),
            todayTrips: [delivery(4, status), delivery(1, 'Completed')],
            upcomingTrips: const [],
            completedToday: 1,
          )),
      unreadNotificationsProvider.overrideWith((ref) async => 0),
      truckDriverRepositoryProvider.overrideWithValue(repo),
      gpsPlatformProvider.overrideWithValue(gps),
    ]);
    addTearDown(c.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(container: c, child: const EvaApp()));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('login-email')), 'truckdriver@eva-dev.test');
    await tester.enterText(find.byKey(const Key('login-password')), 'Secret#2026');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();

    expect(find.text('NEXT DELIVERY'), findsOneWidget);
    expect(find.text('Ring Road warehouse'), findsOneWidget);
    expect(find.text('Ceramic tiles · 120 boxes · DL-2044'), findsOneWidget);
    expect(find.text('Truck Driver · Truck DEV-TRK-1'), findsOneWidget);

    status = 'InProgress';
    await tester.tap(find.byKey(const Key('truck-start')));
    await tester.pumpAndSettle();
    expect(repo.calls, ['status 4 InProgress']);
    // Starting the delivery switches location sharing on for the truck.
    expect((gps.starts, gps.title), (1, 'Sharing location · Truck DEV-TRK-1'));
    expect(find.text('Sharing location'), findsOneWidget);
    tester.state<ScaffoldMessengerState>(find.byType(ScaffoldMessenger).first).clearSnackBars(); // "Status updated" covers the buttons
    await tester.pumpAndSettle();
    expect(find.text('CURRENT DELIVERY'), findsOneWidget);
    expect(find.text('On the road'), findsWidgets);

    await tester.ensureVisible(find.byKey(const Key('truck-delivered')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('truck-delivered')));
    await tester.pumpAndSettle();
    expect(find.text('Mark DL-2044 as delivered?'), findsOneWidget);
    status = 'Completed';
    await tester.tap(find.byKey(const Key('delivered-confirm')));
    await tester.pumpAndSettle();
    expect(repo.calls.last, 'status 4 Completed');
    expect(find.text('Delivery completed.'), findsOneWidget);
  });
}
