import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/models.dart';
import '../../../core/network/api_client.dart';

/// GET /api/dashboard/employee – the employee, their next trip (with pickup status and bus position) and unread count.
final employeeDashboardProvider = FutureProvider.autoDispose<EmployeeDashboard>((ref) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/dashboard/employee'));
  return EmployeeDashboard.fromJson(res.data!);
});

/// GET /api/bus-trips/{id}/eta – live ETA (employees only get their own stop).
final tripEtaProvider = FutureProvider.autoDispose.family<TripEta, int>((ref, tripId) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/bus-trips/$tripId/eta'));
  return TripEta.fromJson(res.data!);
});

/// GET /api/locations/map – vehicles, pickups and routes visible to the caller.
final mapDataProvider = FutureProvider.autoDispose<MapData>((ref) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/locations/map'));
  return MapData.fromJson(res.data!);
});
