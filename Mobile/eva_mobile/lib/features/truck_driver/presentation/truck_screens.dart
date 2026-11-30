import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart' show DateFormat;
import 'package:latlong2/latlong.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/location/location_sharing.dart';
import '../../../core/location/sharing_flow.dart';
import '../../../core/models/models.dart';
import '../../../core/realtime/live_vehicle.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_map.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../driver/driver_widgets.dart';
import '../../employee/data/employee_repository.dart';
import '../../reports/presentation/my_reports_screen.dart';
import '../../shell/role_shell.dart';
import '../data/truck_driver_repository.dart';
import 'truck_widgets.dart';

const _emptyDash = TruckDriverDashboard(trucks: [], todayTrips: [], upcomingTrips: []);

LatLng? _point(GeoPoint? p) => p == null ? null : LatLng(p.latitude, p.longitude);

/// Where the truck is: the latest SignalR fix, else this phone's last sent fix, else the last known position.
LatLng? truckPosition(WidgetRef ref, Vehicle? truck) {
  if (truck == null) return null;
  final live = ref.watch(liveVehicleProvider((truck.vehicleType, truck.id)));
  if (live != null) return LatLng(live.latitude, live.longitude);
  final sharing = ref.watch(locationSharingProvider);
  if (sharing.sharing(truck.vehicleType, truck.id) && sharing.lastPoint != null) return sharing.lastPoint;
  final last = ref.watch(mapDataProvider).value?.vehicles.where((v) => v.vehicleType == truck.vehicleType && v.vehicleId == truck.id).firstOrNull;
  return last?.latitude == null ? null : LatLng(last!.latitude!, last.longitude!);
}

/// Truck driver home (design: truckdriver-home): current delivery with delay / delivered, location sharing, today's numbers.
class TruckHomeScreen extends ConsumerStatefulWidget {
  const TruckHomeScreen({super.key});

  @override
  ConsumerState<TruckHomeScreen> createState() => _TruckHomeScreenState();
}

class _TruckHomeScreenState extends ConsumerState<TruckHomeScreen> {
  bool _resumed = false;

  Future<void> _refresh() async {
    ref.invalidate(truckDriverDashboardProvider);
    ref.invalidate(mapDataProvider);
    await ref.read(truckDriverDashboardProvider.future).catchError((_) => _emptyDash);
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final dash = ref.watch(truckDriverDashboardProvider);
    final loaded = dash.value;
    if (loaded != null && !_resumed) {
      _resumed = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) resumeSharing(context, ref, loaded.trucks);
      });
    }
    final truck = loaded == null ? null : driverTruck(loaded);
    return Scaffold(
      appBar: HomeAppBar(showAlerts: true, subtitle: [t('role.truck'), if (truck != null) vehicleLabel(tr, truck)].join(' · ')),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: switch (dash) {
          AsyncValue(:final value?) => _HomeBody(d: value),
          AsyncError(:final error) => ListView(children: [SizedBox(height: 420, child: ErrorRetryView(error: error, onRetry: _refresh))]),
          _ => StateView.loading(),
        },
      ),
    );
  }
}

class _HomeBody extends ConsumerWidget {
  const _HomeBody({required this.d});
  final TruckDriverDashboard d;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final trip = currentDelivery(d);
    final truck = driverTruck(d);
    Widget stat(String value, String label) => Expanded(
          child: EvaCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(value, style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontFamily: kHeadingFont)),
              const SizedBox(height: 4),
              Text(label, style: Theme.of(context).textTheme.bodySmall),
            ]),
          ),
        );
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
        EvaCard(
          highlight: trip.running,
          onTap: () => context.push('/truck/delivery/${trip.id}'),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [
              Expanded(child: CapsLabel(t(trip.running ? 'm.truck.current' : 'm.truck.next'))),
              StatusBadge(truckStatusLabel(tr, trip.status), key: const Key('truck-status'), tone: tripTone(trip.status)),
            ]),
            const SizedBox(height: 14),
            DeliveryTimeline(trip: trip),
            if (trip.status == 'Delayed' && trip.statusNote != null) ...[
              const SizedBox(height: 10),
              Text(trip.statusNote!, style: TextStyle(color: context.eva.warningText, fontSize: 12)),
            ],
            const SizedBox(height: 14),
            CargoChip(trip: trip),
            const SizedBox(height: 14),
            TruckActions(trip: trip, truck: truck, showReport: false),
          ]),
        ),
      SharingCard(vehicle: truck, onToggle: (on) => toggleSharing(context, ref, truck!, on)),
      Row(children: [
        stat('${d.todayTrips.length}', t('truck.today')),
        const SizedBox(width: 12),
        stat('${d.completedToday}', t('truck.completed')),
      ]),
      if (d.plannedDistanceKmToday != null)
        EvaCard(child: Row(children: [
          const IconBox(Icons.route_outlined),
          const SizedBox(width: 12),
          Expanded(child: Text(t('dash.plannedDistance'), style: Theme.of(context).textTheme.bodySmall)),
          Text('${d.plannedDistanceKmToday!.toStringAsFixed(1)} ${t('dash.km')}', style: Theme.of(context).textTheme.titleMedium),
        ])),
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

