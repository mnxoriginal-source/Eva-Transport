import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/realtime/live_vehicle.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_map.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../messages/data/messages_repository.dart';
import '../../notifications/data/notifications_repository.dart';
import '../../shell/role_shell.dart';
import '../data/employee_repository.dart';
import 'employee_widgets.dart';

/// Employee home (design: employee-home): live ETA, mini map, next bus, driver, quick messages.
class EmployeeHomeScreen extends ConsumerWidget {
  const EmployeeHomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final dash = ref.watch(employeeDashboardProvider);
    final company = dash.value?.employee?.companyName;

    Future<void> refresh() async {
      ref.invalidate(employeeDashboardProvider);
      ref.invalidate(mapDataProvider);
      final next = ref.read(employeeDashboardProvider).value?.nextTrip;
      if (next != null) ref.invalidate(tripEtaProvider(next.trip.id));
      await ref.read(employeeDashboardProvider.future).catchError((_) => const EmployeeDashboard(upcomingTrips: [], unreadNotifications: 0));
    }

    return Scaffold(
      appBar: HomeAppBar(subtitle: [tr.t('role.worker'), ?company].join(' · ')),
      body: RefreshIndicator(
        onRefresh: refresh,
        child: switch (dash) {
          AsyncValue(:final value?) => _Body(d: value),
          AsyncError(:final error) => ListView(children: [SizedBox(height: 420, child: ErrorRetryView(error: error, onRetry: refresh))]),
          _ => StateView.loading(),
        },
      ),
    );
  }
}

class _Body extends ConsumerWidget {
  const _Body({required this.d});
  final EmployeeDashboard d;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final next = d.nextTrip;
    final children = <Widget>[
      if (d.employee == null) EvaCard(child: Text(t('dash.notLinked'), style: TextStyle(color: context.eva.warningText))),
      if (next == null) ...[
        EvaCard(
          child: Row(children: [
            const IconBox(Icons.event_busy_rounded, tone: BadgeTone.muted),
            const SizedBox(width: 12),
            Expanded(child: Text(t('dash.noTrip'), style: Theme.of(context).textTheme.titleSmall)),
          ]),
        ),
        if (d.upcomingTrips.isNotEmpty) _Upcoming(trips: d.upcomingTrips),
      ] else ...[
        EtaTicker(tripId: next.trip.id, busId: next.trip.busId, child: EtaBanner(next: next, employeeId: d.employee?.id)),
        _MiniMap(next: next, employee: d.employee),
        _NextBusCard(next: next, employee: d.employee),
        _QuickMessages(driverUserId: next.trip.busDriverUserId),
        if (d.upcomingTrips.isNotEmpty) _Upcoming(trips: d.upcomingTrips),
      ],
      if (next == null) _QuickMessages(driverUserId: null),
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

class _MiniMap extends ConsumerWidget {
  const _MiniMap({required this.next, required this.employee});
  final EmployeeTransport next;
  final EmployeeInfo? employee;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final live = ref.watch(liveVehicleProvider(('Bus', next.trip.busId)));
    final bus = busPoint(live, next.busLocation);
    final me = employee?.pickupLatitude != null ? LatLng(employee!.pickupLatitude!, employee!.pickupLongitude!) : null;
    final route = ref.watch(mapDataProvider).value?.routes.where((r) => r.tripId == next.trip.id).firstOrNull;
    return ClipRRect(
      borderRadius: BorderRadius.circular(Radii.card),
      child: SizedBox(
        height: 170,
        child: Stack(children: [
          EvaMap(
            // Created once per trip (and once the first position is known); later GPS fixes only move the marker.
            key: ValueKey('mini-${next.trip.id}-${bus != null}-${me != null}'),
            interactive: false,
            fitTo: [?bus, ?me],
            padding: const EdgeInsets.all(48),
            planned: route?.plannedPath.map((p) => LatLng(p.latitude, p.longitude)).toList() ?? const [],
            markers: [
              if (bus != null) EvaMarker(bus, MarkerKind.bus),
              if (me != null) EvaMarker(me, MarkerKind.me),
            ],
          ),
          Positioned.fill(child: Material(type: MaterialType.transparency, child: InkWell(onTap: () => context.go('/employee/map')))),
        ]),
      ),
    );
  }
}

class _NextBusCard extends ConsumerWidget {
  const _NextBusCard({required this.next, required this.employee});
  final EmployeeTransport next;
  final EmployeeInfo? employee;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final theme = Theme.of(context);
    final c = context.eva;
    final trip = next.trip;
    final tone = switch (next.pickupStatus) { 'PickedUp' => BadgeTone.success, 'Absent' => BadgeTone.destructive, _ => BadgeTone.warning };
    final driver = trip.busDriverName ?? '—';
    final initials = driver.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).take(2).map((p) => p[0].toUpperCase()).join();

