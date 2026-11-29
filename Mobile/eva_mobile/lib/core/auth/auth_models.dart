/// The four roles the app supports (the server's legacy "Supervisor" is treated like Admin).
enum AppRole { admin, busDriver, truckDriver, employee }

AppRole roleFromServer(String role) => switch (role) {
      'Admin' || 'Supervisor' => AppRole.admin,
      'BusDriver' => AppRole.busDriver,
      'TruckDriver' => AppRole.truckDriver,
      _ => AppRole.employee,
    };

/// The signed-in account (server MeDto).
class AppUser {
  const AppUser({
    required this.id,
    required this.fullName,
    required this.email,
    required this.role,
    required this.mustChangePassword,
    this.companyId,
    this.companyName,
    this.employeeId,
    this.busDriverId,
    this.truckDriverId,
    this.phoneNumber,
  });

  final String id;
  final String fullName;
  final String email;
  final AppRole role;
  final bool mustChangePassword;
  final int? companyId;
  final String? companyName;
  final int? employeeId;
  final int? busDriverId;
  final int? truckDriverId;
  final String? phoneNumber;

  String get firstName => fullName.trim().split(RegExp(r'\s+')).first;

  String get initials {
    final parts = fullName.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '?';
    return (parts.first[0] + (parts.length > 1 ? parts.last[0] : '')).toUpperCase();
  }

  factory AppUser.fromJson(Map<String, dynamic> j) => AppUser(
        id: j['id'] as String,
        fullName: j['fullName'] as String? ?? '',
        email: j['email'] as String? ?? '',
        role: roleFromServer(j['role'] as String? ?? ''),
        mustChangePassword: j['mustChangePassword'] as bool? ?? false,
        companyId: j['companyId'] as int?,
        companyName: j['companyName'] as String?,
        employeeId: j['employeeId'] as int?,
        busDriverId: j['busDriverId'] as int?,
        truckDriverId: j['truckDriverId'] as int?,
        phoneNumber: j['phoneNumber'] as String?,
      );
}

/// Login / refresh / change-password response for mobile clients (server MobileAuthResponse).
class AuthTokens {
  const AuthTokens({required this.accessToken, required this.expiresAt, required this.refreshToken, required this.user});

  final String accessToken;
  final DateTime expiresAt;
  final String refreshToken;
  final AppUser user;

  factory AuthTokens.fromJson(Map<String, dynamic> j) => AuthTokens(
        accessToken: j['accessToken'] as String,
        expiresAt: DateTime.parse(j['expiresAt'] as String).toUtc(),
        refreshToken: j['refreshToken'] as String,
        user: AppUser.fromJson(j['user'] as Map<String, dynamic>),
      );
}

/// Same rules as the web (src/lib/password.ts) and the server.
class PasswordRules {
  static bool length(String p) => p.length >= 8;
  static bool cases(String p) => p.contains(RegExp('[A-Z]')) && p.contains(RegExp('[a-z]'));
  static bool digit(String p) => p.contains(RegExp('[0-9]'));
  static bool valid(String p) => length(p) && cases(p) && digit(p);
}
