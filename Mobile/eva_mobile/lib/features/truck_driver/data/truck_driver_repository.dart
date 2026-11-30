import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/models.dart';
import '../../../core/network/api_client.dart';
import '../../reports/data/reports_repository.dart';

/// Report types a truck driver may create (web: ReportForm defaultType "TruckMaintenance").
const truckDriverReportTypes = ['TruckMaintenance', 'VehicleBreakdown', 'Accident', 'Incident', 'Operational'];

/// GET /api/dashboard/truck-driver – the driver, their trucks, the current delivery, today's and upcoming deliveries.
final truckDriverDashboardProvider = FutureProvider.autoDispose<TruckDriverDashboard>((ref) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/dashboard/truck-driver'));
  return TruckDriverDashboard.fromJson(res.data!);
});

/// GET /api/truck-trips/{id} – one delivery (detail screen).
final truckTripProvider = FutureProvider.autoDispose.family<TruckTrip, int>((ref, id) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/truck-trips/$id'));
  return TruckTrip.fromJson(res.data!);
});

/// Finished deliveries ("Done" tab): GET /api/truck-trips?status=Completed, newest first.
final doneDeliveriesProvider = FutureProvider.autoDispose<List<TruckTrip>>((ref) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/truck-trips', queryParameters: {'status': 'Completed', 'pageSize': 30}));
  final page = PagedResult.fromJson(res.data!, TruckTrip.fromJson);
  return [...page.items]..sort((a, b) => b.startTime.compareTo(a.startTime));
});

class TruckDriverRepository {
  TruckDriverRepository(this.ref);
  final Ref ref;

  /// PATCH /api/truck-trips/{id}/status – Scheduled → InProgress → Delayed ⇄ InProgress → Completed.
  Future<TruckTrip> setStatus(int tripId, String status, {String? note}) async {
    final dio = ref.read(apiClientProvider);
    final res = await apiCall(() => dio.patch<Map<String, dynamic>>('/api/truck-trips/$tripId/status', data: {'status': status, 'note': note}));
    return TruckTrip.fromJson(res.data!);
  }

  /// Breakdown: a critical VehicleBreakdown report for the truck, then the delivery is marked Delayed (if started).
  Future<void> reportBreakdown(TruckTrip trip, {required String title, required String description, required String delayNote}) async {
    await ref.read(reportsRepositoryProvider).create(
          type: 'VehicleBreakdown',
          title: title,
          description: description,
          priority: 'Critical',
          truckId: trip.truckId,
          truckTripId: trip.id,
        );
    if (trip.status != 'Scheduled') await setStatus(trip.id, 'Delayed', note: delayNote);
  }
}

final truckDriverRepositoryProvider = Provider<TruckDriverRepository>(TruckDriverRepository.new);

/// The delivery the home screen shows: the running one, else the next one not finished (web: `next`).
TruckTrip? currentDelivery(TruckDriverDashboard d) =>
    d.currentTrip ?? [...d.todayTrips, ...d.upcomingTrips].where((t) => !t.done).firstOrNull;

/// The truck the driver shares the location of.
Vehicle? driverTruck(TruckDriverDashboard d) {
  final trip = currentDelivery(d);
  if (trip == null) return d.trucks.firstOrNull;
  return d.trucks.where((t) => t.id == trip.truckId).firstOrNull ?? Vehicle(trip.truckId, 'Truck', trip.truckPlateNumber, 0, null);
}