    return EvaCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: CapsLabel(t('worker.nextbus'))),
          StatusBadge(t(pickupStatusKey(next.pickupStatus)), tone: tone),
        ]),
        const SizedBox(height: 12),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(t('worker.departure'), style: theme.textTheme.bodySmall),
              Text(formatTime(trip.startTime, tr), style: theme.textTheme.headlineSmall?.copyWith(fontFamily: kHeadingFont)),
            ]),
          ),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(t('worker.stop'), style: theme.textTheme.bodySmall),
              Text(employee?.pickupLocation ?? '—', style: theme.textTheme.titleSmall),
            ]),
          ),
        ]),
        if (trip.statusNote != null) ...[
          const SizedBox(height: 8),
          Text(trip.statusNote!, style: TextStyle(color: c.warningText, fontSize: 12)),
        ],
        const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Divider()),
        Row(children: [
          Initials(initials.isEmpty ? '?' : initials),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(driver, style: theme.textTheme.titleSmall),
              Text('${t('field.bus')} ${trip.busPlateNumber} · ${tripStatusText(tr, trip.status)}', style: theme.textTheme.bodySmall),
            ]),
          ),
          if (trip.busDriverPhone != null)
            _RoundAction(
              icon: Icons.call_rounded,
              tooltip: trip.busDriverPhone!,
              tone: BadgeTone.success,
              onTap: () => launchUrl(Uri(scheme: 'tel', path: trip.busDriverPhone)),
            ),
          if (trip.busDriverUserId != null) ...[
            const SizedBox(width: 8),
            _RoundAction(
              icon: Icons.chat_bubble_outline_rounded,
              tooltip: t('m.nav.messages'),
              onTap: () async {
                final conv = await ref.read(messagesRepositoryProvider).start([trip.busDriverUserId!]);
                if (context.mounted) context.push('/chat/${conv.id}');
              },
            ),
          ],
        ]),
      ]),
    );
  }
}

String tripStatusText(Translations tr, String status) => tr.has('tripStatus.$status') ? tr.t('tripStatus.$status') : status;

class _RoundAction extends StatelessWidget {
  const _RoundAction({required this.icon, required this.tooltip, required this.onTap, this.tone = BadgeTone.muted});
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final BadgeTone tone;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    final (bg, fg) = tone == BadgeTone.success ? (c.success.withValues(alpha: 0.15), c.successText) : (c.secondary, c.foreground);
    return Tooltip(
      message: tooltip,
      child: Material(
        color: bg,
        borderRadius: BorderRadius.circular(Radii.lg),
        child: InkWell(
          borderRadius: BorderRadius.circular(Radii.lg),
          onTap: onTap,
          child: SizedBox(width: 48, height: 48, child: Icon(icon, color: fg, size: 22)),
        ),
      ),
    );
  }
}

/// One-tap messages to the driver of the next trip (web: QuickMessage.tsx), with a confirmation.
class _QuickMessages extends ConsumerWidget {
  const _QuickMessages({required this.driverUserId});
  final String? driverUserId;

  static const _items = [
    ('qm.late', Icons.schedule_rounded),
    ('qm.stop', Icons.back_hand_outlined),
    ('qm.absent', Icons.cancel_outlined),
    ('qm.issue', Icons.warning_amber_rounded),
  ];

  Future<void> _send(BuildContext context, WidgetRef ref, String key) async {
    final t = ref.read(translationsProvider).t;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t('qm.confirm.title')),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t('qm.confirm.desc')),
          const SizedBox(height: 12),
          Text('"${t(key)}"', style: TextStyle(color: context.eva.primaryText, fontWeight: FontWeight.w600)),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(t('qm.confirm.no'))),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(t('qm.confirm.yes'))),
        ],
      ),
    );
    if (ok != true || !context.mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(messagesRepositoryProvider).start([driverUserId!], message: t(key));
      ref.invalidate(conversationsProvider);
      messenger.showSnackBar(SnackBar(content: Text('${t('qm.sent')} "${t(key)}"')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(ref.read(translationsProvider), e))));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final enabled = driverUserId != null;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      CapsLabel(t('qm.title')),
      const SizedBox(height: 8),
      if (!enabled) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(t('qm.noDriver'), style: Theme.of(context).textTheme.bodySmall)),
      GridView.count(
        crossAxisCount: 2,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        mainAxisSpacing: 8,
        crossAxisSpacing: 8,
        childAspectRatio: 2.9,
        children: [
          for (final (key, icon) in _items)
            Opacity(
              opacity: enabled ? 1 : 0.5,
              child: OutlinedButton.icon(
                key: Key('qm-$key'),
                onPressed: enabled ? () => _send(context, ref, key) : null,
                icon: Icon(icon, size: 18),
                label: Text(t(key), maxLines: 2, overflow: TextOverflow.ellipsis),
                style: OutlinedButton.styleFrom(
                  alignment: AlignmentDirectional.centerStart,
                  foregroundColor: context.eva.foreground,
                  backgroundColor: context.eva.secondary.withValues(alpha: 0.5),
                  side: BorderSide(color: context.eva.border),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg)),
                ),
              ),
            ),
        ],
      ),
    ]);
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
              Expanded(child: Text('${formatDateTime(u.startTime, tr)} · ${u.busPlateNumber}')),
            ]),
          ),
      ]),
    );
  }
}
