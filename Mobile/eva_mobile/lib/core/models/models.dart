/// Data models for the API DTOs (Backend/Eva_Transport_API/DTOs). Dates arrive in UTC (ISO with "Z").
library;

DateTime? _date(Object? v) => v == null ? null : DateTime.parse(v as String).toUtc();
double? _num(Object? v) => (v as num?)?.toDouble();

class PagedResult<T> {
  const PagedResult(this.items, this.page, this.pageSize, this.totalCount);
  final List<T> items;
  final int page, pageSize, totalCount;
  bool get hasMore => page * pageSize < totalCount;

  factory PagedResult.fromJson(Map<String, dynamic> j, T Function(Map<String, dynamic>) item) => PagedResult(
        (j['items'] as List).map((e) => item(e as Map<String, dynamic>)).toList(),
        j['page'] as int? ?? 1,
        j['pageSize'] as int? ?? 20,
        j['totalCount'] as int? ?? 0,
      );
}

class GeoPoint {
  const GeoPoint(this.latitude, this.longitude, this.name);
  final double latitude, longitude;
  final String? name;
  static GeoPoint? fromJson(Object? j) {
    if (j is! Map) return null;
    return GeoPoint(_num(j['latitude'])!, _num(j['longitude'])!, j['name'] as String?);
  }
}

class TripEmployee {
  const TripEmployee({required this.employeeId, required this.name, required this.phone, required this.pickupLocation,
      this.pickupLatitude, this.pickupLongitude, required this.pickupStatus, required this.pickupOrder, this.pickedUpAt, this.userId});
  final int employeeId;
  final String name, phone, pickupLocation, pickupStatus;
  final double? pickupLatitude, pickupLongitude;
  final int pickupOrder;
  final DateTime? pickedUpAt;
  final String? userId;

  factory TripEmployee.fromJson(Map<String, dynamic> j) => TripEmployee(
        employeeId: j['employeeId'] as int,
        name: j['name'] as String? ?? '',
        phone: j['phone'] as String? ?? '',
        pickupLocation: j['pickupLocation'] as String? ?? '',
        pickupLatitude: _num(j['pickupLatitude']),
        pickupLongitude: _num(j['pickupLongitude']),
        pickupStatus: j['pickupStatus'] as String? ?? 'Waiting',
        pickupOrder: j['pickupOrder'] as int? ?? 0,
        pickedUpAt: _date(j['pickedUpAt']),
        userId: j['userId'] as String?,
      );
}

class BusTrip {
  const BusTrip({required this.id, required this.startTime, required this.endTime, required this.status, this.statusNote, this.routeName,
      this.start, this.destination, this.actualStartTime, this.actualEndTime, required this.busId, required this.busPlateNumber,
      this.busDriverId, this.busDriverName, this.busDriverUserId, this.busDriverPhone, required this.employeeCount, this.employees});
  final int id, busId, employeeCount;
  final DateTime startTime, endTime;
  final DateTime? actualStartTime, actualEndTime;
  final String status, busPlateNumber;
  final String? statusNote, routeName, busDriverName, busDriverUserId, busDriverPhone;
  final int? busDriverId;
  final GeoPoint? start, destination;
  final List<TripEmployee>? employees;

  factory BusTrip.fromJson(Map<String, dynamic> j) => BusTrip(
        id: j['id'] as int,
        startTime: _date(j['startTime'])!,
        endTime: _date(j['endTime'])!,
        status: j['status'] as String,
        statusNote: j['statusNote'] as String?,
        routeName: j['routeName'] as String?,
        start: GeoPoint.fromJson(j['start']),
        destination: GeoPoint.fromJson(j['destination']),
        actualStartTime: _date(j['actualStartTime']),
        actualEndTime: _date(j['actualEndTime']),
        busId: j['busId'] as int,
        busPlateNumber: j['busPlateNumber'] as String? ?? '',
        busDriverId: j['busDriverId'] as int?,
        busDriverName: j['busDriverName'] as String?,
        busDriverUserId: j['busDriverUserId'] as String?,
        busDriverPhone: j['busDriverPhone'] as String?,
        employeeCount: j['employeeCount'] as int? ?? 0,
        employees: (j['employees'] as List?)?.map((e) => TripEmployee.fromJson(e as Map<String, dynamic>)).toList(),
      );
}

