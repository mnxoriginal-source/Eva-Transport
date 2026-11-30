import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/models.dart';
import '../../../core/network/api_client.dart';
import '../../../core/realtime/realtime.dart';

DateTime? _date(Object? v) => v == null ? null : DateTime.parse(v as String).toUtc();
double? _num(Object? v) => (v as num?)?.toDouble();

class DailyTripStat {
  const DailyTripStat(this.date, this.scheduled, this.completed, this.onTime);
  final DateTime date;
  final int scheduled, completed, onTime;
}

/// GET /api/dashboard/manager.
class ManagerDashboard {
  const ManagerDashboard({
    required this.totalEmployees,
    required this.activeEmployees,
    required this.activeBuses,
    required this.totalBuses,
    required this.activeTrucks,
    required this.totalTrucks,
    required this.busDrivers,
    required this.truckDrivers,
    required this.openReports,
    required this.openMaintenance,
    required this.tripsToday,
    required this.tripsInProgress,
    required this.totalUsers,
    required this.companies,
    this.onTimeRatePercent,
    this.averageTripMinutes,
    required this.last7Days,
    required this.vehiclesReportingLocation,
  });
  final int totalEmployees, activeEmployees, activeBuses, totalBuses, activeTrucks, totalTrucks, busDrivers, truckDrivers;
  final int openReports, openMaintenance, tripsToday, tripsInProgress, totalUsers, companies, vehiclesReportingLocation;
  final double? onTimeRatePercent, averageTripMinutes;
  final List<DailyTripStat> last7Days;

  factory ManagerDashboard.fromJson(Map<String, dynamic> j) {
    int i(String k) => (j[k] as num?)?.toInt() ?? 0;
    return ManagerDashboard(
      totalEmployees: i('totalEmployees'),
      activeEmployees: i('activeEmployees'),
      activeBuses: i('activeBuses'),
      totalBuses: i('totalBuses'),
      activeTrucks: i('activeTrucks'),
      totalTrucks: i('totalTrucks'),
      busDrivers: i('busDrivers'),
      truckDrivers: i('truckDrivers'),
      openReports: i('openReports'),
      openMaintenance: i('openMaintenance'),
      tripsToday: i('tripsToday'),
      tripsInProgress: i('tripsInProgress'),
      totalUsers: i('totalUsers'),
      companies: i('companies'),
      onTimeRatePercent: _num(j['onTimeRatePercent']),
      averageTripMinutes: _num(j['averageTripMinutes']),
      vehiclesReportingLocation: i('vehiclesReportingLocation'),
      last7Days: (j['last7Days'] as List? ?? const [])
          .map((e) => e as Map<String, dynamic>)
          .map((d) => DailyTripStat(DateTime.parse(d['date'] as String), d['scheduled'] as int? ?? 0, d['completed'] as int? ?? 0, d['onTime'] as int? ?? 0))
          .toList(),
    );
  }
}

/// A row of GET /api/users (UserDto).
class UserRow {
  const UserRow({required this.id, required this.fullName, required this.email, required this.role, required this.isActive, this.companyName, this.lastLoginAt, required this.mustChangePassword});
  final String id, fullName, email, role;
  final bool isActive, mustChangePassword;
  final String? companyName;
  final DateTime? lastLoginAt;
  factory UserRow.fromJson(Map<String, dynamic> j) => UserRow(
        id: j['id'] as String,
        fullName: j['fullName'] as String? ?? '',
        email: j['email'] as String? ?? '',
        role: j['role'] as String? ?? '',
        isActive: j['isActive'] as bool? ?? true,
        mustChangePassword: j['mustChangePassword'] as bool? ?? false,
        companyName: j['companyName'] as String?,
        lastLoginAt: _date(j['lastLoginAt']),
      );
}

