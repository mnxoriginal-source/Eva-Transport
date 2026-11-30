import 'dart:async';

import 'package:dio/dio.dart';
import 'package:eva_mobile/app/app.dart';
import 'package:eva_mobile/core/auth/token_storage.dart';
import 'package:eva_mobile/core/i18n/i18n.dart';
import 'package:eva_mobile/core/location/gps_platform.dart';
import 'package:eva_mobile/core/location/location_sharing.dart';
import 'package:eva_mobile/core/models/models.dart';
import 'package:eva_mobile/core/network/api_client.dart';
import 'package:eva_mobile/features/bus_driver/data/bus_driver_repository.dart';
import 'package:eva_mobile/features/bus_driver/presentation/bus_driver_widgets.dart';
import 'package:eva_mobile/features/employee/data/employee_repository.dart';
import 'package:eva_mobile/features/notifications/data/notifications_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'helpers.dart';

Map<String, dynamic> worker(int id, int order, String status) => {
      'employeeId': id, 'name': 'Worker $id', 'phone': '010$id', 'pickupLocation': 'Stop $id', 'pickupLatitude': 30.0 + id / 100,
      'pickupLongitude': 31.3, 'pickupStatus': status, 'pickupOrder': order,
    };

BusTrip busTrip({String status = 'InProgress', List<Map<String, dynamic>>? workers}) => BusTrip.fromJson({
      'id': 6, 'startTime': '2026-11-29T05:00:00Z', 'endTime': '2026-11-29T06:15:00Z', 'status': status, 'routeName': 'Morning shift',
      'busId': 3, 'busPlateNumber': 'DEV-BUS-1', 'employeeCount': 3,
      'employees': workers ?? [worker(1, 0, 'Absent'), worker(2, 1, 'PickedUp'), worker(3, 2, 'Waiting')],
    });

TripEta driverEta({String status = 'Ok', int? next = 3, int? seconds = 240}) => TripEta.fromJson({
      'tripId': 6, 'busId': 3, 'status': status, 'tripStatus': 'InProgress', 'nextStopEmployeeId': next,
      'stops': [{'employeeId': 3, 'name': 'Worker 3', 'pickupLocation': 'Stop 3', 'pickupStatus': 'Waiting', 'order': 2, 'distanceMeters': 1800.0, 'etaSeconds': seconds}],
    });

/// Scripted phone GPS: permission answers, a controllable stream of fixes and service bookkeeping.
class FakeGps implements GpsPlatform {
  GpsPermission permission = GpsPermission.denied;
  GpsPermission answer = GpsPermission.granted;
  bool enabled = true;
  int requests = 0, starts = 0, stops = 0;
  String? title;
  VoidCallback? onStop;
  final fixes = StreamController<GpsFix>.broadcast();

  @override
  Future<bool> serviceEnabled() async => enabled;
  @override
  Future<GpsPermission> checkPermission() async => permission;
  @override
  Future<GpsPermission> requestPermission() async {
    requests++;
    return permission = answer;
  }

  @override
  Stream<GpsFix> positions() => fixes.stream;
  @override
  Future<void> openAppSettings() async {}
  @override
  Future<void> openLocationSettings() async {}
  @override
  Future<void> startService({required String title, required String text, required String stopLabel}) async {
    starts++;
    this.title = title;
  }

  @override
  Future<void> stopService() async => stops++;
  @override
  void listenForStop(VoidCallback onStop) => this.onStop = onStop;

  void emit(double lat) => fixes.add(GpsFix(latitude: lat, longitude: 31.3, speedKmh: 30, time: DateTime.now().toUtc()));
}

/// Dio that records the requests and answers 200 {} without a network.
Dio recordingDio(List<RequestOptions> sent) {
  final dio = Dio(BaseOptions(baseUrl: 'http://test'));
  dio.interceptors.add(InterceptorsWrapper(onRequest: (o, h) {
    sent.add(o);
    h.resolve(Response(requestOptions: o, statusCode: 200, data: <String, dynamic>{}));
  }));
  return dio;
}

class FakeBusRepo implements BusDriverRepository {
  final calls = <String>[];
  @override
  Ref get ref => throw UnimplementedError();
  @override
  Future<BusTrip> setStatus(int tripId, String status, {String? note}) async {
    calls.add('status $tripId $status ${note ?? ''}'.trim());
    return busTrip(status: status);
  }