/// A driver record (DriverDto, only the fields the app shows).
class DriverInfo {
  const DriverInfo(this.id, this.name, this.phone);
  final int id;
  final String name, phone;
  factory DriverInfo.fromJson(Map<String, dynamic> j) => DriverInfo(j['id'] as int, j['name'] as String? ?? '', j['phone'] as String? ?? '');
}

/// A bus or truck (VehicleDto, only the fields the app shows).
class Vehicle {
  const Vehicle(this.id, this.vehicleType, this.plateNumber, this.capacity, this.model);
  final int id, capacity;
  final String vehicleType, plateNumber;
  final String? model;
  factory Vehicle.fromJson(Map<String, dynamic> j) =>
      Vehicle(j['id'] as int, j['vehicleType'] as String? ?? 'Bus', j['plateNumber'] as String? ?? '', j['capacity'] as int? ?? 0, j['model'] as String?);
}

/// GET /api/dashboard/bus-driver.
class BusDriverDashboard {
  const BusDriverDashboard({this.driver, required this.buses, this.currentTrip, required this.upcomingTrips, this.recentTrips = const []});
  final DriverInfo? driver;
  final List<Vehicle> buses;
  final BusTrip? currentTrip;
  final List<BusTrip> upcomingTrips, recentTrips;

  factory BusDriverDashboard.fromJson(Map<String, dynamic> j) {
    List<BusTrip> trips(Object? v) => (v as List? ?? const []).map((e) => BusTrip.fromJson(e as Map<String, dynamic>)).toList();
    return BusDriverDashboard(
      driver: j['driver'] == null ? null : DriverInfo.fromJson(j['driver'] as Map<String, dynamic>),
      buses: (j['buses'] as List? ?? const []).map((e) => Vehicle.fromJson(e as Map<String, dynamic>)).toList(),
      currentTrip: j['currentTrip'] == null ? null : BusTrip.fromJson(j['currentTrip'] as Map<String, dynamic>),
      upcomingTrips: trips(j['upcomingTrips']),
      recentTrips: trips(j['recentTrips']),
    );
  }
}

/// A truck delivery (TruckTripDto).
class TruckTrip {
  const TruckTrip({
    required this.id,
    required this.reference,
    required this.startTime,
    required this.endTime,
    required this.status,
    this.statusNote,
    this.cargoDescription,
    this.origin,
    this.destination,
    this.actualStartTime,
    this.actualEndTime,
    required this.truckId,
    required this.truckPlateNumber,
    this.truckDriverName,
  });
  final int id, truckId;
  final String reference, status, truckPlateNumber;
  final DateTime startTime, endTime;
  final DateTime? actualStartTime, actualEndTime;
  final String? statusNote, cargoDescription, truckDriverName;
  final GeoPoint? origin, destination;

  bool get running => status == 'InProgress' || status == 'Delayed';
  bool get done => status == 'Completed' || status == 'Cancelled';

  factory TruckTrip.fromJson(Map<String, dynamic> j) => TruckTrip(
        id: j['id'] as int,
        reference: j['reference'] as String? ?? '#${j['id']}',
        startTime: _date(j['startTime'])!,
        endTime: _date(j['endTime'])!,
        status: j['status'] as String,
        statusNote: j['statusNote'] as String?,
        cargoDescription: j['cargoDescription'] as String?,
        origin: GeoPoint.fromJson(j['origin']),
        destination: GeoPoint.fromJson(j['destination']),
        actualStartTime: _date(j['actualStartTime']),
        actualEndTime: _date(j['actualEndTime']),
        truckId: j['truckId'] as int,
        truckPlateNumber: j['truckPlateNumber'] as String? ?? '',
        truckDriverName: j['truckDriverName'] as String?,
      );
}

