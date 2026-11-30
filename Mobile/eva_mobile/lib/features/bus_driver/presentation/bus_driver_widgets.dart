import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../employee/data/employee_repository.dart';
import '../../notifications/data/notifications_repository.dart';
import '../data/bus_driver_repository.dart';

export '../../driver/driver_widgets.dart';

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

BadgeTone pickupTone(String status) => switch (status) {
      'PickedUp' || 'DroppedOff' => BadgeTone.success,
      'Absent' => BadgeTone.destructive,
      _ => BadgeTone.muted,
    };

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
