import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/location/location_sharing.dart';
import '../../../core/realtime/live_vehicle.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/eva_map.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../employee/data/employee_repository.dart';
import '../../employee/presentation/employee_widgets.dart';
import '../../reports/presentation/my_reports_screen.dart';
import '../data/bus_driver_repository.dart';
import 'bus_driver_widgets.dart';
import 'bus_home_screen.dart';

/// Reports tab: "My reports" with the bus driver's report types, linked to the bus and the current trip.
class BusReportsTab extends ConsumerWidget {
  const BusReportsTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final d = ref.watch(busDriverDashboardProvider).value;
    final bus = d == null ? null : driverBus(d);
    return MyReportsScreen(types: busDriverReportTypes, busId: bus?.id, busTripId: d?.currentTrip?.id);
  }
}

/// Route map (design: busdriver-route): the bus, every pickup stop (next one green, done ones grey), planned route
/// and the path driven so far, with the next-stop ETA.
class BusRouteScreen extends ConsumerWidget {
  const BusRouteScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final dash = ref.watch(busDriverDashboardProvider);
    final map = ref.watch(mapDataProvider);
    final d = dash.value;
    final trip = d?.currentTrip;
    final bus = d == null ? null : driverBus(d);
    final live = bus == null ? null : ref.watch(liveVehicleProvider((bus.vehicleType, bus.id)));
    final sharing = ref.watch(locationSharingProvider);
    final last = bus == null ? null : map.value?.vehicles.where((v) => v.vehicleType == bus.vehicleType && v.vehicleId == bus.id).firstOrNull;
    final busAt = live != null
        ? LatLng(live.latitude, live.longitude)
        : (sharing.vehicleId == bus?.id ? sharing.lastPoint : null) ?? busPoint(null, last);
    final route = trip == null ? null : map.value?.routes.where((r) => r.tripId == trip.id).firstOrNull;
    final eta = trip != null && isRunning(trip) ? ref.watch(tripEtaProvider(trip.id)).value : null;
    final workers = [...?trip?.employees];
    final nextId = eta?.nextStopEmployeeId ?? workers.where((w) => w.pickupStatus == 'Waiting').firstOrNull?.employeeId;
    final stops = [
      for (final w in workers)
        if (w.pickupLatitude != null && w.pickupLongitude != null)
          EvaMarker(
            LatLng(w.pickupLatitude!, w.pickupLongitude!),
            w.employeeId == nextId ? MarkerKind.worker : (w.pickupStatus == 'Waiting' ? MarkerKind.stop : MarkerKind.pickedUp),
            label: '${w.pickupOrder + 1}',
          ),
    ];

    final error = dash.error ?? map.error;
    return Scaffold(
      body: Stack(children: [
        if (error != null && d == null)
          SafeArea(child: ErrorRetryView(error: error, onRetry: () {
            ref.invalidate(busDriverDashboardProvider);
            ref.invalidate(mapDataProvider);
          }))
        else if (d == null)
          StateView.loading()
        else
          EvaMap(
            // Built once per trip / once the bus position is known; GPS fixes only move the marker.
            key: ValueKey('broute-${trip?.id}-${busAt != null}-${stops.length}'),
            padding: const EdgeInsets.fromLTRB(40, 120, 40, 200),
            fitTo: [?busAt, ...stops.map((s) => s.point)],
            planned: route?.plannedPath.map((p) => LatLng(p.latitude, p.longitude)).toList() ?? const [],
            actual: route?.actualPath.map((p) => LatLng(p.latitude, p.longitude)).toList() ?? const [],
            markers: [...stops, if (busAt != null) EvaMarker(busAt, MarkerKind.bus)],
          ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: EvaCard(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Row(children: [
                const Icon(Icons.navigation_outlined, size: 20),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(trip == null ? tr.t('m.nav.route') : tripTitle(tr, trip), style: Theme.of(context).textTheme.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
                ),
                if (trip != null) StatusBadge(tripStatusLabel(tr, trip.status), tone: tripTone(trip.status)),
              ]),
            ),
          ),
        ),
        if (d != null)
          Positioned(
            left: 12,
            right: 12,
            bottom: 12,
            child: DecoratedBox(
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.card), boxShadow: const [BoxShadow(color: Colors.black38, blurRadius: 30)]),
              child: EvaCard(
                child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  if (trip == null)
                    Text(tr.t('trips.none'))
                  else if (isRunning(trip))
                    EtaTicker(tripId: trip.id, busId: trip.busId, child: NextStopBanner(tripId: trip.id))
                  else
                    Text(tripStatusLabel(tr, trip.status), style: Theme.of(context).textTheme.titleSmall),
                  if (busAt == null && bus != null) ...[
                    const SizedBox(height: 8),
                    StatusBadge(tr.t('map.noGpsVehicle'), tone: BadgeTone.warning),
                  ],
                ]),
              ),
            ),
          ),
      ]),
    );
  }
}
