import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/auth/auth_models.dart';
import '../core/auth/session.dart';
import '../features/admin/presentation/admin_dashboard_screen.dart';
import '../features/admin/presentation/admin_manage_screens.dart';
import '../features/admin/presentation/admin_map_reports_screens.dart';
import '../features/admin/presentation/admin_trips_screen.dart';
import '../features/auth/presentation/change_password_screen.dart';
import '../features/auth/presentation/login_screen.dart';
import '../features/auth/presentation/splash_screen.dart';
import '../features/bus_driver/presentation/bus_home_screen.dart';
import '../features/bus_driver/presentation/bus_route_screen.dart';
import '../features/bus_driver/presentation/bus_workers_screen.dart';
import '../features/employee/presentation/employee_home_screen.dart';
import '../features/employee/presentation/employee_map_screen.dart';
import '../features/messages/presentation/chat_screen.dart';
import '../features/messages/presentation/conversations_screen.dart';
import '../features/notifications/presentation/notifications_screen.dart';
import '../features/reports/presentation/my_reports_screen.dart';
import '../features/reports/presentation/report_detail_screen.dart';
import '../features/settings/presentation/profile_screen.dart';
import '../features/settings/presentation/settings_screen.dart';
import '../features/shell/role_shell.dart';
import '../features/truck_driver/presentation/truck_screens.dart';

/// Report types each role may create (same rule as the API: employees EmployeeRequest/Incident/Operational).
const employeeReportTypes = ['EmployeeRequest', 'Incident', 'Operational'];

/// Role → URL prefix of its screens.
const _rolePrefix = {
  AppRole.employee: '/employee',
  AppRole.busDriver: '/bus',
  AppRole.truckDriver: '/truck',
  AppRole.admin: '/admin',
};

/// Screens every signed-in role may open on top of its tabs.
const _sharedPrefixes = ['/chat/', '/report/', '/notifications', '/messages', '/profile', '/change-password'];

/// Pure redirect rule (unit-tested): where should [location] go for [session]? null = stay.
String? redirectFor(SessionState session, String location) {
  const open = {'/settings'};
  if (open.contains(location)) return null;
  if (session is SignedIn && !session.user.mustChangePassword && _sharedPrefixes.any(location.startsWith)) return null;
  switch (session) {
    case SessionRestoring() || SessionUnreachable():
      return location == '/splash' ? null : '/splash';
    case SignedOut():
      return location == '/login' ? null : '/login';
    case SignedIn(:final user):
      if (user.mustChangePassword) return location == '/change-password' ? null : '/change-password';
      final prefix = _rolePrefix[user.role]!;
      if (!location.startsWith('$prefix/')) return homeOf(user.role);
      return null;
  }
}

StatefulShellRoute _roleShell(AppRole role, List<Widget Function()> screens) {
  final tabs = roleTabs[role]!;
  return StatefulShellRoute.indexedStack(
    builder: (context, state, shell) => RoleShell(role: role, shell: shell),
    branches: [
      for (var i = 0; i < tabs.length; i++)
        StatefulShellBranch(routes: [GoRoute(path: tabs[i].path, builder: (context, state) => screens[i]())]),
    ],
  );
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier(0);
  ref.listen(sessionProvider, (_, _) => refresh.value++);
  ref.onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/splash',
    refreshListenable: refresh,
    redirect: (context, state) => redirectFor(ref.read(sessionProvider), state.matchedLocation),
    routes: [
      GoRoute(path: '/splash', builder: (_, _) => const SplashScreen()),
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      GoRoute(path: '/change-password', builder: (_, _) => const ChangePasswordScreen()),
      GoRoute(path: '/settings', builder: (_, _) => const SettingsScreen()),
      GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
      GoRoute(path: '/chat/:id', builder: (_, s) => ChatScreen(conversationId: int.parse(s.pathParameters['id']!))),
      GoRoute(path: '/report/:id', builder: (_, s) => ReportDetailScreen(reportId: int.parse(s.pathParameters['id']!))),
      GoRoute(path: '/notifications', builder: (_, _) => const NotificationsScreen(showBack: true)),
      GoRoute(path: '/messages', builder: (_, _) => const ConversationsScreen(showBack: true)),
      _roleShell(AppRole.employee, [
        () => const EmployeeHomeScreen(),
        () => const EmployeeMapScreen(),
        () => const ConversationsScreen(),
        () => const NotificationsScreen(),
        () => const MyReportsScreen(types: employeeReportTypes),
      ]),
      _roleShell(AppRole.busDriver, [
        () => const BusHomeScreen(),
        () => const BusRouteScreen(),
        () => const BusWorkersScreen(),
        () => const BusReportsTab(),
        () => const ConversationsScreen(),
      ]),
      GoRoute(path: '/truck/delivery/:id', builder: (_, s) => TruckDeliveryScreen(tripId: int.parse(s.pathParameters['id']!))),
      _roleShell(AppRole.truckDriver, [
        () => const TruckHomeScreen(),
        () => const TruckDeliveriesScreen(),
        () => const TruckRouteScreen(),
        () => const TruckReportsTab(),
        () => const ConversationsScreen(),
      ]),
      // Admin screens opened from the Manage hub / More tab (on top of the tabs).
      for (final (path, screen) in <(String, Widget Function())>[
        ('/admin/users', () => const AdminUsersScreen()),
        ('/admin/companies', () => const AdminCompaniesScreen()),
        ('/admin/employees', () => const AdminEmployeesScreen()),
        ('/admin/fleet', () => const AdminFleetScreen()),
        ('/admin/drivers', () => const AdminDriversScreen()),
        ('/admin/trips', () => const AdminTripsScreen()),
        ('/admin/maintenance', () => const AdminMaintenanceScreen()),
        ('/admin/system', () => const AdminSystemScreen()),
        ('/admin/analytics', () => const AdminAnalyticsScreen()),
      ])
        GoRoute(path: path, builder: (_, _) => screen()),
      _roleShell(AppRole.admin, [
        () => const AdminDashboardScreen(),
        () => const AdminMapScreen(),
        () => const AdminManageScreen(),
        () => const AdminReportsScreen(),
        () => const AdminMoreScreen(),
      ]),
    ],
  );
});