/// GET /api/dashboard/truck-driver.
class TruckDriverDashboard {
  const TruckDriverDashboard({this.driver, required this.trucks, this.currentTrip, required this.todayTrips, required this.upcomingTrips, this.completedToday = 0, this.plannedDistanceKmToday});
  final DriverInfo? driver;
  final List<Vehicle> trucks;
  final TruckTrip? currentTrip;
  final List<TruckTrip> todayTrips, upcomingTrips;
  final int completedToday;
  final double? plannedDistanceKmToday;

  factory TruckDriverDashboard.fromJson(Map<String, dynamic> j) {
    List<TruckTrip> trips(Object? v) => (v as List? ?? const []).map((e) => TruckTrip.fromJson(e as Map<String, dynamic>)).toList();
    return TruckDriverDashboard(
      driver: j['driver'] == null ? null : DriverInfo.fromJson(j['driver'] as Map<String, dynamic>),
      trucks: (j['trucks'] as List? ?? const []).map((e) => Vehicle.fromJson(e as Map<String, dynamic>)).toList(),
      currentTrip: j['currentTrip'] == null ? null : TruckTrip.fromJson(j['currentTrip'] as Map<String, dynamic>),
      todayTrips: trips(j['todayTrips']),
      upcomingTrips: trips(j['upcomingTrips']),
      completedToday: j['completedToday'] as int? ?? 0,
      plannedDistanceKmToday: _num(j['plannedDistanceKmToday']),
    );
  }
}

class VehicleMap {
  const VehicleMap({required this.vehicleType, required this.vehicleId, required this.plateNumber, this.latitude, this.longitude,
      this.speedKmh, this.lastLocationAt, required this.hasLocation, this.currentTripId, this.currentTripStatus, this.driverName, this.companyName});
  final String vehicleType, plateNumber;
  final int vehicleId;
  final double? latitude, longitude, speedKmh;
  final DateTime? lastLocationAt;
  final bool hasLocation;
  final int? currentTripId;
  final String? currentTripStatus, driverName, companyName;

  factory VehicleMap.fromJson(Map<String, dynamic> j) => VehicleMap(
        vehicleType: j['vehicleType'] as String,
        vehicleId: j['vehicleId'] as int,
        plateNumber: j['plateNumber'] as String? ?? '',
        latitude: _num(j['latitude']),
        longitude: _num(j['longitude']),
        speedKmh: _num(j['speedKmh']),
        lastLocationAt: _date(j['lastLocationAt']),
        hasLocation: j['hasLocation'] as bool? ?? false,
        currentTripId: j['currentTripId'] as int?,
        currentTripStatus: j['currentTripStatus'] as String?,
        driverName: j['driverName'] as String?,
        companyName: j['companyName'] as String?,
      );
}

class EmployeeInfo {
  const EmployeeInfo({required this.id, required this.name, required this.pickupLocation, this.pickupLatitude, this.pickupLongitude, this.companyName});
  final int id;
  final String name, pickupLocation;
  final double? pickupLatitude, pickupLongitude;
  final String? companyName;

  factory EmployeeInfo.fromJson(Map<String, dynamic> j) => EmployeeInfo(
        id: j['id'] as int,
        name: j['name'] as String? ?? '',
        pickupLocation: j['pickupLocation'] as String? ?? '',
        pickupLatitude: _num(j['pickupLatitude']),
        pickupLongitude: _num(j['pickupLongitude']),
        companyName: j['companyName'] as String?,
      );
}

class EmployeeTransport {
  const EmployeeTransport(this.trip, this.pickupStatus, this.busLocation);
  final BusTrip trip;
  final String pickupStatus;
  final VehicleMap? busLocation;
}

class EmployeeDashboard {
  const EmployeeDashboard({this.employee, this.nextTrip, required this.upcomingTrips, required this.unreadNotifications});
  final EmployeeInfo? employee;
  final EmployeeTransport? nextTrip;
  final List<BusTrip> upcomingTrips;
  final int unreadNotifications;

