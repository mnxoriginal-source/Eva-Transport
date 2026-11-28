/** TypeScript mirrors of the API DTOs (Backend/Eva_Transport_API/DTOs). Enums are serialised as strings. */

/** "Supervisor" can still come from the server for legacy accounts; it is no longer offered anywhere in the UI. */
export type ApiRole = "Admin" | "Supervisor" | "BusDriver" | "TruckDriver" | "Employee";
/** The four roles the owner uses (Supervisor was merged into Admin). */
export const API_ROLES: ApiRole[] = ["Admin", "BusDriver", "TruckDriver", "Employee"];
export type TripStatus = "Scheduled" | "InProgress" | "Delayed" | "Completed" | "Cancelled";
export const TRIP_STATUSES: TripStatus[] = ["Scheduled", "InProgress", "Delayed", "Completed", "Cancelled"];
export type PickupStatus = "Waiting" | "PickedUp" | "Absent" | "DroppedOff";
export type MaintenanceStatus = "Pending" | "InProgress" | "Completed" | "Rejected";
export const MAINTENANCE_STATUSES: MaintenanceStatus[] = ["Pending", "InProgress", "Completed", "Rejected"];
export type Priority = "Low" | "Medium" | "High" | "Critical";
export const PRIORITIES: Priority[] = ["Low", "Medium", "High", "Critical"];
export type ReportType = "BusMaintenance" | "TruckMaintenance" | "VehicleBreakdown" | "Accident" | "Incident" | "Operational" | "EmployeeRequest";
export const REPORT_TYPES: ReportType[] = ["BusMaintenance", "TruckMaintenance", "VehicleBreakdown", "Accident", "Incident", "Operational", "EmployeeRequest"];
export type ReportStatus = "Open" | "UnderReview" | "Assigned" | "InProgress" | "Resolved" | "Closed" | "Rejected";
export const REPORT_STATUSES: ReportStatus[] = ["Open", "UnderReview", "Assigned", "InProgress", "Resolved", "Closed", "Rejected"];
export type VehicleType = "Bus" | "Truck";
export type NotificationType = "Assignment" | "Report" | "ReportUpdate" | "Trip" | "Vehicle" | "Message" | "Account" | "System";

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface MeDto {
  id: string;
  fullName: string;
  email: string;
  role: ApiRole;
  isActive: boolean;
  companyId: number | null;
  companyName: string | null;
  employeeId: number | null;
  busDriverId: number | null;
  truckDriverId: number | null;
  phoneNumber: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  /** Non-admins must replace the administrator's password at first sign-in (and after a reset). */
  mustChangePassword: boolean;
}

export interface AuthResponse {
  accessToken: string;
  expiresAt: string;
  user: MeDto;
}

export interface UserDto extends Omit<MeDto, "role"> {
  role: ApiRole;
}

/** One login plus its employee / driver record (GET /api/users/{id}). */
export interface AccountDto {
  id: string;
  fullName: string;
  email: string;
  role: ApiRole;
  isActive: boolean;
  mustChangePassword: boolean;
  companyId: number | null;
  companyName: string | null;
  phoneNumber: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  employeeId: number | null;
  department: string | null;
  pickupLocation: string | null;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  busDriverId: number | null;
  truckDriverId: number | null;
  licenseType: string | null;
  licenseNumber: string | null;
  vehicleId: number | null;
  vehiclePlateNumber: string | null;
}

export interface CompanyDto {
  id: number;
  name: string;
  address: string;
  phone: string;
  email: string | null;
  isActive: boolean;
  createdAt: string;
  employeeCount: number;
  busCount: number;
  truckCount: number;
}

export interface EmployeeDto {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  department: string | null;
  isActive: boolean;
  pickupLocation: string;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  companyId: number;
  companyName: string | null;
  hasAccount: boolean;
  userId: string | null;
}

export interface DriverRef { id: number; name: string; phone: string }
export interface VehicleRef { id: number; plateNumber: string }

export interface VehicleDto {
  id: number;
  vehicleType: VehicleType;
  plateNumber: string;
  capacity: number;
  isActive: boolean;
  model: string | null;
  companyId: number;
  companyName: string | null;
  drivers: DriverRef[];
  lastLatitude: number | null;
  lastLongitude: number | null;
  lastSpeedKmh: number | null;
  lastHeading: number | null;
  lastLocationAt: string | null;
  currentTripStatus: TripStatus | null;
  currentTripId: number | null;
}

