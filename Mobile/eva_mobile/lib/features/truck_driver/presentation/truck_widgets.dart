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
import '../../driver/driver_widgets.dart';
import '../../employee/data/employee_repository.dart';
import '../../reports/presentation/report_sheet.dart';
import '../data/truck_driver_repository.dart';

/// Truck wording: "On the road" / "Delivered" (design), other states as on the web.
String truckStatusLabel(Translations tr, String status) => tr.has('m.truck.status.$status') ? tr.t('m.truck.status.$status') : tripStatusLabel(tr, status);

/// "6th of October → Ring Road" (or the reference when the places have no names).
String deliveryTitle(TruckTrip t) {
  final from = t.origin?.name, to = t.destination?.name;
  if (from == null && to == null) return t.reference;
  return '${from ?? '—'} → ${to ?? '—'}';
}

String timeRange(Translations tr, TruckTrip t) => '${formatTime(t.startTime, tr)} – ${formatTime(t.endTime, tr)}';

/// From / To timeline (design: truckdriver-home).
class DeliveryTimeline extends ConsumerWidget {
  const DeliveryTimeline({super.key, required this.trip});
  final TruckTrip trip;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final c = context.eva;
    final theme = Theme.of(context);
    Widget stop(Color dot, String label, String place) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Container(width: 14, height: 14, decoration: BoxDecoration(color: dot, shape: BoxShape.circle, border: Border.all(color: c.card, width: 2))),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(label, style: theme.textTheme.bodySmall),
              Text(place, style: theme.textTheme.titleSmall),
            ]),
          ),
        ]);
    return Column(children: [
      stop(c.mutedForeground, tr.t('m.truck.from', {'time': formatTime(trip.startTime, tr)}), trip.origin?.name ?? '—'),
      const SizedBox(height: 12),
      stop(c.primary, tr.t('m.truck.to', {'time': formatTime(trip.endTime, tr)}), trip.destination?.name ?? '—'),
    ]);
  }
}

/// Cargo + reference chip.
class CargoChip extends StatelessWidget {
  const CargoChip({super.key, required this.trip});
  final TruckTrip trip;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(color: c.secondary, borderRadius: BorderRadius.circular(Radii.lg)),
      child: Row(children: [
        const Icon(Icons.inventory_2_outlined, size: 18),
        const SizedBox(width: 10),
        Expanded(child: Text([if (trip.cargoDescription?.isNotEmpty == true) trip.cargoDescription!, trip.reference].join(' · '), maxLines: 2, overflow: TextOverflow.ellipsis)),
      ]),
    );
  }
}

/// One delivery in the list (design: truckdriver-deliveries).
class DeliveryCard extends ConsumerWidget {
  const DeliveryCard({super.key, required this.trip});
  final TruckTrip trip;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final theme = Theme.of(context);
    final muted = theme.textTheme.bodySmall;
    return EvaCard(
      key: Key('delivery-${trip.id}'),
      onTap: () => context.push('/truck/delivery/${trip.id}'),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(child: Text(deliveryTitle(trip), style: theme.textTheme.titleMedium)),
          const SizedBox(width: 8),
          StatusBadge(truckStatusLabel(tr, trip.status), tone: tripTone(trip.status)),
        ]),
        if (trip.cargoDescription?.isNotEmpty == true) ...[
          const SizedBox(height: 8),
          Row(children: [const Icon(Icons.inventory_2_outlined, size: 16), const SizedBox(width: 6), Expanded(child: Text(trip.cargoDescription!, style: muted))]),
        ],
        const SizedBox(height: 8),
        Row(children: [
          const Icon(Icons.schedule_rounded, size: 16),
          const SizedBox(width: 6),
          Text('${trip.startTime.toLocal().day}/${trip.startTime.toLocal().month} · ', style: muted),
          Text(timeRange(tr, trip), textDirection: TextDirection.ltr, style: muted),
          const SizedBox(width: 14),
          const Icon(Icons.description_outlined, size: 16),
          const SizedBox(width: 6),
          Expanded(child: Text(trip.reference, style: muted, maxLines: 1, overflow: TextOverflow.ellipsis)),
          const Icon(Icons.chevron_right_rounded),
        ]),
      ]),
    );
  }
}

/// Start / delay / resume / delivered / report for one delivery (web TruckDriverDashboard actions + design buttons).
class TruckActions extends ConsumerStatefulWidget {
  const TruckActions({super.key, required this.trip, required this.truck, this.showReport = true});
  final TruckTrip trip;
  final Vehicle? truck;
  final bool showReport;

  @override
  ConsumerState<TruckActions> createState() => _TruckActionsState();
}

class _TruckActionsState extends ConsumerState<TruckActions> {
  bool _busy = false;

  TruckDriverRepository get _repo => ref.read(truckDriverRepositoryProvider);