  factory EmployeeDashboard.fromJson(Map<String, dynamic> j) {
    final n = j['nextTrip'] as Map<String, dynamic>?;
    return EmployeeDashboard(
      employee: j['employee'] == null ? null : EmployeeInfo.fromJson(j['employee'] as Map<String, dynamic>),
      nextTrip: n == null
          ? null
          : EmployeeTransport(
              BusTrip.fromJson(n['trip'] as Map<String, dynamic>),
              n['pickupStatus'] as String? ?? 'Waiting',
              n['busLocation'] == null ? null : VehicleMap.fromJson(n['busLocation'] as Map<String, dynamic>),
            ),
      upcomingTrips: (j['upcomingTrips'] as List? ?? const []).map((e) => BusTrip.fromJson(e as Map<String, dynamic>)).toList(),
      unreadNotifications: j['unreadNotifications'] as int? ?? 0,
    );
  }
}

class StopEta {
  const StopEta(this.employeeId, this.name, this.pickupLocation, this.pickupStatus, this.order, this.distanceMeters, this.etaSeconds);
  final int employeeId, order;
  final String name, pickupLocation, pickupStatus;
  final double? distanceMeters;
  final int? etaSeconds;
}

/// Live ETA of a bus trip. [status]: Ok | WaitingForGps | Stopped | NotRunning.
class TripEta {
  const TripEta({required this.tripId, required this.busId, required this.status, required this.tripStatus, this.lastFixAt, this.speedKmh, required this.stops, this.nextStopEmployeeId});
  final int tripId, busId;
  final int? nextStopEmployeeId;
  final String status, tripStatus;
  final DateTime? lastFixAt;
  final double? speedKmh;
  final List<StopEta> stops;

  StopEta? stopOf(int employeeId) => stops.where((s) => s.employeeId == employeeId).firstOrNull;

  factory TripEta.fromJson(Map<String, dynamic> j) => TripEta(
        tripId: j['tripId'] as int,
        busId: j['busId'] as int,
        status: j['status'] as String? ?? 'NotRunning',
        tripStatus: j['tripStatus'] as String? ?? '',
        lastFixAt: _date(j['lastFixAt']),
        speedKmh: _num(j['speedKmh']),
        nextStopEmployeeId: j['nextStopEmployeeId'] as int?,
        stops: (j['stops'] as List? ?? const [])
            .map((e) => e as Map<String, dynamic>)
            .map((s) => StopEta(s['employeeId'] as int, s['name'] as String? ?? '', s['pickupLocation'] as String? ?? '',
                s['pickupStatus'] as String? ?? 'Waiting', s['order'] as int? ?? 0, _num(s['distanceMeters']), s['etaSeconds'] as int?))
            .toList(),
      );
}

class PickupPoint {
  const PickupPoint(this.employeeId, this.name, this.pickupLocation, this.latitude, this.longitude, this.pickupStatus);
  final int employeeId;
  final String name, pickupLocation;
  final double latitude, longitude;
  final String? pickupStatus;
}

class RouteData {
  const RouteData(this.vehicleType, this.tripId, this.status, this.plannedPath, this.actualPath, this.pickups);
  final String vehicleType, status;
  final int tripId;
  final List<GeoPoint> plannedPath;
  final List<GeoPoint> actualPath;
  final List<PickupPoint> pickups;
}

PickupPoint _pickup(Map<String, dynamic> p) => PickupPoint(p['employeeId'] as int, p['name'] as String? ?? '', p['pickupLocation'] as String? ?? '',
    _num(p['latitude'])!, _num(p['longitude'])!, p['pickupStatus'] as String?);

class MapData {
  const MapData(this.vehicles, this.pickups, this.routes);
  final List<VehicleMap> vehicles;
  final List<PickupPoint> pickups;
  final List<RouteData> routes;