class CompanyRow {
  const CompanyRow(this.id, this.name, this.address, this.phone, this.isActive, this.employeeCount, this.busCount, this.truckCount);
  final int id, employeeCount, busCount, truckCount;
  final String name, address, phone;
  final bool isActive;
  factory CompanyRow.fromJson(Map<String, dynamic> j) => CompanyRow(j['id'] as int, j['name'] as String? ?? '', j['address'] as String? ?? '',
      j['phone'] as String? ?? '', j['isActive'] as bool? ?? true, j['employeeCount'] as int? ?? 0, j['busCount'] as int? ?? 0, j['truckCount'] as int? ?? 0);
}

class EmployeeRow {
  const EmployeeRow(this.id, this.name, this.phone, this.department, this.pickupLocation, this.companyName, this.isActive, this.hasAccount);
  final int id;
  final String name, phone, pickupLocation;
  final String? department, companyName;
  final bool isActive, hasAccount;
  factory EmployeeRow.fromJson(Map<String, dynamic> j) => EmployeeRow(j['id'] as int, j['name'] as String? ?? '', j['phone'] as String? ?? '',
      j['department'] as String?, j['pickupLocation'] as String? ?? '', j['companyName'] as String?, j['isActive'] as bool? ?? true, j['hasAccount'] as bool? ?? false);
}

/// A row of GET /api/buses or /api/trucks (VehicleDto).
class FleetVehicle {
  const FleetVehicle(this.id, this.vehicleType, this.plateNumber, this.capacity, this.model, this.isActive, this.drivers, this.lastLocationAt, this.currentTripStatus);
  final int id, capacity;
  final String vehicleType, plateNumber;
  final String? model, currentTripStatus;
  final bool isActive;
  final List<(int id, String name)> drivers;
  List<String> get driverNames => [for (final d in drivers) d.$2];
  final DateTime? lastLocationAt;
  factory FleetVehicle.fromJson(Map<String, dynamic> j) => FleetVehicle(
        j['id'] as int,
        j['vehicleType'] as String? ?? 'Bus',
        j['plateNumber'] as String? ?? '',
        j['capacity'] as int? ?? 0,
        j['model'] as String?,
        j['isActive'] as bool? ?? true,
        (j['drivers'] as List? ?? const []).map((d) => d as Map<String, dynamic>).map((d) => (d['id'] as int, d['name'] as String? ?? '')).toList(),
        _date(j['lastLocationAt']),
        j['currentTripStatus'] as String?,
      );
}

/// A row of GET /api/bus-drivers or /api/truck-drivers (DriverDto).
class DriverRow {
  const DriverRow(this.id, this.name, this.type, this.licenseNumber, this.phone, this.isActive, this.vehicles, this.hasAccount, this.userId);
  final int id;
  final String name, type, licenseNumber, phone;
  final bool isActive, hasAccount;
  final List<String> vehicles;
  final String? userId;
  factory DriverRow.fromJson(Map<String, dynamic> j) => DriverRow(
        j['id'] as int,
        j['name'] as String? ?? '',
        j['type'] as String? ?? '',
        j['licenseNumber'] as String? ?? '',
        j['phone'] as String? ?? '',
        j['isActive'] as bool? ?? true,
        (j['vehicles'] as List? ?? const []).map((v) => (v as Map<String, dynamic>)['plateNumber'] as String? ?? '').toList(),
        j['hasAccount'] as bool? ?? false,
        j['userId'] as String?,
      );
}

class MaintenanceRow {
  const MaintenanceRow(this.id, this.vehicleType, this.plateNumber, this.issue, this.requestDate, this.status, this.priority, this.createdByName);
  final int id;
  final String vehicleType, plateNumber, status, priority;
  final String? issue, createdByName;
  final DateTime requestDate;
  factory MaintenanceRow.fromJson(Map<String, dynamic> j) => MaintenanceRow(j['id'] as int, j['vehicleType'] as String? ?? 'Bus', j['plateNumber'] as String? ?? '',
      j['issueDescription'] as String?, _date(j['requestDate'])!, j['status'] as String? ?? 'Pending', j['priority'] as String? ?? 'Medium', j['createdByName'] as String?);
}

