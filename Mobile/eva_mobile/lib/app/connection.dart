import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/auth/session.dart';
import '../core/i18n/i18n.dart';
import '../core/realtime/realtime.dart';
import '../core/theme/app_theme.dart';
import '../features/admin/data/admin_repository.dart';
import '../features/bus_driver/data/bus_driver_repository.dart';
import '../features/employee/data/employee_repository.dart';
import '../features/messages/data/messages_repository.dart';
import '../features/notifications/data/notifications_repository.dart';
import '../features/reports/data/reports_repository.dart';
import '../features/truck_driver/data/truck_driver_repository.dart';

Stream<bool> _deviceConnectivity() async* {
  final c = Connectivity();
  bool online(List<ConnectivityResult> r) => r.any((x) => x != ConnectivityResult.none);
  yield online(await c.checkConnectivity());
  yield* c.onConnectivityChanged.map(online);
}

/// Creates a stream telling whether the phone has a network (Wi-Fi, mobile data …). A factory, so "Retry" can
/// listen again (the stream can be listened to once). Overridden in tests.
final connectivityProvider = Provider<Stream<bool> Function()>((ref) => _deviceConnectivity);

final onlineProvider = StreamProvider<bool>((ref) => ref.watch(connectivityProvider)());

/// Reloads what the screens show (dashboards, map, lists, unread counts). Providers nobody watches are ignored.
void refreshAppData(WidgetRef ref) {
  for (final p in [
    employeeDashboardProvider,
    busDriverDashboardProvider,
    truckDriverDashboardProvider,
    managerDashboardProvider,
    mapDataProvider,
    notificationsProvider,
    unreadNotificationsProvider,
    conversationsProvider,
    unreadMessagesProvider,
    myReportsProvider,
  ]) {
    ref.invalidate(p);
  }
  ref.invalidate(adminReportsProvider);
  ref.invalidate(doneDeliveriesProvider);
}

/// Reconnects the live connection – only while someone is signed in.
void reconnectRealtime(WidgetRef ref) {
  final s = ref.read(sessionProvider);
  if (s is SignedIn && !s.user.mustChangePassword) ref.read(realtimeProvider).connect();
}

/// "You are offline. Showing the last saved data. · Retry" (design: shared-state-offline), above every screen.
/// When the network or the live connection comes back, the data is reloaded so nothing missed stays stale.
class ConnectionBanner extends ConsumerStatefulWidget {
  const ConnectionBanner({super.key, required this.child});
  final Widget child;

  @override
  ConsumerState<ConnectionBanner> createState() => _ConnectionBannerState();
}

class _ConnectionBannerState extends ConsumerState<ConnectionBanner> {
  bool _wasConnected = false, _dropped = false;
  late final RealtimeService _rt = ref.read(realtimeProvider);

  @override
  void initState() {
    super.initState();
    _rt.status.addListener(_onRealtime);
  }

  @override
  void dispose() {
    _rt.status.removeListener(_onRealtime);
    super.dispose();
  }

  // SignalR came back after a drop: events may have been missed while it was away.
  void _onRealtime() {
    final s = _rt.status.value;
    if (s == RealtimeStatus.connected) {
      if (_dropped) refreshAppData(ref);
      _wasConnected = true;
      _dropped = false;
    } else if (_wasConnected && (s == RealtimeStatus.reconnecting || s == RealtimeStatus.disconnected)) {
      _dropped = true;
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(onlineProvider, (prev, next) {
      if (prev?.value == false && next.value == true) {
        refreshAppData(ref);
        reconnectRealtime(ref);
      }
    });
    final offline = ref.watch(onlineProvider).value == false;
    if (!offline) return widget.child;
    final tr = ref.watch(translationsProvider);
    final c = context.eva;
    final top = MediaQuery.paddingOf(context).top;
    return Column(children: [
      Material(
        key: const Key('offline-banner'),
        color: c.warning.withValues(alpha: 0.18),
        child: Padding(
          padding: EdgeInsets.fromLTRB(16, top + 8, 8, 8),
          child: Row(children: [
            Icon(Icons.wifi_off_rounded, size: 20, color: c.warningText),
            const SizedBox(width: 10),
            Expanded(child: Text(tr.t('m.state.offline'), style: TextStyle(color: c.warningText, fontSize: 13))),
            TextButton(
              onPressed: () {
                ref.invalidate(onlineProvider);
                refreshAppData(ref);
                reconnectRealtime(ref);
              },
              child: Text(tr.t('common.retry'), style: TextStyle(color: c.warningText, fontWeight: FontWeight.w700)),
            ),
          ]),
        ),
      ),
      // The banner already covers the status bar.
      Expanded(child: MediaQuery.removePadding(context: context, removeTop: true, child: widget.child)),
    ]);
  }
}
