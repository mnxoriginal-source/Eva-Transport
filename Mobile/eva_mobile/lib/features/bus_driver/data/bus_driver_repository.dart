import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/models.dart';
import '../../../core/network/api_client.dart';
import '../../reports/data/reports_repository.dart';

/// Report types a bus driver may create (web: ReportForm defaultType "BusMaintenance").
const busDriverReportTypes = ['BusMaintenance', 'VehicleBreakdown', 'Accident', 'Incident', 'Operational'];

/// GET /api/dashboard/bus-driver – the driver, their buses, the current trip (with the pickup list) and upcoming trips.
final busDriverDashboardProvider = FutureProvider.autoDispose<BusDriverDashboard>((ref) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/dashboard/bus-driver'));
  return BusDriverDashboard.fromJson(res.data!);
});

/// Trip actions of the bus driver (same calls as the web BusDriverDashboard).
class BusDriverRepository {
  BusDriverRepository(this.ref);
  final Ref ref;

  /// PATCH /api/bus-trips/{id}/status – Scheduled → InProgress → Delayed ⇄ InProgress → Completed.
  Future<BusTrip> setStatus(int tripId, String status, {String? note}) async {
    final dio = ref.read(apiClientProvider);
    final res = await apiCall(() => dio.patch<Map<String, dynamic>>('/api/bus-trips/$tripId/status', data: {'status': status, 'note': note}));
    return BusTrip.fromJson(res.data!);
  }

  /// PATCH /api/bus-trips/{id}/employees/{employeeId}/pickup – PickedUp / Absent / DroppedOff.
  Future<BusTrip> setPickup(int tripId, int employeeId, String status) async {
    final dio = ref.read(apiClientProvider);
    final res = await apiCall(() => dio.patch<Map<String, dynamic>>('/api/bus-trips/$tripId/employees/$employeeId/pickup', data: {'status': status}));
    return BusTrip.fromJson(res.data!);
  }

  /// Breakdown: a critical VehicleBreakdown report for the bus, then the trip is marked Delayed (web: breakdown mutation).
  Future<void> reportBreakdown(BusTrip trip, {required String title, required String description, required String delayNote}) async {
    await ref.read(reportsRepositoryProvider).create(
          type: 'VehicleBreakdown',
          title: title,
          description: description,
          priority: 'Critical',
          busId: trip.busId,
          busTripId: trip.id,
          attachments: const [],
        );
    if (trip.status != 'Scheduled') await setStatus(trip.id, 'Delayed', note: delayNote);
  }
}

final busDriverRepositoryProvider = Provider<BusDriverRepository>(BusDriverRepository.new);

/// Pickup-list counts of a trip.
class PickupCounts {
  const PickupCounts(this.total, this.pickedUp, this.absent, this.waiting);
  final int total, pickedUp, absent, waiting;
  int get done => total - waiting;
  double get progress => total == 0 ? 0 : done / total;

  factory PickupCounts.of(BusTrip? trip) {
    final list = trip?.employees ?? const <TripEmployee>[];
    int count(bool Function(String) f) => list.where((e) => f(e.pickupStatus)).length;
    return PickupCounts(list.length, count((s) => s == 'PickedUp' || s == 'DroppedOff'), count((s) => s == 'Absent'), count((s) => s == 'Waiting'));
  }
}

bool isRunning(BusTrip? trip) => trip?.status == 'InProgress' || trip?.status == 'Delayed';