/// GET /api/reports/stats.
class ReportStats {
  const ReportStats(this.total, this.open, this.inProgress, this.resolved, this.byType, this.averageResolutionHours);
  final int total, open, inProgress, resolved;
  final Map<String, int> byType;
  final double? averageResolutionHours;
  factory ReportStats.fromJson(Map<String, dynamic> j) => ReportStats(
        j['total'] as int? ?? 0,
        j['open'] as int? ?? 0,
        j['inProgress'] as int? ?? 0,
        j['resolved'] as int? ?? 0,
        (j['byType'] as Map? ?? const {}).map((k, v) => MapEntry(k as String, (v as num).toInt())),
        _num(j['averageResolutionHours']),
      );
}

/// GET /api/dashboard/system-status.
class SystemStatus {
  const SystemStatus(this.emailProvider, this.emailConfigured, this.geocodingProvider, this.environment, this.serverTimeUtc, this.databaseName, this.isDevDatabase);
  final String emailProvider, geocodingProvider, environment, databaseName;
  final bool emailConfigured, isDevDatabase;
  final DateTime serverTimeUtc;
  factory SystemStatus.fromJson(Map<String, dynamic> j) => SystemStatus(j['emailProvider'] as String? ?? '', j['emailConfigured'] as bool? ?? false,
      j['geocodingProvider'] as String? ?? '', j['environment'] as String? ?? '', _date(j['serverTimeUtc'])!, j['databaseName'] as String? ?? '', j['isDevDatabase'] as bool? ?? false);
}

/// One searchable admin list: endpoint + search + filters as "key=value&key=value".
/// (A String, not a Map: provider keys must compare by value, and Maps compare by identity – a new Map on every
/// build would create a new provider and reload forever.)
typedef ListQuery = ({String path, String search, String filters});

/// Builds the filters string (null values are left out; keys sorted so equal filters give equal strings).
String filtersOf(Map<String, String?> m) =>
    (m.entries.where((e) => e.value != null).map((e) => '${e.key}=${Uri.encodeQueryComponent(e.value!)}').toList()..sort()).join('&');

Future<PagedResult<T>> _page<T>(Ref ref, ListQuery q, T Function(Map<String, dynamic>) parse) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>(q.path, queryParameters: {
        'pageSize': 100,
        if (q.search.trim().isNotEmpty) 'search': q.search.trim(),
        ...Uri.splitQueryString(q.filters),
      }));
  return PagedResult.fromJson(res.data!, parse);
}

final managerDashboardProvider = FutureProvider.autoDispose<ManagerDashboard>((ref) async {
  // Live: refresh when a notification (trip status, new report …) arrives.
  final sub = ref.watch(realtimeProvider).on('notification').listen((_) => ref.invalidateSelf());
  ref.onDispose(sub.cancel);
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/dashboard/manager'));
  return ManagerDashboard.fromJson(res.data!);
});

final reportStatsProvider = FutureProvider.autoDispose<ReportStats>((ref) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/reports/stats'));
  return ReportStats.fromJson(res.data!);
});

final systemStatusProvider = FutureProvider.autoDispose<SystemStatus>((ref) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/dashboard/system-status'));
  return SystemStatus.fromJson(res.data!);
});

final usersProvider = FutureProvider.autoDispose.family<PagedResult<UserRow>, ListQuery>((ref, q) => _page(ref, q, UserRow.fromJson));
final companiesProvider = FutureProvider.autoDispose.family<PagedResult<CompanyRow>, ListQuery>((ref, q) => _page(ref, q, CompanyRow.fromJson));
final employeesProvider = FutureProvider.autoDispose.family<PagedResult<EmployeeRow>, ListQuery>((ref, q) => _page(ref, q, EmployeeRow.fromJson));
final fleetProvider = FutureProvider.autoDispose.family<PagedResult<FleetVehicle>, ListQuery>((ref, q) => _page(ref, q, FleetVehicle.fromJson));
final driversProvider = FutureProvider.autoDispose.family<PagedResult<DriverRow>, ListQuery>((ref, q) => _page(ref, q, DriverRow.fromJson));
final maintenanceProvider = FutureProvider.autoDispose.family<PagedResult<MaintenanceRow>, ListQuery>((ref, q) => _page(ref, q, MaintenanceRow.fromJson));
final adminReportsProvider = FutureProvider.autoDispose.family<PagedResult<Report>, ListQuery>((ref, q) {
  final sub = ref.watch(realtimeProvider).on('notification').listen((_) => ref.invalidateSelf());
  ref.onDispose(sub.cancel);
  return _page(ref, q, Report.fromJson);
});
final busTripsProvider = FutureProvider.autoDispose.family<PagedResult<BusTrip>, ListQuery>((ref, q) => _page(ref, q, BusTrip.fromJson));
final truckTripsProvider = FutureProvider.autoDispose.family<PagedResult<TruckTrip>, ListQuery>((ref, q) => _page(ref, q, TruckTrip.fromJson));

