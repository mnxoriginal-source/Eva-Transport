import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../driver/driver_widgets.dart';
import '../../truck_driver/presentation/truck_widgets.dart';
import '../data/admin_repository.dart';
import 'admin_manage_screens.dart';

/// Trips (design: admin-trips): bus trips and deliveries – Today / Live / Delayed / Done, search, new trip.
class AdminTripsScreen extends ConsumerStatefulWidget {
  const AdminTripsScreen({super.key});

  @override
  ConsumerState<AdminTripsScreen> createState() => _AdminTripsScreenState();
}

class _AdminTripsScreenState extends ConsumerState<AdminTripsScreen> {
  int _filter = 0; // today, live, delayed, done
  String _search = '';

  String get _filters {
    final now = DateTime.now();
    final day = DateTime(now.year, now.month, now.day);
    return switch (_filter) {
      1 => 'status=InProgress',
      2 => 'status=Delayed',
      3 => 'status=Completed',
      _ => filtersOf({'from': day.toUtc().toIso8601String(), 'to': day.add(const Duration(days: 1)).toUtc().toIso8601String()}),
    };
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final filters = _filters;
    final bus = ref.watch(busTripsProvider((path: '/api/bus-trips', search: _search, filters: filters)));
    final truck = ref.watch(truckTripsProvider((path: '/api/truck-trips', search: _search, filters: filters)));
    final buses = bus.value?.items ?? const <BusTrip>[];
    final trucks = truck.value?.items ?? const <TruckTrip>[];
    final rows = <(DateTime, Widget)>[
      for (final b in buses) (b.startTime, _busRow(context, tr, b)),
      for (final d in trucks) (d.startTime, _truckRow(context, tr, d)),
    ]..sort((a, b) => _filter == 3 ? b.$1.compareTo(a.$1) : a.$1.compareTo(b.$1));
    final error = bus.error ?? truck.error;
    return Scaffold(
      appBar: AppBar(title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(t('nav.trips')),
        Text('${t('m.admin.busTrips')}: ${buses.length} · ${t('m.admin.deliveries')}: ${trucks.length}', style: Theme.of(context).textTheme.bodySmall),
      ])),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('new-trip'),
        onPressed: () => NewTripSheet.show(context),
        icon: const Icon(Icons.add_rounded),
        label: Text(t('m.admin.newTrip')),
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(busTripsProvider);
          ref.invalidate(truckTripsProvider);
        },
        child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(16, 4, 16, 96), children: [
          SearchField(hint: t('m.admin.search'), onChanged: (v) => setState(() => _search = v)),
          const SizedBox(height: 10),
          Wrap(spacing: 8, children: [
            for (final (i, key) in const [(0, 'm.truck.tabToday'), (1, 'm.admin.live'), (2, 'm.admin.delayed'), (3, 'm.admin.done')])
              ChoiceChip(label: Text(t(key)), selected: _filter == i, onSelected: (_) => setState(() => _filter = i)),
          ]),
          const SizedBox(height: 12),
          if (error != null && rows.isEmpty)
            SizedBox(height: 320, child: ErrorRetryView(error: error, onRetry: () => ref.invalidate(busTripsProvider)))
          else if (bus.isLoading && truck.isLoading)
            const SizedBox(height: 200, child: Center(child: CircularProgressIndicator()))
          else if (rows.isEmpty)
            SizedBox(height: 280, child: StateView.empty(title: t('m.admin.noResults'), icon: Icons.alt_route_rounded))
          else
            EvaCard(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
              child: Column(children: [
                for (var i = 0; i < rows.length; i++) ...[if (i > 0) const Divider(), rows[i].$2],
              ]),
            ),
        ]),
      ),
    );
  }

  Widget _row(BuildContext context, IconData icon, String title, String sub, String status, String statusText) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(children: [
          IconBox(icon, tone: status == 'Completed' ? BadgeTone.success : BadgeTone.primary),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: Theme.of(context).textTheme.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis),
              Text(sub, style: Theme.of(context).textTheme.bodySmall, maxLines: 2),
            ]),
          ),
          const SizedBox(width: 8),
          StatusBadge(statusText, tone: tripTone(status)),
        ]),
      );

  Widget _busRow(BuildContext context, Translations tr, BusTrip b) => _row(
        context,
        Icons.directions_bus_outlined,
        b.routeName?.isNotEmpty == true ? '${b.routeName} · #${b.id}' : '${tr.t('field.bus')} #${b.id}',
        '${formatDateTime(b.startTime, tr)} – ${formatTime(b.endTime, tr)} · ${b.busPlateNumber}${b.busDriverName != null ? ' · ${b.busDriverName}' : ''} · ${tr.t('m.admin.workersN', {'n': b.employeeCount})}',
        b.status,
        tripStatusLabel(tr, b.status),
      );

  Widget _truckRow(BuildContext context, Translations tr, TruckTrip d) => _row(
        context,
        Icons.local_shipping_outlined,
        '${d.reference} · ${deliveryTitle(d)}',
        '${formatDateTime(d.startTime, tr)} – ${formatTime(d.endTime, tr)} · ${d.truckPlateNumber}${d.truckDriverName != null ? ' · ${d.truckDriverName}' : ''}',
        d.status,
        truckStatusLabel(tr, d.status),
      );
}

/// "New trip" sheet: bus (its driver drives), route name, date, start / end, workers in pickup order (POST /api/bus-trips).
class NewTripSheet extends ConsumerStatefulWidget {
  const NewTripSheet({super.key});