export interface DriverDto {
  id: number;
  name: string;
  type: string;
  licenseNumber: string;
  phone: string;
  email: string | null;
  isActive: boolean;
  companyId: number;
  companyName: string | null;
  vehicles: VehicleRef[];
  hasAccount: boolean;
  userId: string | null;
}

export interface GeoPoint { latitude: number; longitude: number; name: string | null }

export interface TripEmployeeDto {
  employeeId: number;
  name: string;
  phone: string;
  pickupLocation: string;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  pickupStatus: PickupStatus;
  pickupOrder: number;
  pickedUpAt: string | null;
  userId: string | null;
}

export interface BusTripDto {
  id: number;
  tripDate: string;
  startTime: string;
  endTime: string;
  status: TripStatus;
  statusNote: string | null;
  routeName: string | null;
  start: GeoPoint | null;
  destination: GeoPoint | null;
  actualStartTime: string | null;
  actualEndTime: string | null;
  busId: number;
  busPlateNumber: string;
  companyId: number;
  busDriverId: number | null;
  busDriverName: string | null;
  busDriverUserId: string | null;
  /** So passengers can call their driver. */
  busDriverPhone: string | null;
  employeeCount: number;
  employees: TripEmployeeDto[] | null;
}

export interface TruckTripDto {
  id: number;
  reference: string;
  tripDate: string;
  startTime: string;
  endTime: string;
  status: TripStatus;
  statusNote: string | null;
  cargoDescription: string | null;
  origin: GeoPoint | null;
  destination: GeoPoint | null;
  actualStartTime: string | null;
  actualEndTime: string | null;
  truckId: number;
  truckPlateNumber: string;
  companyId: number;
  truckDriverId: number | null;
  truckDriverName: string | null;
  truckDriverUserId: string | null;
}

export interface MaintenanceDto {
  id: number;
  vehicleType: VehicleType;
  vehicleId: number;
  plateNumber: string;
  companyId: number;
  issueDescription: string | null;
  requestDate: string;
  status: MaintenanceStatus;
  priority: Priority;
  resolutionNotes: string | null;
  completedAt: string | null;
  reportId: number | null;
  createdByName: string | null;
}

export interface ReportDto {
  id: number;
  type: ReportType;
  title: string;
  description: string;
  priority: Priority;
  status: ReportStatus;
  companyId: number;
  companyName: string | null;
  busId: number | null;
  busPlateNumber: string | null;
  truckId: number | null;
  truckPlateNumber: string | null;
  busTripId: number | null;
  truckTripId: number | null;
  latitude: number | null;
  longitude: number | null;
  createdByUserId: string;
  createdByName: string | null;
  assignedToUserId: string | null;
  assignedToName: string | null;
  resolutionDetails: string | null;
  createdAt: string;
  updatedAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  attachmentCount: number;
}

export interface ReportHistoryDto {
  id: number;
  action: string;
  fromStatus: ReportStatus | null;
  toStatus: ReportStatus | null;
  note: string | null;
  changedByName: string;
  createdAt: string;
}

export interface AttachmentDto { id: number; fileName: string; contentType: string; sizeBytes: number; uploadedByName: string; createdAt: string }

export interface ReportDetailDto { report: ReportDto; history: ReportHistoryDto[]; attachments: AttachmentDto[] }

export interface ReportStatsDto {
  total: number;
  open: number;
  inProgress: number;
  resolved: number;
  closed: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  byPriority: Record<string, number>;
  averageResolutionHours: number | null;
}

export interface NotificationDto {
  id: number;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  entityType: string | null;
  entityId: string | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
  /** translation template + values (null for broadcasts and older notifications) */
  textKey?: string | null;
  textArgs?: Record<string, string | null> | null;
}

export interface ParticipantDto { userId: string; fullName: string; role: ApiRole; lastReadAt: string | null }
export interface MessageDto { id: number; conversationId: number; senderUserId: string; senderName: string; content: string; sentAt: string }
export interface ConversationDto {
  id: number;
  title: string | null;
  isGroup: boolean;
  companyId: number | null;
  createdAt: string;
  lastMessageAt: string | null;
  participants: ParticipantDto[];
  lastMessage: MessageDto | null;
  unreadCount: number;
}
export interface ContactDto { id: string; fullName: string; role: ApiRole; companyId: number | null; companyName: string | null }

