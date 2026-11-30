import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/location/location_sharing.dart';
import '../../../core/location/sharing_flow.dart';
import '../../../core/models/models.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../employee/data/employee_repository.dart';
import '../../employee/presentation/employee_widgets.dart';
import '../../shell/role_shell.dart';
import '../data/bus_driver_repository.dart';
import 'bus_driver_widgets.dart';

/// The bus the driver shares the location of: the current trip's bus, else the first assigned bus.
Vehicle? driverBus(BusDriverDashboard d) {
  final trip = d.currentTrip;
  if (trip == null) return d.buses.firstOrNull;
  return d.buses.where((b) => b.id == trip.busId).firstOrNull ?? Vehicle(trip.busId, 'Bus', trip.busPlateNumber, 0, null);
}

/// Bus driver home (design: busdriver-home): today's trip with start / delay / finish, next stop, location sharing,
/// the first workers of the pickup list and upcoming trips.
class BusHomeScreen extends ConsumerStatefulWidget {
  const BusHomeScreen({super.key});

  @override
  ConsumerState<BusHomeScreen> createState() => _BusHomeScreenState();
}

class _BusHomeScreenState extends ConsumerState<BusHomeScreen> {
  bool _resumed = false;

  Future<void> _refresh() async {
    ref.invalidate(busDriverDashboardProvider);
    ref.invalidate(mapDataProvider);
    final trip = ref.read(busDriverDashboardProvider).value?.currentTrip;
    if (trip != null) ref.invalidate(tripEtaProvider(trip.id));
    await ref.read(busDriverDashboardProvider.future).catchError((_) => const BusDriverDashboard(buses: [], upcomingTrips: []));
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final dash = ref.watch(busDriverDashboardProvider);
    // Sharing was on when the app was closed → switch it back on once (permission permitting).
    final loaded = dash.value;
    if (loaded != null && !_resumed) {
      _resumed = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) resumeSharing(context, ref, loaded.buses);
      });
    }
    final bus = dash.value == null ? null : driverBus(dash.value!);
    return Scaffold(
      appBar: HomeAppBar(showAlerts: true, subtitle: [tr.t('role.bus'), if (bus != null) '${tr.t('field.bus')} ${bus.plateNumber}'].join(' · ')),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: switch (dash) {
          AsyncValue(:final value?) => _Body(d: value),
          AsyncError(:final error) => ListView(children: [SizedBox(height: 420, child: ErrorRetryView(error: error, onRetry: _refresh))]),
          _ => StateView.loading(),
        },
      ),
    );
  }
}

class _Body extends ConsumerWidget {
  const _Body({required this.d});
  final BusDriverDashboard d;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final trip = d.currentTrip;
    final bus = driverBus(d);
    final children = <Widget>[
      if (d.driver == null) EvaCard(child: Text(t('dash.notLinked'), style: TextStyle(color: context.eva.warningText))),
      if (trip == null)
        EvaCard(
          child: Row(children: [
            const IconBox(Icons.event_busy_rounded, tone: BadgeTone.muted),
            const SizedBox(width: 12),
            Expanded(child: Text(t('trips.none'), style: Theme.of(context).textTheme.titleSmall)),
          ]),
        )
      else
        _TripCard(trip: trip, bus: bus),
      SharingCard(vehicle: bus, onToggle: (on) => toggleSharing(context, ref, bus!, on)),
      if (trip != null && (trip.employees?.isNotEmpty ?? false)) _PickupPreview(trip: trip),
      if (d.upcomingTrips.isNotEmpty) _Upcoming(trips: d.upcomingTrips),
    ];
    return ListView.separated(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      itemCount: children.length,
      separatorBuilder: (_, _) => const SizedBox(height: 12),
      itemBuilder: (_, i) => children[i],
    );
  }
}

class _TripCard extends ConsumerStatefulWidget {
  const _TripCard({required this.trip, required this.bus});
  final BusTrip trip;
  final Vehicle? bus;

  @override
  ConsumerState<_TripCard> createState() => _TripCardState();
}