  static Future<void> show(BuildContext context) =>
      showModalBottomSheet<void>(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => const NewTripSheet());

  @override
  ConsumerState<NewTripSheet> createState() => _NewTripSheetState();
}

class _NewTripSheetState extends ConsumerState<NewTripSheet> {
  final _route = TextEditingController();
  FleetVehicle? _bus;
  late DateTime _day = DateTime.now();
  TimeOfDay _start = TimeOfDay.fromDateTime(DateTime.now().add(const Duration(minutes: 30)));
  TimeOfDay _end = TimeOfDay.fromDateTime(DateTime.now().add(const Duration(minutes: 90)));
  final _workers = <int>[];
  bool _busy = false;
  String? _error;

  static const _activeOnly = 'isActive=true';

  @override
  void dispose() {
    _route.dispose();
    super.dispose();
  }

  DateTime _at(TimeOfDay t) => DateTime(_day.year, _day.month, _day.day, t.hour, t.minute);

  Future<void> _create() async {
    final tr = ref.read(translationsProvider);
    final messenger = ScaffoldMessenger.of(context);
    if (_bus == null) return setState(() => _error = '${tr.t('field.bus')}: ${tr.t('common.required')}');
    final start = _at(_start), end = _at(_end);
    if (!end.isAfter(start)) return setState(() => _error = tr.t('m.admin.endAfterStart'));
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(adminRepositoryProvider).createBusTrip({
        'routeName': _route.text.trim().isEmpty ? null : _route.text.trim(),
        'busId': _bus!.id,
        'busDriverId': _bus!.drivers.isEmpty ? null : _bus!.drivers.first.$1,
        'startTime': start.toUtc().toIso8601String(),
        'endTime': end.toUtc().toIso8601String(),
        'employeeIds': _workers,
      });
      ref.invalidate(busTripsProvider);
      ref.invalidate(managerDashboardProvider);
      if (mounted) Navigator.pop(context);
      messenger.showSnackBar(SnackBar(content: Text(tr.t('m.admin.tripCreated'))));
    } catch (e) {
      setState(() => _error = errorText(tr, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final buses = ref.watch(fleetProvider((path: '/api/buses', search: '', filters: _activeOnly))).value?.items ?? const <FleetVehicle>[];
    final employees = ref.watch(employeesProvider((path: '/api/employees', search: '', filters: _activeOnly))).value?.items ?? const <EmployeeRow>[];
    Widget timeButton(String label, TimeOfDay value, ValueChanged<TimeOfDay> set) => Expanded(
          child: OutlinedButton(
            onPressed: () async {
              final picked = await showTimePicker(context: context, initialTime: value);
              if (picked != null) setState(() => set(picked));
            },
            child: Text('$label ${value.format(context)}'),
          ),
        );
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(20, 0, 20, 24), children: [
        Text(t('m.admin.newTrip'), style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 16),
        CapsLabel(t('field.bus')),
        const SizedBox(height: 8),
        DropdownButtonFormField<int>(
          key: const Key('trip-bus'),
          initialValue: _bus?.id,
          items: [
            for (final b in buses)
              DropdownMenuItem(value: b.id, child: Text([b.plateNumber, if (b.drivers.isNotEmpty) b.drivers.first.$2].join(' · '), overflow: TextOverflow.ellipsis)),
          ],
          onChanged: (id) => setState(() => _bus = buses.where((b) => b.id == id).firstOrNull),
        ),
        const SizedBox(height: 14),
        CapsLabel(t('m.admin.routeName')),
        const SizedBox(height: 8),
        TextField(key: const Key('trip-route'), controller: _route, maxLength: 100, decoration: const InputDecoration(counterText: '')),
        const SizedBox(height: 14),
        CapsLabel(t('m.admin.date')),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          icon: const Icon(Icons.event_outlined, size: 18),
          label: Text(formatDateTime(_at(_start), tr).split(',').first),
          onPressed: () async {
            final picked = await showDatePicker(context: context, initialDate: _day, firstDate: DateTime.now().subtract(const Duration(days: 1)), lastDate: DateTime.now().add(const Duration(days: 365)));
            if (picked != null) setState(() => _day = picked);
          },
        ),
        const SizedBox(height: 8),
        Row(children: [
          timeButton(t('field.start'), _start, (v) => _start = v),
          const SizedBox(width: 8),
          timeButton(t('field.end'), _end, (v) => _end = v),
        ]),
        const SizedBox(height: 14),
        CapsLabel(t('m.admin.pickWorkers')),
        const SizedBox(height: 4),
        for (final e in employees)
          CheckboxListTile(
            key: Key('trip-worker-${e.id}'),
            contentPadding: EdgeInsets.zero,
            dense: true,
            value: _workers.contains(e.id),
            title: Text(_workers.contains(e.id) ? '${_workers.indexOf(e.id) + 1}. ${e.name}' : e.name),
            subtitle: Text(e.pickupLocation, maxLines: 1, overflow: TextOverflow.ellipsis),
            onChanged: (on) => setState(() => on == true ? _workers.add(e.id) : _workers.remove(e.id)),
          ),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: TextStyle(color: context.eva.destructiveText))),
        const SizedBox(height: 16),
        EvaButton(key: const Key('trip-create'), label: t('common.create'), icon: Icons.add_rounded, loading: _busy, onPressed: _create),
      ]),
    );
  }
}