export interface VehicleLocationDto {
  vehicleType: VehicleType;
  vehicleId: number;
  plateNumber: string;
  companyId: number;
  latitude: number;
  longitude: number;
  speedKmh: number | null;
  heading: number | null;
  accuracyMeters: number | null;
  recordedAt: string;
  tripId: number | null;
  tripStatus: TripStatus | null;
}

export interface VehicleMapDto {
  vehicleType: VehicleType;
  vehicleId: number;
  plateNumber: string;
  isActive: boolean;
  companyId: number;
  companyName: string | null;
  latitude: number | null;
  longitude: number | null;
  speedKmh: number | null;
  lastLocationAt: string | null;
  hasLocation: boolean;
  currentTripId: number | null;
  currentTripStatus: TripStatus | null;
  driverName: string | null;
}

export interface LocationPointDto { latitude: number; longitude: number; speedKmh: number | null; recordedAt: string }
export interface PickupPointDto { employeeId: number; name: string; pickupLocation: string; latitude: number; longitude: number; pickupStatus: PickupStatus | null }
export interface RouteDto { vehicleType: VehicleType; tripId: number; status: TripStatus; plannedPath: GeoPoint[]; actualPath: LocationPointDto[]; pickups: PickupPointDto[] }
export interface MapDataDto { vehicles: VehicleMapDto[]; pickups: PickupPointDto[]; routes: RouteDto[]; vehiclesWithoutLocation: number }

export interface DailyTripStat { date: string; scheduled: number; completed: number; onTime: number }
export interface ManagerDashboardDto {
  totalEmployees: number;
  activeEmployees: number;
  activeBuses: number;
  totalBuses: number;
  activeTrucks: number;
  totalTrucks: number;
  busDrivers: number;
  truckDrivers: number;
  openReports: number;
  openMaintenance: number;
  tripsToday: number;
  tripsInProgress: number;
  totalUsers: number;
  companies: number;
  onTimeRatePercent: number | null;
  averageTripMinutes: number | null;
  last7Days: DailyTripStat[];
  vehiclesReportingLocation: number;
}

export interface BusDriverDashboardDto { driver: DriverDto | null; buses: VehicleDto[]; currentTrip: BusTripDto | null; upcomingTrips: BusTripDto[]; recentTrips: BusTripDto[] }
export interface TruckDriverDashboardDto {
  driver: DriverDto | null;
  trucks: VehicleDto[];
  currentTrip: TruckTripDto | null;
  todayTrips: TruckTripDto[];
  upcomingTrips: TruckTripDto[];
  completedToday: number;
  plannedDistanceKmToday: number | null;
}
export interface EmployeeTransportDto { trip: BusTripDto; pickupStatus: PickupStatus; busLocation: VehicleMapDto | null }
export interface EmployeeDashboardDto { employee: EmployeeDto | null; nextTrip: EmployeeTransportDto | null; upcomingTrips: BusTripDto[]; unreadNotifications: number }
export interface SystemStatusDto { emailProvider: string; emailConfigured: boolean; geocodingProvider: string; setupEnabled: boolean; environment: string; serverTimeUtc: string; databaseName: string; isDevDatabase: boolean }
export interface DatabaseInfoDto { isDevDatabase: boolean }
export interface GeocodeResultDto { displayName: string; latitude: number; longitude: number }
export interface SetupStatusDto { requiresSetup: boolean; setupEnabled: boolean }

/** Live ETA of a bus trip (GET /api/bus-trips/{id}/eta). Numbers are null unless status is "Ok". */
export type EtaStatus = "Ok" | "WaitingForGps" | "Stopped" | "NotRunning";
export interface StopEtaDto { employeeId: number; name: string; pickupLocation: string; pickupStatus: PickupStatus; order: number; distanceMeters: number | null; etaSeconds: number | null }
export interface TripEtaDto { tripId: number; busId: number; busPlateNumber: string; tripStatus: TripStatus; status: EtaStatus; lastFixAt: string | null; speedKmh: number | null; computedAt: string; nextStopEmployeeId: number | null; stops: StopEtaDto[] }