class _TripCardState extends ConsumerState<_TripCard> {
  bool _busy = false;

  BusDriverRepository get _repo => ref.read(busDriverRepositoryProvider);

  Future<void> _run(Future<void> Function() action, {String? success}) async {
    setState(() => _busy = true);
    try {
      await runTripAction(context, ref, action, success: success);
      ref.invalidate(tripEtaProvider(widget.trip.id));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _updated(Translations tr, String status) => '${tr.t('bus.status.updated')} ${tripStatusLabel(tr, status)}';

  Future<void> _start() async {
    final tr = ref.read(translationsProvider);
    await _run(() => _repo.setStatus(widget.trip.id, 'InProgress'), success: _updated(tr, 'InProgress'));
    // Starting the trip is when workers need the bus position: offer to switch sharing on.
    final bus = widget.bus;
    if (bus != null && !ref.read(locationSharingProvider).sharing(bus.vehicleType, bus.id) && mounted) await toggleSharing(context, ref, bus, true);
  }

  Future<void> _delay() async {
    final tr = ref.read(translationsProvider);
    final choice = await DelaySheet.show(context);
    if (choice == null) return;
    final trip = widget.trip;
    if (choice.breakdown) {
      await _run(
        () => _repo.reportBreakdown(
          trip,
          title: tr.t('bus.breakdownTitle', {'plate': trip.busPlateNumber}),
          description: [tr.t('bus.breakdownDesc', {'id': trip.id}), if (choice.note.trim().isNotEmpty) choice.note.trim()].join('\n'),
          delayNote: choice.statusNote(tr),
        ),
        success: tr.t('trips.breakdownReported'),
      );
    } else {
      await _run(() => _repo.setStatus(trip.id, 'Delayed', note: choice.statusNote(tr)), success: _updated(tr, 'Delayed'));
    }
  }

  Future<void> _finish() async {
    final tr = ref.read(translationsProvider);
    final waiting = PickupCounts.of(widget.trip).waiting;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(tr.t('m.bus.finishConfirm')),
        content: waiting > 0 ? Text(tr.t('m.bus.finishWaiting', {'n': waiting})) : null,
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(tr.t('common.cancel'))),
          TextButton(key: const Key('finish-confirm'), onPressed: () => Navigator.pop(ctx, true), child: Text(tr.t('trips.complete'))),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    var done = false;
    await _run(() async {
      await _repo.setStatus(widget.trip.id, 'Completed');
      done = true;
    });
    if (done) {
      await ref.read(locationSharingProvider.notifier).stop();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(tr.t('m.bus.finished'))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final c = context.eva;
    final theme = Theme.of(context);
    final trip = widget.trip;
    final running = isRunning(trip);
    final counts = PickupCounts.of(trip);
    // Each fix this phone sends moves the bus → refresh the next-stop ETA.
    ref.listen(locationSharingProvider.select((s) => s.sent), (_, _) => ref.invalidate(tripEtaProvider(trip.id)));

    return EvaCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        CapsLabel(t('m.bus.todayTrip')),
        const SizedBox(height: 8),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(tripTitle(tr, trip), style: theme.textTheme.titleMedium),
              // Times read left to right in Arabic too (otherwise "21:19 – 22:32" shows reversed).
              Text('${formatTime(trip.startTime, tr)} – ${formatTime(trip.endTime, tr)}', textDirection: TextDirection.ltr, style: theme.textTheme.bodySmall),
            ]),
          ),
          StatusBadge(tripStatusLabel(tr, trip.status), key: const Key('trip-status'), tone: tripTone(trip.status)),
        ]),
        if (trip.status == 'Delayed' && trip.statusNote != null) ...[
          const SizedBox(height: 6),
          Text(trip.statusNote!, style: TextStyle(color: c.warningText, fontSize: 12)),
        ],
        if (counts.total > 0) ...[
          const SizedBox(height: 14),
          Row(children: [
            Expanded(child: Text(t('bus.progress'), style: theme.textTheme.bodySmall)),
            Text(t('m.bus.progress', {'done': counts.done, 'total': counts.total, 'left': counts.waiting}), style: theme.textTheme.bodySmall?.copyWith(color: c.foreground)),
          ]),
          const SizedBox(height: 8),
          ClipRRect(borderRadius: BorderRadius.circular(9), child: LinearProgressIndicator(value: counts.progress, minHeight: 6)),
        ],
        if (running) ...[
          const SizedBox(height: 14),
          EtaTicker(tripId: trip.id, busId: trip.busId, child: NextStopBanner(tripId: trip.id)),
        ],
        const SizedBox(height: 14),
        if (trip.status == 'Scheduled')
          EvaButton(key: const Key('trip-start'), label: t('trips.start'), icon: Icons.play_arrow_rounded, loading: _busy, onPressed: _start)
        else if (running) ...[
          if (trip.status == 'Delayed') ...[
            EvaButton(
              key: const Key('trip-resume'),
              label: t('trips.resume'),
              icon: Icons.check_circle_outline_rounded,
              style: EvaButtonStyle.secondary,
              onPressed: _busy ? null : () => _run(() => _repo.setStatus(trip.id, 'InProgress'), success: _updated(tr, 'InProgress')),
            ),
            const SizedBox(height: 8),
          ],
          Row(children: [
            Expanded(
              child: EvaButton(key: const Key('trip-delay'), label: t('m.bus.delay'), icon: Icons.schedule_rounded, style: EvaButtonStyle.warning, onPressed: _busy ? null : _delay),
            ),
            const SizedBox(width: 10),
            Expanded(child: EvaButton(key: const Key('trip-finish'), label: t('m.bus.finish'), icon: Icons.flag_outlined, loading: _busy, onPressed: _finish)),
          ]),
        ],
      ]),
    );
  }
}

