import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/realtime/live_vehicle.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../data/employee_repository.dart';

/// Text and tone of the employee's ETA line (web: components/eta/EtaBanner.tsx, WorkerEta).
(String text, BadgeTone tone, bool live) workerEtaText(Translations tr, EmployeeTransport next, TripEta? eta, int? employeeId) {
  final t = tr.t;
  if (next.pickupStatus == 'PickedUp') return (t('eta.pickedUp'), BadgeTone.success, false);
  if (next.pickupStatus == 'Absent') return (t('eta.absent'), BadgeTone.destructive, false);
  final stop = employeeId == null ? null : eta?.stopOf(employeeId);
  if (eta != null && eta.status == 'Ok' && stop?.etaSeconds != null) {
    final s = stop!.etaSeconds!;
    if (s < 60) return (t('eta.arrivingNow'), BadgeTone.primary, true);
    return (t('eta.arrivesIn', {'min': etaMinutes(s)}), BadgeTone.primary, true);
  }
  if (eta != null && (eta.status == 'WaitingForGps' || eta.status == 'Stopped') && next.trip.status != 'Scheduled') {
    return (t('eta.waitingForGps'), BadgeTone.warning, false);
  }
  return ('${t('worker.departure')}: ${formatTime(next.trip.startTime, tr)}', BadgeTone.muted, false);
}

/// Refreshes the trip ETA every 20 s and whenever the bus sends a GPS fix (like the web's useTripEta).
class EtaTicker extends ConsumerStatefulWidget {
  const EtaTicker({super.key, required this.tripId, required this.busId, required this.child});
  final int tripId, busId;
  final Widget child;

  @override
  ConsumerState<EtaTicker> createState() => _EtaTickerState();
}

class _EtaTickerState extends ConsumerState<EtaTicker> {
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 20), (_) => ref.invalidate(tripEtaProvider(widget.tripId)));
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(liveVehicleProvider(('Bus', widget.busId)), (_, _) => ref.invalidate(tripEtaProvider(widget.tripId)));
    return widget.child;
  }
}

/// Yellow ETA banner at the top of the employee home and map.
class EtaBanner extends ConsumerWidget {
  const EtaBanner({super.key, required this.next, required this.employeeId, this.showProgress = true});
  final EmployeeTransport next;
  final int? employeeId;
  final bool showProgress;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final c = context.eva;
    final eta = ref.watch(tripEtaProvider(next.trip.id)).value;
    final live = ref.watch(liveVehicleProvider(('Bus', next.trip.busId)));
    final (text, tone, isLive) = workerEtaText(tr, next, eta, employeeId);
    final speed = live?.speedKmh ?? eta?.speedKmh;
    final stop = employeeId == null ? null : eta?.stopOf(employeeId!);
    final distance = stop?.distanceMeters;
    final sub = [
      if (isLive) tr.t('common.live'),
      if (speed != null && speed > 0) '${speed.round()} ${tr.t('m.unit.kmh')}',
      if (distance != null) '${(distance / 1000).toStringAsFixed(1)} ${tr.t('dash.km')}',
      if (!isLive && next.busLocation?.lastLocationAt != null) '${tr.t('map.lastUpdate')}: ${timeAgo(next.busLocation!.lastLocationAt, tr)}',
    ].join(' · ');
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.card),
        border: Border.all(color: c.primary.withValues(alpha: 0.35)),
        gradient: LinearGradient(colors: [c.primary.withValues(alpha: 0.18), c.card]),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          IconBox(Icons.directions_bus_rounded, tone: tone == BadgeTone.muted ? BadgeTone.primary : tone),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(text, key: const Key('eta-text'), style: Theme.of(context).textTheme.titleMedium),
              if (sub.isNotEmpty) ...[
                const SizedBox(height: 2),
                Row(children: [
                  if (isLive) ...[
                    Container(width: 8, height: 8, decoration: BoxDecoration(color: c.success, shape: BoxShape.circle)),
                    const SizedBox(width: 6),
                  ],
                  Expanded(child: Text(sub, style: Theme.of(context).textTheme.bodySmall, maxLines: 1, overflow: TextOverflow.ellipsis)),
                ]),
              ],
            ]),
          ),
        ]),
        if (showProgress && isLive && stop?.etaSeconds != null) ...[
          const SizedBox(height: 14),
          ClipRRect(
            borderRadius: BorderRadius.circular(9),
            child: LinearProgressIndicator(value: (1 - (stop!.etaSeconds! / 1800)).clamp(0.05, 1.0), minHeight: 6),
          ),
        ],
      ]),
    );
  }
}

/// Bus position: the latest live fix, else the last known position from the dashboard.
LatLng? busPoint(VehicleLocation? live, VehicleMap? last) {
  if (live != null) return LatLng(live.latitude, live.longitude);
  if (last?.latitude != null && last?.longitude != null) return LatLng(last!.latitude!, last.longitude!);
  return null;
}