  @override
  Future<BusTrip> setPickup(int tripId, int employeeId, String status) async {
    calls.add('pickup $tripId $employeeId $status');
    return busTrip();
  }

  @override
  Future<void> reportBreakdown(BusTrip trip, {required String title, required String description, required String delayNote}) async => calls.add('breakdown');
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

  group('Trip helpers', () {
    test('pickup counts and progress', () {
      final c = PickupCounts.of(busTrip());
      expect((c.total, c.pickedUp, c.absent, c.waiting, c.done), (3, 1, 1, 1, 2));
      expect(c.progress, closeTo(0.667, 0.001));
      expect(PickupCounts.of(null).progress, 0);
    });
    test('next-stop line follows the web NextStopEta rules', () {
      expect(nextStopText(en, driverEta())!.$1, 'Next stop: Worker 3 · Stop 3 · ~4 min');
      expect(nextStopText(en, driverEta(status: 'WaitingForGps'))!.$1, 'Next stop: Worker 3 · Stop 3 · Waiting for GPS');
      // No next stop from the server (stale GPS) but a worker still waits → name that worker, not "all done".
      expect(nextStopText(en, driverEta(next: null, status: 'WaitingForGps'))!.$1, 'Next stop: Worker 3 · Stop 3 · Waiting for GPS');
      final done = TripEta.fromJson({'tripId': 6, 'busId': 3, 'status': 'Ok', 'tripStatus': 'InProgress', 'stops': [
        {'employeeId': 3, 'name': 'Worker 3', 'pickupLocation': 'Stop 3', 'pickupStatus': 'PickedUp', 'order': 2},
      ]});
      expect(nextStopText(en, done)!.$1, 'All pickups done – drive to the destination');
      expect(nextStopText(en, driverEta(status: 'NotRunning')), isNull);
      expect(nextStopText(ar, driverEta())!.$1, contains('Worker 3'));
    });
    test('delay note sent to the API', () {
      expect(const DelayChoice('bus.traffic', 10, ' Accident on Salah Salem ').statusNote(en), 'Heavy Traffic · +10 min · Accident on Salah Salem');
      expect(const DelayChoice('bus.blocked', null, '').statusNote(en), 'Road Blocked');
      expect(DelayChoice('bus.delayed', 5, 'x' * 400).statusNote(en).length, 300);
    });
    test('bus-driver dashboard JSON', () {
      final d = BusDriverDashboard.fromJson({
        'driver': {'id': 1, 'name': 'Hassan', 'phone': '0101'},
        'buses': [{'id': 3, 'vehicleType': 'Bus', 'plateNumber': 'DEV-BUS-1', 'capacity': 30}],
        'currentTrip': null, 'upcomingTrips': [], 'recentTrips': [],
      });
      expect((d.driver!.name, d.buses.single.plateNumber, d.currentTrip), ('Hassan', 'DEV-BUS-1', null));
    });
  });