  factory MapData.fromJson(Map<String, dynamic> j) => MapData(
        (j['vehicles'] as List? ?? const []).map((e) => VehicleMap.fromJson(e as Map<String, dynamic>)).toList(),
        (j['pickups'] as List? ?? const []).map((e) => _pickup(e as Map<String, dynamic>)).toList(),
        (j['routes'] as List? ?? const []).map((e) {
          final r = e as Map<String, dynamic>;
          return RouteData(
            r['vehicleType'] as String,
            r['tripId'] as int,
            r['status'] as String? ?? '',
            (r['plannedPath'] as List? ?? const []).map(GeoPoint.fromJson).whereType<GeoPoint>().toList(),
            (r['actualPath'] as List? ?? const []).map((p) => GeoPoint(_num((p as Map)['latitude'])!, _num(p['longitude'])!, null)).toList(),
            (r['pickups'] as List? ?? const []).map((p) => _pickup(p as Map<String, dynamic>)).toList(),
          );
        }).toList(),
      );
}

/// GPS fix pushed by SignalR ("location").
class VehicleLocation {
  const VehicleLocation(this.vehicleType, this.vehicleId, this.latitude, this.longitude, this.speedKmh, this.recordedAt, this.tripId);
  final String vehicleType;
  final int vehicleId;
  final double latitude, longitude;
  final double? speedKmh;
  final DateTime recordedAt;
  final int? tripId;

  factory VehicleLocation.fromJson(Map<String, dynamic> j) => VehicleLocation(j['vehicleType'] as String, j['vehicleId'] as int,
      _num(j['latitude'])!, _num(j['longitude'])!, _num(j['speedKmh']), _date(j['recordedAt'])!, j['tripId'] as int?);
}

class AppNotification {
  const AppNotification({required this.id, required this.type, required this.title, required this.message, this.link, required this.isRead,
      required this.createdAt, this.textKey, this.textArgs = const {}});
  final int id;
  final String type, title, message;
  final String? link, textKey;
  final bool isRead;
  final DateTime createdAt;
  final Map<String, String?> textArgs;

  AppNotification copyWith({bool? isRead}) => AppNotification(id: id, type: type, title: title, message: message, link: link,
      isRead: isRead ?? this.isRead, createdAt: createdAt, textKey: textKey, textArgs: textArgs);

  factory AppNotification.fromJson(Map<String, dynamic> j) => AppNotification(
        id: j['id'] as int,
        type: j['type'] as String? ?? 'System',
        title: j['title'] as String? ?? '',
        message: j['message'] as String? ?? '',
        link: j['link'] as String?,
        isRead: j['isRead'] as bool? ?? false,
        createdAt: _date(j['createdAt'])!,
        textKey: j['textKey'] as String?,
        textArgs: (j['textArgs'] as Map?)?.map((k, v) => MapEntry('$k', v as String?)) ?? const {},
      );
}

class Participant {
  const Participant(this.userId, this.fullName, this.role);
  final String userId, fullName, role;
}

class ChatMessage {
  const ChatMessage({required this.id, required this.conversationId, required this.senderUserId, required this.senderName, required this.content, required this.sentAt});
  final int id, conversationId;
  final String senderUserId, senderName, content;
  final DateTime sentAt;

  factory ChatMessage.fromJson(Map<String, dynamic> j) => ChatMessage(
        id: j['id'] as int,
        conversationId: j['conversationId'] as int,
        senderUserId: j['senderUserId'] as String,
        senderName: j['senderName'] as String? ?? '',
        content: j['content'] as String? ?? '',
        sentAt: _date(j['sentAt'])!,
      );
}

class Conversation {
  const Conversation({required this.id, this.title, required this.isGroup, required this.participants, this.lastMessage, this.lastMessageAt, required this.unreadCount});
  final int id;
  final String? title;
  final bool isGroup;
  final List<Participant> participants;
  final ChatMessage? lastMessage;
  final DateTime? lastMessageAt;
  final int unreadCount;

  /// Title shown in the list: the group title, or the other person's name.
  String displayName(String myUserId) =>
      title ?? participants.where((p) => p.userId != myUserId).map((p) => p.fullName).join(', ');

