import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/realtime/live_vehicle.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_map.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../driver/driver_widgets.dart';
import '../../employee/data/employee_repository.dart';
import '../../reports/presentation/report_labels.dart';
import '../data/admin_repository.dart';
import 'admin_manage_screens.dart';

/// Live map (design: admin-map): every bus and truck with its last / live position, filter, search, vehicle card.
class AdminMapScreen extends ConsumerStatefulWidget {
  const AdminMapScreen({super.key});

  @override
  ConsumerState<AdminMapScreen> createState() => _AdminMapScreenState();
}

class _AdminMapScreenState extends ConsumerState<AdminMapScreen> {
  String? _type; // null all, Bus, Truck
  String _search = '';
  (String, int)? _selected;

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final map = ref.watch(mapDataProvider);
    final all = map.value?.vehicles ?? const <VehicleMap>[];
    // Latest SignalR fix of each vehicle, else its last known position.
    LatLng? at(VehicleMap v) {
      final live = ref.watch(liveVehicleProvider((v.vehicleType, v.vehicleId)));
      if (live != null) return LatLng(live.latitude, live.longitude);
      return v.latitude == null ? null : LatLng(v.latitude!, v.longitude!);
    }

    final q = _search.trim().toLowerCase();
    final shown = all
        .where((v) => _type == null || v.vehicleType == _type)
        .where((v) => q.isEmpty || v.plateNumber.toLowerCase().contains(q) || (v.driverName?.toLowerCase().contains(q) ?? false))
        .toList();
    final points = {for (final v in shown) (v.vehicleType, v.vehicleId): at(v)};
    final selected = shown.where((v) => (v.vehicleType, v.vehicleId) == _selected).firstOrNull;
    final buses = all.where((v) => v.vehicleType == 'Bus').length;

    return Scaffold(
      body: Stack(children: [
        if (map.error != null && map.value == null)
          SafeArea(child: ErrorRetryView(error: map.error!, onRetry: () => ref.invalidate(mapDataProvider)))
        else if (map.value == null)
          StateView.loading()
        else
          EvaMap(
            key: ValueKey('amap-${_type ?? 'all'}-$q-${points.values.where((p) => p != null).length}'),
            padding: const EdgeInsets.fromLTRB(48, 170, 48, 220),
            fitTo: [for (final p in points.values) ?p],
            markers: [
              for (final v in shown)
                if (points[(v.vehicleType, v.vehicleId)] case final p?)
                  EvaMarker(p, v.vehicleType == 'Truck' ? MarkerKind.truck : MarkerKind.bus, onTap: () => setState(() => _selected = (v.vehicleType, v.vehicleId))),
            ],
          ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Material(color: Colors.transparent, child: SearchField(hint: t('m.admin.findVehicle'), onChanged: (v) => setState(() => _search = v))),
              const SizedBox(height: 8),
              Wrap(spacing: 8, children: [
                for (final (type, label) in [(null, '${t('common.all')} · ${all.length}'), ('Bus', '${t('m.admin.buses')} · $buses'), ('Truck', '${t('m.admin.trucks')} · ${all.length - buses}')])
                  ChoiceChip(label: Text(label), selected: _type == type, onSelected: (_) => setState(() => _type = type)),
              ]),
            ]),
          ),
        ),
        if (selected != null)
          Positioned(
            left: 12,
            right: 12,
            bottom: 12,
            child: _VehicleCard(v: selected, hasPosition: points[(selected.vehicleType, selected.vehicleId)] != null, onClose: () => setState(() => _selected = null)),
          ),
      ]),
    );
  }
}