/// Deliveries (design: truckdriver-deliveries): Today / Upcoming / Done → detail.
class TruckDeliveriesScreen extends ConsumerStatefulWidget {
  const TruckDeliveriesScreen({super.key});

  @override
  ConsumerState<TruckDeliveriesScreen> createState() => _TruckDeliveriesScreenState();
}

class _TruckDeliveriesScreenState extends ConsumerState<TruckDeliveriesScreen> {
  int _tab = 0; // today, upcoming, done

  Future<void> _refresh() async {
    ref.invalidate(truckDriverDashboardProvider);
    ref.invalidate(doneDeliveriesProvider);
    await ref.read(truckDriverDashboardProvider.future).catchError((_) => _emptyDash);
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final dash = ref.watch(truckDriverDashboardProvider);
    final AsyncValue<List<TruckTrip>> list = switch (_tab) {
      2 => ref.watch(doneDeliveriesProvider),
      1 => dash.whenData((d) => d.upcomingTrips),
      _ => dash.whenData((d) => d.todayTrips),
    };
    final today = DateFormat.MMMMEEEEd(tr.locale.languageCode == 'ar' ? 'ar' : 'en_GB').format(DateTime.now());
    return Scaffold(
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t('truck.deliveries')),
          Text(today, style: Theme.of(context).textTheme.bodySmall),
        ]),
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          children: [
            SegmentedButton<int>(
              showSelectedIcon: false,
              segments: [
                ButtonSegment(value: 0, label: Text(t('m.truck.tabToday'))),
                ButtonSegment(value: 1, label: Text(t('m.truck.tabUpcoming'))),
                ButtonSegment(value: 2, label: Text(t('m.bus.filterDone'))),
              ],
              selected: {_tab},
              onSelectionChanged: (s) => setState(() => _tab = s.first),
            ),
            const SizedBox(height: 12),
            switch (list) {
              AsyncData(:final value) when value.isEmpty =>
                SizedBox(height: 320, child: StateView.empty(title: t('m.truck.noDeliveries'), icon: Icons.inventory_2_outlined)),
              AsyncValue(:final value?) => Column(children: [
                  for (final trip in value) Padding(padding: const EdgeInsets.only(bottom: 12), child: DeliveryCard(trip: trip)),
                ]),
              AsyncError(:final error) => SizedBox(height: 360, child: ErrorRetryView(error: error, onRetry: _refresh)),
              _ => const SizedBox(height: 240, child: Center(child: CircularProgressIndicator())),
            },
          ],
        ),
      ),
    );
  }
}

/// One delivery (design: truckdriver-delivery-detail): map, status, from / to, planned time, cargo, actions.
class TruckDeliveryScreen extends ConsumerWidget {
  const TruckDeliveryScreen({super.key, required this.tripId});
  final int tripId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final trip = ref.watch(truckTripProvider(tripId));
    final d = ref.watch(truckDriverDashboardProvider).value;
    final truck = d?.trucks.where((x) => x.id == trip.value?.truckId).firstOrNull ??
        (trip.value == null ? null : Vehicle(trip.value!.truckId, 'Truck', trip.value!.truckPlateNumber, 0, null));
    return Scaffold(
      appBar: AppBar(
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(trip.value?.reference ?? '#$tripId'),
          Text(t('m.truck.detail'), style: Theme.of(context).textTheme.bodySmall),
        ]),
      ),
      body: switch (trip) {
        AsyncValue(:final value?) => _detail(context, ref, tr, value, truck),
        AsyncError(:final error) => ErrorRetryView(error: error, onRetry: () => ref.invalidate(truckTripProvider(tripId))),
        _ => StateView.loading(),
      },
    );
  }

  Widget _detail(BuildContext context, WidgetRef ref, Translations tr, TruckTrip trip, Vehicle? truck) {
    final t = tr.t;
    final theme = Theme.of(context);
    final from = _point(trip.origin), to = _point(trip.destination);
    final at = trip.done ? null : truckPosition(ref, truck);
    Widget field(String label, String value, {TextDirection? dir}) => Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: theme.textTheme.bodySmall),
            const SizedBox(height: 4),
            Text(value, textDirection: dir, style: theme.textTheme.titleSmall),
          ]),
        );
    return ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
      if (from != null || to != null || at != null)
        ClipRRect(
          borderRadius: BorderRadius.circular(Radii.card),
          child: SizedBox(
            height: 200,
            child: EvaMap(
              key: ValueKey('tdetail-${trip.id}-${at != null}'),
              interactive: false,
              padding: const EdgeInsets.all(36),
              fitTo: [?from, ?to, ?at],
              planned: [?from, ?to],
              markers: [if (from != null) EvaMarker(from, MarkerKind.stop), if (to != null) EvaMarker(to, MarkerKind.worker), if (at != null) EvaMarker(at, MarkerKind.truck)],
            ),
          ),
        ),
      const SizedBox(height: 12),
      EvaCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: CapsLabel(t('bus.status'))),
            StatusBadge(truckStatusLabel(tr, trip.status), key: const Key('detail-status'), tone: tripTone(trip.status)),
          ]),
          if (trip.statusNote != null && trip.status == 'Delayed') ...[
            const SizedBox(height: 8),
            Text(trip.statusNote!, style: TextStyle(color: context.eva.warningText, fontSize: 12)),
          ],
          const SizedBox(height: 14),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            field(t('field.origin'), trip.origin?.name ?? '—'),
            const SizedBox(width: 12),
            field(t('field.destination'), trip.destination?.name ?? '—'),
          ]),
          const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Divider()),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            field(t('m.truck.planned'), timeRange(tr, trip), dir: TextDirection.ltr),
            const SizedBox(width: 12),
            field(t('field.cargo'), trip.cargoDescription ?? '—'),
          ]),
          if (trip.actualStartTime != null) ...[
            const SizedBox(height: 12),
            Text('${t('m.truck.started')}: ${formatDateTime(trip.actualStartTime!, tr)}'
                '${trip.actualEndTime != null ? ' · ${t('m.truck.delivered')}: ${formatTime(trip.actualEndTime!, tr)}' : ''}',
                style: theme.textTheme.bodySmall),
          ],
        ]),
      ),
      const SizedBox(height: 16),
      TruckActions(trip: trip, truck: truck),
    ]);
  }
}