  factory Conversation.fromJson(Map<String, dynamic> j) => Conversation(
        id: j['id'] as int,
        title: j['title'] as String?,
        isGroup: j['isGroup'] as bool? ?? false,
        participants: (j['participants'] as List? ?? const [])
            .map((e) => e as Map<String, dynamic>)
            .map((p) => Participant(p['userId'] as String, p['fullName'] as String? ?? '', p['role'] as String? ?? ''))
            .toList(),
        lastMessage: j['lastMessage'] == null ? null : ChatMessage.fromJson(j['lastMessage'] as Map<String, dynamic>),
        lastMessageAt: _date(j['lastMessageAt']),
        unreadCount: j['unreadCount'] as int? ?? 0,
      );
}

class Contact {
  const Contact(this.userId, this.fullName, this.role, this.companyName);
  final String userId, fullName, role;
  final String? companyName;
  factory Contact.fromJson(Map<String, dynamic> j) =>
      Contact(j['userId'] as String? ?? j['id'] as String, j['fullName'] as String? ?? '', j['role'] as String? ?? '', j['companyName'] as String?);
}

class Report {
  const Report({required this.id, required this.type, required this.title, required this.description, required this.priority, required this.status,
      this.busPlateNumber, this.truckPlateNumber, this.createdByName, this.assignedToName, this.resolutionDetails, required this.createdAt, required this.attachmentCount,
      this.assignedToUserId, this.companyName});
  final int id, attachmentCount;
  final String type, title, description, priority, status;
  final String? busPlateNumber, truckPlateNumber, createdByName, assignedToName, resolutionDetails, assignedToUserId, companyName;
  final DateTime createdAt;

  factory Report.fromJson(Map<String, dynamic> j) => Report(
        id: j['id'] as int,
        type: j['type'] as String,
        title: j['title'] as String? ?? '',
        description: j['description'] as String? ?? '',
        priority: j['priority'] as String? ?? 'Medium',
        status: j['status'] as String? ?? 'Open',
        busPlateNumber: j['busPlateNumber'] as String?,
        truckPlateNumber: j['truckPlateNumber'] as String?,
        createdByName: j['createdByName'] as String?,
        assignedToName: j['assignedToName'] as String?,
        assignedToUserId: j['assignedToUserId'] as String?,
        companyName: j['companyName'] as String?,
        resolutionDetails: j['resolutionDetails'] as String?,
        createdAt: _date(j['createdAt'])!,
        attachmentCount: j['attachmentCount'] as int? ?? 0,
      );
}

class ReportHistoryEntry {
  const ReportHistoryEntry(this.action, this.fromStatus, this.toStatus, this.note, this.changedByName, this.createdAt);
  final String action, changedByName;
  final String? fromStatus, toStatus, note;
  final DateTime createdAt;
}

/// A file attached to a report (AttachmentDto).
class ReportAttachment {
  const ReportAttachment(this.id, this.fileName, this.contentType, this.sizeBytes);
  final int id, sizeBytes;
  final String fileName, contentType;
  bool get isImage => contentType.startsWith('image/');
}

class ReportDetail {
  const ReportDetail(this.report, this.history, [this.attachments = const []]);
  final Report report;
  final List<ReportHistoryEntry> history;
  final List<ReportAttachment> attachments;

  factory ReportDetail.fromJson(Map<String, dynamic> j) => ReportDetail(
        Report.fromJson(j['report'] as Map<String, dynamic>),
        (j['history'] as List? ?? const [])
            .map((e) => e as Map<String, dynamic>)
            .map((h) => ReportHistoryEntry(h['action'] as String? ?? '', h['fromStatus'] as String?, h['toStatus'] as String?, h['note'] as String?,
                h['changedByName'] as String? ?? '', _date(h['createdAt'])!))
            .toList(),
        (j['attachments'] as List? ?? const [])
            .map((e) => e as Map<String, dynamic>)
            .map((a) => ReportAttachment(a['id'] as int, a['fileName'] as String? ?? '', a['contentType'] as String? ?? '', (a['sizeBytes'] as num?)?.toInt() ?? 0))
            .toList(),
      );
}