class _VehicleCard extends ConsumerWidget {
  const _VehicleCard({required this.v, required this.hasPosition, required this.onClose});
  final VehicleMap v;
  final bool hasPosition;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final live = ref.watch(liveVehicleProvider((v.vehicleType, v.vehicleId)));
    final speed = live?.speedKmh ?? v.speedKmh;
    final last = live?.recordedAt ?? v.lastLocationAt;
    final fresh = last != null && DateTime.now().toUtc().difference(last) < const Duration(minutes: 2);
    return DecoratedBox(
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(Radii.card), boxShadow: const [BoxShadow(color: Colors.black38, blurRadius: 30)]),
      child: EvaCard(
        key: const Key('vehicle-card'),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            IconBox(v.vehicleType == 'Truck' ? Icons.local_shipping_outlined : Icons.directions_bus_outlined),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text([v.plateNumber, ?v.driverName].join(' · '), style: Theme.of(context).textTheme.titleSmall),
                Text(
                  [
                    if (v.currentTripStatus != null) tripStatusLabel(tr, v.currentTripStatus!),
                    if (speed != null && speed > 0) '${speed.round()} ${t('m.unit.kmh')}',
                    hasPosition && last != null ? t('m.admin.updatedAgo', {'ago': timeAgo(last, tr)}) : t('m.admin.noGps'),
                  ].join(' · '),
                  style: Theme.of(context).textTheme.bodySmall,
                ),
              ]),
            ),
            if (fresh) StatusBadge(t('common.live'), tone: BadgeTone.primary),
            IconButton(onPressed: onClose, icon: const Icon(Icons.close_rounded)),
          ]),
          const SizedBox(height: 10),
          Row(children: [
            Expanded(child: EvaButton(label: t('m.nav.messages'), icon: Icons.chat_bubble_outline_rounded, style: EvaButtonStyle.secondary, compact: true, onPressed: () => context.push('/messages'))),
            const SizedBox(width: 10),
            Expanded(child: EvaButton(label: t('nav.trips'), icon: Icons.alt_route_rounded, style: EvaButtonStyle.secondary, compact: true, onPressed: () => context.push('/admin/trips'))),
          ]),
        ]),
      ),
    );
  }
}

/// All reports (design: admin-reports): status filter, search → report detail with the admin actions.
class AdminReportsScreen extends ConsumerStatefulWidget {
  const AdminReportsScreen({super.key});

  @override
  ConsumerState<AdminReportsScreen> createState() => _AdminReportsScreenState();
}

class _AdminReportsScreenState extends ConsumerState<AdminReportsScreen> {
  String _search = '';
  String? _status = 'Open';
  bool _mine = false;

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    return AdminListScaffold<Report>(
      title: t('nav.reports'),
      list: ref.watch(adminReportsProvider((path: '/api/reports', search: _search, filters: filtersOf({'status': _status, 'assignedToMe': _mine ? 'true' : null})))),
      onSearch: (v) => setState(() => _search = v),
      onRefresh: () => ref.invalidate(adminReportsProvider),
      chips: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [
          for (final s in const [null, 'Open', 'Assigned', 'InProgress', 'Resolved', 'Closed', 'Rejected'])
            Padding(
              padding: const EdgeInsetsDirectional.only(end: 8),
              child: ChoiceChip(label: Text(s == null ? t('common.all') : reportStatusText(tr, s)), selected: _status == s, onSelected: (_) => setState(() => _status = s)),
            ),
          FilterChip(label: Text(t('m.admin.assignToMe')), selected: _mine, onSelected: (v) => setState(() => _mine = v)),
        ]),
      ),
      row: (context, r) => AdminRow(
        key: Key('report-${r.id}'),
        onTap: () => context.push('/report/${r.id}'),
        leading: IconBox(Icons.description_outlined, tone: priorityTone(r.priority)),
        title: '#${r.id} · ${r.title}',
        subtitle: [
          reportTypeText(tr, r.type),
          ?r.busPlateNumber,
          ?r.truckPlateNumber,
          ?r.createdByName,
          timeAgo(r.createdAt, tr),
          if (r.attachmentCount > 0) '${t('field.attachments')}: ${r.attachmentCount}',
        ].join(' · '),
        trailing: StatusBadge(reportStatusText(tr, r.status), tone: reportStatusTone(r.status)),
      ),
    );
  }
}