/// Route map (design: truckdriver-route): truck, origin, destination of the current delivery.
class TruckRouteScreen extends ConsumerWidget {
  const TruckRouteScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final dash = ref.watch(truckDriverDashboardProvider);
    final d = dash.value;
    final trip = d == null ? null : currentDelivery(d);
    final truck = d == null ? null : driverTruck(d);
    final at = truckPosition(ref, truck);
    final from = _point(trip?.origin), to = _point(trip?.destination);
    final route = trip == null ? null : ref.watch(mapDataProvider).value?.routes.where((r) => r.vehicleType == 'Truck' && r.tripId == trip.id).firstOrNull;
    final planned = route != null && route.plannedPath.length >= 2 ? route.plannedPath.map((p) => LatLng(p.latitude, p.longitude)).toList() : [?from, ?to];
    return Scaffold(
      body: Stack(children: [
        if (dash.error != null && d == null)
          SafeArea(child: ErrorRetryView(error: dash.error!, onRetry: () => ref.invalidate(truckDriverDashboardProvider)))
        else if (d == null)
          StateView.loading()
        else
          EvaMap(
            key: ValueKey('troute-${trip?.id}-${at != null}'),
            padding: const EdgeInsets.fromLTRB(40, 120, 40, 200),
            fitTo: [?at, ?from, ?to],
            planned: planned,
            actual: route?.actualPath.map((p) => LatLng(p.latitude, p.longitude)).toList() ?? const [],
            markers: [if (from != null) EvaMarker(from, MarkerKind.stop), if (to != null) EvaMarker(to, MarkerKind.worker), if (at != null) EvaMarker(at, MarkerKind.truck)],
          ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: EvaCard(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Row(children: [
                const Icon(Icons.navigation_outlined, size: 20),
                const SizedBox(width: 8),
                Expanded(child: Text(trip == null ? t('m.nav.route') : deliveryTitle(trip), style: Theme.of(context).textTheme.titleSmall, maxLines: 1, overflow: TextOverflow.ellipsis)),
                if (trip != null) StatusBadge(truckStatusLabel(tr, trip.status), tone: tripTone(trip.status)),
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
                onTap: trip == null ? null : () => context.push('/truck/delivery/${trip.id}'),
                child: trip == null
                    ? Text(t('trips.none'))
                    : Row(children: [
                        const IconBox(Icons.flag_outlined),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(trip.destination?.name ?? trip.reference, style: Theme.of(context).textTheme.titleSmall),
                            Text('${t('truck.plannedEnd')}: ${formatTime(trip.endTime, tr)}', style: Theme.of(context).textTheme.bodySmall),
                            if (at == null && truck != null) Text(t('map.noGpsVehicle'), style: TextStyle(color: context.eva.warningText, fontSize: 12)),
                          ]),
                        ),
                        const Icon(Icons.chevron_right_rounded),
                      ]),
              ),
            ),
          ),
      ]),
    );
  }
}

/// Reports tab: "My reports" with the truck driver's report types, linked to the truck and the current delivery.
class TruckReportsTab extends ConsumerWidget {
  const TruckReportsTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final d = ref.watch(truckDriverDashboardProvider).value;
    final truck = d == null ? null : driverTruck(d);
    return MyReportsScreen(types: truckDriverReportTypes, truckId: truck?.id, truckTripId: d == null ? null : currentDelivery(d)?.id);
  }
}
