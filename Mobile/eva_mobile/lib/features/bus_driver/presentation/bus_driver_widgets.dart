import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/location/location_sharing.dart';
import '../../../core/models/models.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../employee/data/employee_repository.dart';
import '../../notifications/data/notifications_repository.dart';
import '../data/bus_driver_repository.dart';

/// Text of the driver's next-stop line (web: NextStopEta), or null when the trip is not running.
(String, bool live)? nextStopText(Translations tr, TripEta? eta) {
  if (eta == null || eta.status == 'NotRunning') return null;
  // Without a fresh GPS fix the server names no next stop; fall back to the first worker still waiting,
  // so "All pickups done" only shows when nobody is waiting.
  final waiting = [...eta.stops.where((s) => s.pickupStatus == 'Waiting')]..sort((a, b) => a.order.compareTo(b.order));
  final next = eta.stops.where((s) => s.employeeId == eta.nextStopEmployeeId).firstOrNull ?? waiting.firstOrNull;
  if (next == null) return (tr.t('eta.allPickedUp'), false);
  final stop = '${next.name} · ${next.pickupLocation}';
  if (eta.status == 'Ok' && next.etaSeconds != null) return (tr.t('eta.nextStop', {'stop': stop, 'min': etaMinutes(next.etaSeconds!)}), true);
  return (tr.t('eta.nextStopNoNumber', {'stop': stop}), false);
}

/// Yellow "Next stop: … · ~4 min" banner.
class NextStopBanner extends ConsumerWidget {
  const NextStopBanner({super.key, required this.tripId});
  final int tripId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final c = context.eva;
    final line = nextStopText(tr, ref.watch(tripEtaProvider(tripId)).value);
    if (line == null) return const SizedBox.shrink();
    return Container(
      key: const Key('next-stop'),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(color: c.primary.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(Radii.lg)),
      child: Row(children: [
        Icon(line.$2 ? Icons.near_me_outlined : Icons.satellite_alt_outlined, size: 20, color: c.primaryText),
        const SizedBox(width: 10),
        Expanded(child: Text(line.$1, style: TextStyle(color: c.primaryText, fontWeight: FontWeight.w600))),
      ]),
    );
  }
}

String tripTitle(Translations tr, BusTrip trip) => trip.routeName?.isNotEmpty == true ? trip.routeName! : '${tr.t('field.bus')} ${trip.busPlateNumber} · #${trip.id}';

BadgeTone tripTone(String status) => switch (status) {
      'InProgress' => BadgeTone.primary,
      'Delayed' => BadgeTone.warning,
      'Completed' => BadgeTone.success,
      'Cancelled' => BadgeTone.destructive,
      _ => BadgeTone.muted,
    };

String tripStatusLabel(Translations tr, String status) => tr.has('tripStatus.$status') ? tr.t('tripStatus.$status') : status;

BadgeTone pickupTone(String status) => switch (status) {
      'PickedUp' || 'DroppedOff' => BadgeTone.success,
      'Absent' => BadgeTone.destructive,
      _ => BadgeTone.muted,
    };

/// Location-sharing card with a switch (design: busdriver-home "Sharing location · Last sent 4 s ago").
class SharingCard extends ConsumerWidget {
  const SharingCard({super.key, required this.vehicle, required this.onToggle});
  final Vehicle? vehicle;
  final ValueChanged<bool> onToggle;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final c = context.eva;
    final s = ref.watch(locationSharingProvider);
    final v = vehicle;
    final on = v != null && s.sharing(v.vehicleType, v.id);
    final subtitle = v == null
        ? t('trips.noVehicle')
        : !on
            ? '${t('field.bus')} ${v.plateNumber}'
            : s.lastSentAt == null
                ? t('m.gps.waitingFix')
                : t('m.gps.lastSentAgo', {'ago': timeAgo(s.lastSentAt, tr)});
    return EvaCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          IconBox(on ? Icons.satellite_alt_rounded : Icons.location_off_outlined, tone: on ? BadgeTone.success : BadgeTone.muted),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(on ? t('gps.sharing') : t('m.gps.off'), style: Theme.of(context).textTheme.titleSmall),
              Text(subtitle, style: Theme.of(context).textTheme.bodySmall),
            ]),
          ),
          Switch(
            key: const Key('gps-switch'),
            value: on || (v != null && s.status == SharingStatus.starting && s.vehicleId == v.id),
            onChanged: v == null || s.status == SharingStatus.starting ? null : onToggle,
          ),
        ]),
        if (on && s.error != null) ...[
          const SizedBox(height: 8),
          Text(errorText(tr, s.error!), style: TextStyle(color: c.destructiveText, fontSize: 12)),
        ],
      ]),
    );
  }
}

