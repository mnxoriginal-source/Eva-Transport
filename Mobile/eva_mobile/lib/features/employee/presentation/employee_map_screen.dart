import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/realtime/live_vehicle.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/eva_map.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../data/employee_repository.dart';
import 'employee_widgets.dart';

/// Full-screen live map (design: employee-map): my bus, my stop, the planned route, ETA card.
class EmployeeMapScreen extends ConsumerWidget {
  const EmployeeMapScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final dash = ref.watch(employeeDashboardProvider);
    final map = ref.watch(mapDataProvider);
    final d = dash.value;
    final next = d?.nextTrip;
    final live = next == null ? null : ref.watch(liveVehicleProvider(('Bus', next.trip.busId)));
    final bus = next == null ? null : busPoint(live, next.busLocation);
    final emp = d?.employee;
    final me = emp?.pickupLatitude != null ? LatLng(emp!.pickupLatitude!, emp.pickupLongitude!) : null;
    final route = next == null ? null : map.value?.routes.where((r) => r.tripId == next.trip.id).firstOrNull;
    final stops = route?.pickups.where((p) => p.employeeId != emp?.id).map((p) => EvaMarker(LatLng(p.latitude, p.longitude), MarkerKind.stop)) ?? const <EvaMarker>[];

    final error = dash.error ?? map.error;
    return Scaffold(
      body: Stack(children: [
        if (error != null && d == null)
          SafeArea(child: ErrorRetryView(error: error, onRetry: () {
            ref.invalidate(employeeDashboardProvider);
            ref.invalidate(mapDataProvider);
          }))
        else if (d == null)
          StateView.loading()
        else
          EvaMap(
            // Built once per trip / once the bus position is known; GPS fixes only move the markers.
            key: ValueKey('emap-${route?.tripId}-${bus != null}-${me != null}'),
            padding: const EdgeInsets.fromLTRB(40, 120, 40, 220),
            fitTo: [?bus, ?me, ...stops.map((s) => s.point)],
            planned: route?.plannedPath.map((p) => LatLng(p.latitude, p.longitude)).toList() ?? const [],
            actual: route?.actualPath.map((p) => LatLng(p.latitude, p.longitude)).toList() ?? const [],
            markers: [...stops, if (me != null) EvaMarker(me, MarkerKind.me), if (bus != null) EvaMarker(bus, MarkerKind.bus)],
          ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: EvaCard(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Row(children: [
                const Icon(Icons.place_outlined, size: 20),
                const SizedBox(width: 8),
                Expanded(child: Text(tr.t('nav.map'), style: Theme.of(context).textTheme.titleSmall)),
                if (bus == null && next != null) StatusBadge(tr.t('map.noGpsVehicle'), tone: BadgeTone.warning),
              ]),
            ),
          ),
        ),
        if (next != null)
          Positioned(
            left: 12,
            right: 12,
            bottom: 12,
            child: DecoratedBox(
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.card), boxShadow: const [BoxShadow(color: Colors.black38, blurRadius: 30)]),
              child: EtaTicker(tripId: next.trip.id, busId: next.trip.busId, child: EtaBanner(next: next, employeeId: emp?.id)),
            ),
          )
        else if (d != null)
          Positioned(left: 12, right: 12, bottom: 12, child: EvaCard(child: Text(tr.t('dash.noTrip')))),
      ]),
    );
  }
}