/// First workers still to pick up (the next stop highlighted) + "See all".
class _PickupPreview extends ConsumerWidget {
  const _PickupPreview({required this.trip});
  final BusTrip trip;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final busy = ref.watch(pickupBusyProvider);
    final eta = ref.watch(tripEtaProvider(trip.id)).value;
    final all = [...trip.employees!]..sort((a, b) => a.pickupOrder.compareTo(b.pickupOrder));
    final waiting = all.where((e) => e.pickupStatus == 'Waiting');
    final shown = [...waiting, ...all.where((e) => e.pickupStatus != 'Waiting').toList().reversed].take(3).toList();
    final nextId = eta?.nextStopEmployeeId ?? waiting.firstOrNull?.employeeId;
    return EvaCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: CapsLabel(tr.t('bus.picklist'))),
          TextButton(key: const Key('see-all'), onPressed: () => context.go('/bus/workers'), child: Text(tr.t('m.bus.seeAll'))),
        ]),
        if (waiting.isEmpty) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text(tr.t('m.bus.allPicked'), style: Theme.of(context).textTheme.bodySmall)),
        for (var i = 0; i < shown.length; i++) ...[
          if (i > 0) const Divider(height: 1),
          PickupRow(
            worker: shown[i],
            tr: tr,
            running: isRunning(trip),
            busy: busy.contains(shown[i].employeeId),
            highlight: isRunning(trip) && shown[i].employeeId == nextId,
            onSet: (s) => markPickup(context, ref, trip, shown[i].employeeId, s),
          ),
        ],
      ]),
    );
  }
}

class _Upcoming extends ConsumerWidget {
  const _Upcoming({required this.trips});
  final List<BusTrip> trips;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    return EvaCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        CapsLabel(tr.t('trips.upcoming')),
        const SizedBox(height: 8),
        for (final u in trips)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Row(children: [
              const Icon(Icons.schedule_rounded, size: 16),
              const SizedBox(width: 8),
              Expanded(child: Text('${formatDateTime(u.startTime, tr)} · ${tripTitle(tr, u)}', maxLines: 1, overflow: TextOverflow.ellipsis)),
              Text('${u.employeeCount}', style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(width: 4),
              const Icon(Icons.groups_outlined, size: 16),
            ]),
          ),
      ]),
    );
  }
}