/// One worker of the pickup list: order, name, stop, status or the ✓ / ✗ buttons.
class PickupRow extends StatelessWidget {
  const PickupRow({super.key, required this.worker, required this.tr, required this.running, required this.busy, required this.onSet, this.highlight = false, this.eta});
  final TripEmployee worker;
  final Translations tr;
  final bool running, busy, highlight;
  final String? eta;
  final void Function(String status) onSet;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    final theme = Theme.of(context);
    final waiting = worker.pickupStatus == 'Waiting';
    final sub = [worker.pickupLocation, ?eta].where((s) => s.isNotEmpty).join(' · ');
    return Container(
      key: Key('worker-${worker.employeeId}'),
      color: highlight ? c.primary.withValues(alpha: 0.08) : null,
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(children: [
        Initials('${worker.pickupOrder + 1}', size: 36, highlight: highlight),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(worker.name, style: theme.textTheme.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
            Text(sub, style: theme.textTheme.bodySmall, maxLines: 2, overflow: TextOverflow.ellipsis),
          ]),
        ),
        const SizedBox(width: 8),
        if (busy)
          const SizedBox(width: 24, height: 24, child: CircularProgressIndicator(strokeWidth: 2))
        else if (waiting && running) ...[
          _Square(key: Key('pick-${worker.employeeId}'), icon: Icons.check_rounded, tone: BadgeTone.success, tooltip: tr.t('trips.pickedUp'), onTap: () => onSet('PickedUp')),
          const SizedBox(width: 8),
          _Square(key: Key('absent-${worker.employeeId}'), icon: Icons.person_off_outlined, tone: BadgeTone.destructive, tooltip: tr.t('trips.absent'), onTap: () => onSet('Absent')),
        ] else
          InkWell(
            borderRadius: BorderRadius.circular(99),
            onTap: running && !waiting ? () => _change(context) : null,
            child: StatusBadge(tr.t(pickupStatusKey(worker.pickupStatus)), tone: pickupTone(worker.pickupStatus)),
          ),
      ]),
    );
  }

  /// Done rows: switch between Picked up / Absent / Dropped off (as on the web).
  Future<void> _change(BuildContext context) async {
    final next = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(padding: const EdgeInsets.fromLTRB(20, 8, 20, 8), child: Text('${tr.t('m.bus.changeStatus')} · ${worker.name}', style: Theme.of(ctx).textTheme.titleMedium)),
          for (final s in const ['PickedUp', 'Absent', 'DroppedOff'].where((s) => s != worker.pickupStatus))
            ListTile(title: Text(tr.t(pickupStatusKey(s))), leading: Icon(s == 'Absent' ? Icons.person_off_outlined : Icons.check_circle_outline), onTap: () => Navigator.pop(ctx, s)),
        ]),
      ),
    );
    if (next != null) onSet(next);
  }
}

class _Square extends StatelessWidget {
  const _Square({super.key, required this.icon, required this.tone, required this.tooltip, required this.onTap});
  final IconData icon;
  final BadgeTone tone;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    final (bg, fg) = tone == BadgeTone.success ? (c.success.withValues(alpha: 0.15), c.successText) : (c.destructive.withValues(alpha: 0.15), c.destructiveText);
    return Tooltip(
      message: tooltip,
      child: Material(
        color: bg,
        borderRadius: BorderRadius.circular(Radii.lg),
        child: InkWell(borderRadius: BorderRadius.circular(Radii.lg), onTap: onTap, child: SizedBox(width: 48, height: 44, child: Icon(icon, color: fg))),
      ),
    );
  }
}

/// Result of the delay sheet.
class DelayChoice {
  const DelayChoice(this.reasonKey, this.minutes, this.note);
  final String reasonKey; // bus.traffic | bus.blocked | bus.delayed | bus.breakdown
  final int? minutes;
  final String note;
  bool get breakdown => reasonKey == 'bus.breakdown';

  /// Status note sent to the API (max 300 chars), e.g. "Heavy Traffic · +10 min · Accident on Salah Salem".
  String statusNote(Translations tr) {
    final parts = [tr.t(reasonKey), if (minutes != null) tr.t('m.bus.plusMin', {'n': minutes}), if (note.trim().isNotEmpty) note.trim()];
    final s = parts.join(' · ');
    return s.length > 300 ? s.substring(0, 300) : s;
  }
}