  Future<bool> _run(Future<void> Function() action, {String? success}) async {
    final messenger = ScaffoldMessenger.of(context);
    final tr = ref.read(translationsProvider);
    setState(() => _busy = true);
    try {
      await action();
      if (success != null) messenger.showSnackBar(SnackBar(content: Text(success)));
      return true;
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(tr, e))));
      return false;
    } finally {
      ref.invalidate(truckDriverDashboardProvider);
      ref.invalidate(truckTripProvider(widget.trip.id));
      ref.invalidate(doneDeliveriesProvider);
      ref.invalidate(mapDataProvider);
      if (mounted) setState(() => _busy = false);
    }
  }

  String _updated(Translations tr, String status) => '${tr.t('bus.status.updated')} ${truckStatusLabel(tr, status)}';

  Future<void> _start() async {
    final tr = ref.read(translationsProvider);
    final ok = await _run(() => _repo.setStatus(widget.trip.id, 'InProgress'), success: _updated(tr, 'InProgress'));
    final truck = widget.truck;
    if (ok && truck != null && !ref.read(locationSharingProvider).sharing(truck.vehicleType, truck.id) && mounted) {
      await toggleSharing(context, ref, truck, true);
    }
  }

  Future<void> _delay() async {
    final tr = ref.read(translationsProvider);
    final choice = await DelaySheet.show(context, titleKey: 'm.truck.updateTitle', subtitleKey: 'm.truck.delaySub');
    if (choice == null) return;
    final trip = widget.trip;
    if (choice.breakdown) {
      await _run(
        () => _repo.reportBreakdown(
          trip,
          title: tr.t('bus.breakdownTitle', {'plate': trip.truckPlateNumber}),
          description: [tr.t('bus.breakdownDesc', {'id': trip.reference}), if (choice.note.trim().isNotEmpty) choice.note.trim()].join('\n'),
          delayNote: choice.statusNote(tr),
        ),
        success: tr.t('trips.breakdownReported'),
      );
    } else {
      await _run(() => _repo.setStatus(trip.id, 'Delayed', note: choice.statusNote(tr)), success: _updated(tr, 'Delayed'));
    }
  }

  Future<void> _delivered() async {
    final tr = ref.read(translationsProvider);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(tr.t('m.truck.deliveredConfirm', {'ref': widget.trip.reference})),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(tr.t('common.cancel'))),
          TextButton(key: const Key('delivered-confirm'), onPressed: () => Navigator.pop(ctx, true), child: Text(tr.t('m.truck.delivered'))),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final done = await _run(() => _repo.setStatus(widget.trip.id, 'Completed'), success: tr.t('m.truck.deliveredDone'));
    // The truck is off duty when no other delivery is running → stop sharing.
    if (done) {
      final d = await ref.read(truckDriverDashboardProvider.future).catchError((_) => const TruckDriverDashboard(trucks: [], todayTrips: [], upcomingTrips: []));
      if ([d.currentTrip, ...d.todayTrips].every((t) => t == null || !t.running)) await ref.read(locationSharingProvider.notifier).stop();
    }
  }

  Future<void> _report() async {
    final t = ref.read(translationsProvider).t;
    final messenger = ScaffoldMessenger.of(context);
    final sent = await ReportSheet.show(context, types: truckDriverReportTypes, truckId: widget.trip.truckId, truckTripId: widget.trip.id);
    if (sent) messenger.showSnackBar(SnackBar(content: Text(t('reports.submitted'))));
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final trip = widget.trip;
    final children = <Widget>[];
    if (trip.status == 'Scheduled') {
      children.add(EvaButton(key: const Key('truck-start'), label: t('m.truck.start'), icon: Icons.play_arrow_rounded, loading: _busy, onPressed: _start));
    } else if (trip.running) {
      if (trip.status == 'Delayed') {
        children.add(EvaButton(
          key: const Key('truck-resume'),
          label: t('trips.resume'),
          icon: Icons.check_circle_outline_rounded,
          style: EvaButtonStyle.secondary,
          onPressed: _busy ? null : () => _run(() => _repo.setStatus(trip.id, 'InProgress'), success: _updated(tr, 'InProgress')),
        ));
      }
      children.add(Row(children: [
        Expanded(child: EvaButton(key: const Key('truck-delay'), label: t('m.bus.delay'), icon: Icons.schedule_rounded, style: EvaButtonStyle.warning, onPressed: _busy ? null : _delay)),
        const SizedBox(width: 10),
        Expanded(child: EvaButton(key: const Key('truck-delivered'), label: t('m.truck.delivered'), icon: Icons.flag_outlined, loading: _busy, onPressed: _delivered)),
      ]));
    }
    if (widget.showReport && !trip.done) {
      children.add(Row(children: [
        if (trip.status == 'Scheduled') ...[
          Expanded(child: EvaButton(label: t('m.bus.delay'), icon: Icons.schedule_rounded, style: EvaButtonStyle.outline, onPressed: _busy ? null : _delay)),
          const SizedBox(width: 10),
        ],
        Expanded(child: EvaButton(key: const Key('truck-report'), label: t('m.nav.report'), icon: Icons.warning_amber_rounded, style: EvaButtonStyle.outline, onPressed: _report)),
      ]));
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      for (var i = 0; i < children.length; i++) ...[if (i > 0) const SizedBox(height: 10), children[i]],
    ]);
  }
}