  group('Location sharing', () {
    late FakeGps gps;
    late List<RequestOptions> sent;
    late ProviderContainer c;
    const texts = SharingTexts(title: 'Sharing location · Bus DEV-BUS-1', text: 't', stop: 'Stop sharing');

    setUp(() async {
      gps = FakeGps();
      sent = [];
      c = await makeContainer(api: FakeAuthApi(), storage: MemoryTokenStorage(), extra: [
        gpsPlatformProvider.overrideWithValue(gps),
        apiClientProvider.overrideWithValue(recordingDio(sent)),
      ]);
    });
    tearDown(() => c.dispose());

    test('asks for permission, starts the service, posts at most one fix per 10 s and remembers the vehicle', () async {
      final ctrl = c.read(locationSharingProvider.notifier);
      expect(await ctrl.start('Bus', 3, texts), SharingStartResult.started);
      expect((gps.requests, gps.starts, gps.title), (1, 1, 'Sharing location · Bus DEV-BUS-1'));
      gps.emit(30.01);
      gps.emit(30.02); // within 10 s → skipped
      gps.emit(30.03);
      // Wait for the (async) post of the first fix; the other two are skipped synchronously by the 10 s limit.
      for (var i = 0; i < 200 && c.read(locationSharingProvider).sent == 0; i++) {
        await Future<void>.delayed(const Duration(milliseconds: 10));
      }
      expect(sent.length, 1);
      expect(sent.single.path, '/api/locations');
      expect((sent.single.data as Map)['vehicleId'], 3);
      expect((sent.single.data as Map)['latitude'], 30.01);
      final s = c.read(locationSharingProvider);
      expect((s.status, s.sent, s.lastPoint?.latitude), (SharingStatus.on, 1, 30.01));
      expect(ctrl.remembered, ('Bus', 3));
    });

    test('the notification "Stop sharing" button stops everything', () async {
      final ctrl = c.read(locationSharingProvider.notifier);
      await ctrl.start('Bus', 3, texts);
      gps.onStop!();
      await Future<void>.delayed(Duration.zero);
      expect(c.read(locationSharingProvider).active, isFalse);
      expect(gps.stops, 1);
      expect(ctrl.remembered, isNull);
      gps.emit(30.5);
      await Future<void>.delayed(const Duration(milliseconds: 20));
      expect(sent, isEmpty);
    });

    test('blocked permission or GPS switched off → nothing starts', () async {
      final ctrl = c.read(locationSharingProvider.notifier);
      gps.answer = GpsPermission.deniedForever;
      expect(await ctrl.start('Bus', 3, texts), SharingStartResult.deniedForever);
      gps.enabled = false;
      expect(await ctrl.start('Bus', 3, texts), SharingStartResult.serviceOff);
      expect(gps.starts, 0);
      expect(c.read(locationSharingProvider).active, isFalse);
    });
  });

  testWidgets('bus driver home: running trip, next stop, pickup ✓ and finish', (tester) async {
    tester.view.physicalSize = const Size(1080, 2340);
    tester.view.devicePixelRatio = 2.75;
    addTearDown(tester.view.reset);
    final api = FakeAuthApi()..role = 'BusDriver';
    final repo = FakeBusRepo();
    final gps = FakeGps();
    final c = await makeContainer(api: api, storage: MemoryTokenStorage(), texts: texts, extra: [
      busDriverDashboardProvider.overrideWith((ref) async => BusDriverDashboard(
            driver: const DriverInfo(1, 'Hassan', '0101'),
            buses: const [Vehicle(3, 'Bus', 'DEV-BUS-1', 30, null)],
            currentTrip: busTrip(),
            upcomingTrips: const [],
          )),
      tripEtaProvider.overrideWith((ref, id) async => driverEta()),
      unreadNotificationsProvider.overrideWith((ref) async => 2),
      busDriverRepositoryProvider.overrideWithValue(repo),
      gpsPlatformProvider.overrideWithValue(gps),
    ]);
    addTearDown(c.dispose);
    await tester.pumpWidget(UncontrolledProviderScope(container: c, child: const EvaApp()));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('login-email')), 'busdriver@eva-dev.test');
    await tester.enterText(find.byKey(const Key('login-password')), 'Secret#2026');
    await tester.tap(find.byKey(const Key('login-submit')));
    await tester.pumpAndSettle();

    expect(find.text('Morning shift'), findsWidgets);
    expect(find.text('2 / 3 · Stops remaining: 1'), findsOneWidget);
    expect(find.text('Next stop: Worker 3 · Stop 3 · ~4 min'), findsOneWidget);
    expect(find.text('Location sharing is off'), findsOneWidget);

    await tester.ensureVisible(find.byKey(const Key('pick-3')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('pick-3')));
    await tester.pumpAndSettle();
    expect(repo.calls, ['pickup 6 3 PickedUp']);

    await tester.ensureVisible(find.byKey(const Key('trip-finish')));
    await tester.tap(find.byKey(const Key('trip-finish')));
    await tester.pumpAndSettle();
    expect(find.text('1 worker(s) are still marked as waiting.'), findsOneWidget);
    await tester.tap(find.byKey(const Key('finish-confirm')));
    await tester.pumpAndSettle();
    expect(repo.calls.last, 'status 6 Completed');
    expect(find.text('Trip completed. Location sharing stopped.'), findsOneWidget);
  });
}