/// "Update Bus Status" sheet (design: busdriver-delay-sheet): reason, expected delay, note.
class DelaySheet extends ConsumerStatefulWidget {
  const DelaySheet({super.key});

  static Future<DelayChoice?> show(BuildContext context) =>
      showModalBottomSheet<DelayChoice>(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => const DelaySheet());

  @override
  ConsumerState<DelaySheet> createState() => _DelaySheetState();
}

class _DelaySheetState extends ConsumerState<DelaySheet> {
  static const _reasons = [
    ('bus.traffic', Icons.traffic_outlined),
    ('bus.blocked', Icons.block_rounded),
    ('bus.delayed', Icons.schedule_rounded),
    ('bus.breakdown', Icons.build_outlined),
  ];
  String _reason = 'bus.traffic';
  int? _minutes = 10;
  final _note = TextEditingController();

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translationsProvider).t;
    final c = context.eva;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(20, 0, 20, 24), children: [
        Text(t('bus.update.title'), style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 4),
        Text(t('m.bus.delaySub'), style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 16),
        for (final (key, icon) in _reasons)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: EvaCard(
              key: Key('reason-$key'),
              highlight: _reason == key,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              onTap: () => setState(() => _reason = key),
              child: Row(children: [
                IconBox(icon, tone: key == 'bus.breakdown' ? BadgeTone.destructive : BadgeTone.warning, size: 36),
                const SizedBox(width: 12),
                Expanded(child: Text(t(key), style: Theme.of(context).textTheme.titleSmall)),
                Icon(_reason == key ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, color: _reason == key ? c.primary : c.mutedForeground),
              ]),
            ),
          ),
        if (_reason != 'bus.breakdown') ...[
          const SizedBox(height: 8),
          CapsLabel(t('m.bus.expectedDelay')),
          const SizedBox(height: 8),
          Wrap(spacing: 8, children: [
            for (final m in const [5, 10, 15, 30])
              ChoiceChip(label: Text(t('m.bus.plusMin', {'n': m})), selected: _minutes == m, onSelected: (sel) => setState(() => _minutes = sel ? m : null)),
          ]),
        ],
        const SizedBox(height: 16),
        CapsLabel(t('m.bus.note')),
        const SizedBox(height: 8),
        TextField(key: const Key('delay-note'), controller: _note, maxLength: 200, decoration: const InputDecoration(counterText: '')),
        const SizedBox(height: 16),
        EvaButton(
          key: const Key('delay-send'),
          label: _reason == 'bus.breakdown' ? t('bus.breakdown') : t('m.bus.send'),
          icon: _reason == 'bus.breakdown' ? Icons.build_rounded : Icons.send_rounded,
          style: _reason == 'bus.breakdown' ? EvaButtonStyle.destructive : EvaButtonStyle.primary,
          onPressed: () => Navigator.pop(context, DelayChoice(_reason, _reason == 'bus.breakdown' ? null : _minutes, _note.text)),
        ),
      ]),
    );
  }
}

/// Employee ids whose pickup status is being saved (shows a spinner on their row).
class PickupBusy extends Notifier<Set<int>> {
  @override
  Set<int> build() => const {};
  void set(int id, bool busy) => state = busy ? {...state, id} : ({...state}..remove(id));
}

final pickupBusyProvider = NotifierProvider<PickupBusy, Set<int>>(PickupBusy.new);

/// Marks a worker picked up / absent / dropped off, then refreshes the list and the ETA.
Future<void> markPickup(BuildContext context, WidgetRef ref, BusTrip trip, int employeeId, String status) async {
  final busy = ref.read(pickupBusyProvider.notifier);
  busy.set(employeeId, true);
  try {
    await runTripAction(context, ref, () => ref.read(busDriverRepositoryProvider).setPickup(trip.id, employeeId, status));
    ref.invalidate(tripEtaProvider(trip.id));
  } finally {
    busy.set(employeeId, false);
  }
}

/// Runs an API action, shows its error in a SnackBar and refreshes the driver's data. Returns true on success.
Future<bool> runTripAction(BuildContext context, WidgetRef ref, Future<void> Function() action, {String? success}) async {
  final messenger = ScaffoldMessenger.of(context);
  final tr = ref.read(translationsProvider);
  try {
    await action();
    if (success != null) messenger.showSnackBar(SnackBar(content: Text(success)));
    return true;
  } catch (e) {
    messenger.showSnackBar(SnackBar(content: Text(errorText(tr, e))));
    return false;
  } finally {
    ref.invalidate(busDriverDashboardProvider);
    ref.invalidate(mapDataProvider);
  }
}