/// Administrators (for "Assigned to").
final adminUsersProvider = FutureProvider.autoDispose<List<UserRow>>((ref) async =>
    (await _page(ref, (path: '/api/users', search: '', filters: 'isActive=true&role=Admin'), UserRow.fromJson)).items);

class AdminRepository {
  AdminRepository(this.ref);
  final Ref ref;
  Dio get _dio => ref.read(apiClientProvider);

  /// POST /api/users – creates the login and, for non-admins, the employee / driver record.
  Future<void> createAccount(Map<String, Object?> body) => apiCall(() => _dio.post<Map<String, dynamic>>('/api/users', data: body));

  Future<void> setUserActive(String id, bool active) => apiCall(() => _dio.post<Map<String, dynamic>>('/api/users/$id/${active ? 'activate' : 'deactivate'}'));

  Future<void> resetPassword(String id, String newPassword) =>
      apiCall(() => _dio.post<Object?>('/api/users/$id/reset-password', data: {'newPassword': newPassword}));

  /// POST /api/notifications/broadcast → number of recipients.
  Future<int> broadcast(String title, String message, {String? role}) async {
    final res = await apiCall(() => _dio.post<Map<String, dynamic>>('/api/notifications/broadcast', data: {'title': title, 'message': message, 'role': ?role}));
    return (res.data?['recipients'] as num?)?.toInt() ?? (res.data?['count'] as num?)?.toInt() ?? 0;
  }

  Future<void> assignReport(int id, String userId, {String? note}) =>
      apiCall(() => _dio.post<Map<String, dynamic>>('/api/reports/$id/assign', data: {'assignedToUserId': userId, 'note': note}));

  Future<void> setReportStatus(int id, String status, {String? note, String? resolution}) => apiCall(
      () => _dio.post<Map<String, dynamic>>('/api/reports/$id/status', data: {'status': status, 'note': note, 'resolutionDetails': resolution}));

  Future<void> commentReport(int id, String note) => apiCall(() => _dio.post<Map<String, dynamic>>('/api/reports/$id/comments', data: {'note': note}));

  /// The attachment bytes (sent with the signed-in user's token).
  Future<Uint8List> attachment(int reportId, int attachmentId) async {
    final res = await apiCall(() => _dio.get<List<int>>('/api/reports/$reportId/attachments/$attachmentId', options: Options(responseType: ResponseType.bytes)));
    return Uint8List.fromList(res.data!);
  }

  /// POST /api/bus-trips.
  Future<void> createBusTrip(Map<String, Object?> body) => apiCall(() => _dio.post<Map<String, dynamic>>('/api/bus-trips', data: body));
}

final adminRepositoryProvider = Provider<AdminRepository>(AdminRepository.new);

/// Report statuses an administrator may move a report to (server: ReportService.CanTransition).
List<String> nextReportStatuses(String from) => switch (from) {
      'Open' => ['UnderReview', 'Assigned', 'InProgress', 'Resolved', 'Rejected'],
      'UnderReview' => ['Assigned', 'InProgress', 'Resolved', 'Rejected'],
      'Assigned' => ['InProgress', 'Resolved', 'Rejected'],
      'InProgress' => ['Resolved', 'Rejected'],
      'Resolved' => ['Closed', 'InProgress'],
      'Rejected' => ['Closed', 'Open'],
      _ => const [],
    };
