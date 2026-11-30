import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../employee/data/employee_repository.dart';
import '../data/bus_driver_repository.dart';
import 'bus_driver_widgets.dart';

/// Worker pickup list of the current trip (design: busdriver-workers): In order / Waiting / Done, ✓ picked up, ✗ absent.
class BusWorkersScreen extends ConsumerStatefulWidget {
  const BusWorkersScreen({super.key});

  @override
  ConsumerState<BusWorkersScreen> createState() => _BusWorkersScreenState();
}

class _BusWorkersScreenState extends ConsumerState<BusWorkersScreen> {
  int _filter = 0; // 0 in order, 1 waiting, 2 done

  Future<void> _refresh() async {
    ref.invalidate(busDriverDashboardProvider);
    await ref.read(busDriverDashboardProvider.future).catchError((_) => const BusDriverDashboard(buses: [], upcomingTrips: []));
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final dash = ref.watch(busDriverDashboardProvider);
    final trip = dash.value?.currentTrip;
    final counts = PickupCounts.of(trip);
    return Scaffold(
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t('bus.picklist')),
          if (trip != null)
            Text(t('m.bus.summary', {'picked': counts.pickedUp, 'absent': counts.absent, 'left': counts.waiting}),
                style: Theme.of(context).textTheme.bodySmall, maxLines: 1, overflow: TextOverflow.ellipsis),
        ]),
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: switch (dash) {
          AsyncData() when trip == null => ListView(children: [SizedBox(height: 420, child: StateView.empty(title: t('trips.none'), icon: Icons.groups_outlined))]),
          AsyncData() => _list(context, tr, trip!),
          AsyncError(:final error) => ListView(children: [SizedBox(height: 420, child: ErrorRetryView(error: error, onRetry: _refresh))]),
          _ => StateView.loading(),
        },
      ),
    );
  }

  Widget _list(BuildContext context, Translations tr, BusTrip trip) {
    final t = tr.t;
    final busy = ref.watch(pickupBusyProvider);
    final running = isRunning(trip);
    final eta = running ? ref.watch(tripEtaProvider(trip.id)).value : null;
    final all = [...?trip.employees]..sort((a, b) => a.pickupOrder.compareTo(b.pickupOrder));
    final items = switch (_filter) {
      1 => all.where((e) => e.pickupStatus == 'Waiting').toList(),
      2 => all.where((e) => e.pickupStatus != 'Waiting').toList(),
      _ => all,
    };
    final nextId = eta?.nextStopEmployeeId ?? all.where((e) => e.pickupStatus == 'Waiting').firstOrNull?.employeeId;

    String? timeOf(TripEmployee w) {
      if (w.pickedUpAt != null) return formatTime(w.pickedUpAt!, tr);
      final s = eta?.stopOf(w.employeeId)?.etaSeconds;
      if (eta?.status == 'Ok' && s != null) return '~${formatTime(DateTime.now().add(Duration(seconds: s)), tr)}';
      return null;
    }

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: [
        SegmentedButton<int>(
          showSelectedIcon: false,
          segments: [
            ButtonSegment(value: 0, label: Text(t('m.bus.filterOrder'))),
            ButtonSegment(value: 1, label: Text(t('trips.waiting'))),
            ButtonSegment(value: 2, label: Text(t('m.bus.filterDone'))),
          ],
          selected: {_filter},
          onSelectionChanged: (s) => setState(() => _filter = s.first),
        ),
        const SizedBox(height: 12),
        if (!running && trip.status == 'Scheduled')
          Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(t('m.bus.startToMark'), style: Theme.of(context).textTheme.bodySmall)),
        if (items.isEmpty)
          SizedBox(height: 300, child: StateView.empty(title: _filter == 1 ? t('m.bus.allPicked') : t('common.empty'), icon: Icons.groups_outlined))
        else
          EvaCard(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
            child: Column(children: [
              for (var i = 0; i < items.length; i++) ...[
                if (i > 0) const Divider(height: 1),
                PickupRow(
                  worker: items[i],
                  tr: tr,
                  running: running,
                  busy: busy.contains(items[i].employeeId),
                  highlight: running && items[i].employeeId == nextId,
                  eta: timeOf(items[i]),
                  onSet: (s) => markPickup(context, ref, trip, items[i].employeeId, s),
                ),
              ],
            ]),
          ),
      ],
    );
  }
}
