import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart' show DateFormat;

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../notifications/data/notifications_repository.dart';
import '../../reports/presentation/report_labels.dart';
import '../../shell/role_shell.dart';
import '../data/admin_repository.dart';
import 'admin_trips_screen.dart';

/// KPI tile (design: admin-dashboard).
class KpiTile extends StatelessWidget {
  const KpiTile({super.key, required this.icon, required this.value, required this.label, this.badge, this.tone = BadgeTone.primary, this.onTap});
  final IconData icon;
  final String value, label;
  final String? badge;
  final BadgeTone tone;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return EvaCard(
      onTap: onTap,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          IconBox(icon, tone: tone),
          const SizedBox(width: 8),
          Expanded(
            child: badge == null
                ? const SizedBox.shrink()
                : Text(badge!, textAlign: TextAlign.end, maxLines: 1, overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: context.eva.successText, fontWeight: FontWeight.w600, fontSize: 13)),
          ),
        ]),
        const SizedBox(height: 12),
        Text(value, style: theme.textTheme.headlineMedium?.copyWith(fontFamily: kHeadingFont)),
        Text(label, style: theme.textTheme.bodySmall, maxLines: 1, overflow: TextOverflow.ellipsis),
      ]),
    );
  }
}

IconData notificationIcon(String type) => switch (type) {
      'Trip' => Icons.directions_bus_rounded,
      'Message' => Icons.chat_bubble_outline_rounded,
      'Report' || 'ReportUpdate' => Icons.description_outlined,
      'Vehicle' => Icons.build_outlined,
      'Assignment' => Icons.task_alt_rounded,
      _ => Icons.campaign_outlined,
    };

/// Admin dashboard: KPIs, recent activity, new trip / broadcast.
class AdminDashboardScreen extends ConsumerWidget {
  const AdminDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final dash = ref.watch(managerDashboardProvider);
    Future<void> refresh() async {
      ref.invalidate(managerDashboardProvider);
      ref.invalidate(notificationsProvider);
      await ref.read(managerDashboardProvider.future).then((_) {}, onError: (_) {}); // errors show in the screen
    }

    return Scaffold(
      appBar: HomeAppBar(showAlerts: true, subtitle: t('m.admin.subtitle')),
      body: RefreshIndicator(
        onRefresh: refresh,
        child: switch (dash) {
          AsyncValue(:final value?) => ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(16, 8, 16, 24), children: [
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 12,
                crossAxisSpacing: 12,
                childAspectRatio: 1.25,
                children: [
                  KpiTile(icon: Icons.groups_outlined, value: '${value.totalEmployees}', label: t('admin.totalworkers'), badge: t('m.admin.activeN', {'n': value.activeEmployees})),
                  KpiTile(icon: Icons.directions_bus_outlined, value: '${value.activeBuses}/${value.totalBuses}', label: t('admin.activebuses')),
                  KpiTile(
                    icon: Icons.alt_route_rounded,
                    value: '${value.tripsToday}',
                    label: t('m.admin.tripsToday'),
                    badge: value.tripsInProgress > 0 ? t('m.admin.liveN', {'n': value.tripsInProgress}) : null,
                    onTap: () => context.push('/admin/trips'),
                  ),
                  KpiTile(
                    icon: Icons.warning_amber_rounded,
                    value: '${value.openReports}',
                    label: t('admin.openreports'),
                    tone: value.openReports > 0 ? BadgeTone.warning : BadgeTone.primary,
                    onTap: () => context.go('/admin/reports'),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              const _Activity(),
              const SizedBox(height: 12),
              Row(children: [
                Expanded(child: EvaButton(key: const Key('dash-new-trip'), label: t('m.admin.newTrip'), icon: Icons.alt_route_rounded, style: EvaButtonStyle.outline,
                    onPressed: () => NewTripSheet.show(context))),
                const SizedBox(width: 12),
                Expanded(child: EvaButton(key: const Key('dash-broadcast'), label: t('m.admin.broadcast'), icon: Icons.campaign_outlined, style: EvaButtonStyle.outline,
                    onPressed: () => BroadcastSheet.show(context))),
              ]),
            ]),
          AsyncError(:final error) => ListView(children: [SizedBox(height: 420, child: ErrorRetryView(error: error, onRetry: () => ref.invalidate(managerDashboardProvider)))]),
          _ => StateView.loading(),
        },
      ),
    );
  }
}

class _Activity extends ConsumerWidget {
  const _Activity();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final items = ref.watch(notificationsProvider).value?.take(4).toList() ?? const <AppNotification>[];
    return EvaCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: CapsLabel(tr.t('m.admin.activity'))),
          TextButton(onPressed: () => context.push('/notifications'), child: Text(tr.t('m.bus.seeAll'))),
        ]),
        if (items.isEmpty) Text(tr.t('common.empty'), style: Theme.of(context).textTheme.bodySmall),
        for (var i = 0; i < items.length; i++) ...[
          if (i > 0) const Divider(),
          Builder(builder: (context) {
            final n = items[i];
            final (title, message) = notificationText(n, tr);
            return Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Row(children: [
                IconBox(notificationIcon(n.type), tone: n.type == 'Report' ? BadgeTone.destructive : BadgeTone.primary),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(message.isEmpty ? title : '$title · $message', style: Theme.of(context).textTheme.titleSmall, maxLines: 2, overflow: TextOverflow.ellipsis),
                    Text(timeAgo(n.createdAt, tr), style: Theme.of(context).textTheme.bodySmall),
                  ]),
                ),
              ]),
            );
          }),
        ],
      ]),
    );
  }
}

/// Broadcast a notification to everyone or one role (POST /api/notifications/broadcast).
class BroadcastSheet extends ConsumerStatefulWidget {
  const BroadcastSheet({super.key});

  static Future<void> show(BuildContext context) =>
      showModalBottomSheet<void>(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => const BroadcastSheet());

  @override
  ConsumerState<BroadcastSheet> createState() => _BroadcastSheetState();
}

class _BroadcastSheetState extends ConsumerState<BroadcastSheet> {
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _message = TextEditingController();
  String? _role;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _message.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    if (!_form.currentState!.validate()) return;
    final tr = ref.read(translationsProvider);
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final n = await ref.read(adminRepositoryProvider).broadcast(_title.text.trim(), _message.text.trim(), role: _role);
      if (mounted) Navigator.pop(context);
      messenger.showSnackBar(SnackBar(content: Text('${tr.t('broadcast.sent')} $n ${tr.t('broadcast.recipients')}')));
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
    String? min2(String? v) => (v?.trim().length ?? 0) < 2 ? t('m.report.titleShort') : null;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Form(
        key: _form,
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(20, 0, 20, 24), children: [
          Text(t('broadcast.title'), style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 16),
          CapsLabel(t('field.audience')),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final (role, key) in const [(null, 'm.admin.everyone'), ('Employee', 'role.employee'), ('BusDriver', 'role.bus'), ('TruckDriver', 'role.truck'), ('Admin', 'role.admin')])
              ChoiceChip(label: Text(t(key)), selected: _role == role, onSelected: (_) => setState(() => _role = role)),
          ]),
          const SizedBox(height: 16),
          CapsLabel(t('field.title')),
          const SizedBox(height: 8),
          TextFormField(key: const Key('broadcast-title'), controller: _title, maxLength: 150, decoration: const InputDecoration(counterText: ''), validator: min2),
          const SizedBox(height: 12),
          CapsLabel(t('field.message')),
          const SizedBox(height: 8),
          TextFormField(key: const Key('broadcast-message'), controller: _message, minLines: 3, maxLines: 6, maxLength: 1000, decoration: const InputDecoration(counterText: ''), validator: min2),
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: TextStyle(color: context.eva.destructiveText))),
          const SizedBox(height: 16),
          EvaButton(key: const Key('broadcast-send'), label: t('m.admin.broadcast'), icon: Icons.campaign_outlined, loading: _busy, onPressed: _send),
        ]),
      ),
    );
  }
}

/// "More" tab: analytics, system, broadcast, messages, notifications, settings.
class AdminMoreScreen extends ConsumerWidget {
  const AdminMoreScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final unread = ref.watch(unreadNotificationsProvider).value ?? 0;
    Widget item(IconData icon, String label, VoidCallback onTap, {Widget? trailing, Key? key}) => ListTile(
          key: key,
          leading: IconBox(icon, size: 36),
          title: Text(label),
          trailing: trailing ?? const Icon(Icons.chevron_right_rounded),
          onTap: onTap,
        );
    return Scaffold(
      appBar: AppBar(title: Text(t('m.admin.more'))),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
        EvaCard(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Column(children: [
            item(Icons.insights_outlined, t('m.admin.analytics'), () => context.push('/admin/analytics'), key: const Key('more-analytics')),
            item(Icons.chat_bubble_outline_rounded, t('m.nav.messages'), () => context.push('/messages')),
            item(Icons.notifications_none_rounded, t('nav.notifications'), () => context.push('/notifications'),
                trailing: unread > 0 ? Badge(label: Text('$unread')) : null),
            item(Icons.campaign_outlined, t('admin.broadcast'), () => BroadcastSheet.show(context)),
            item(Icons.dns_outlined, t('m.admin.system'), () => context.push('/admin/system')),
            item(Icons.settings_outlined, t('m.settings.title'), () => context.push('/settings')),
          ]),
        ),
      ]),
    );
  }
}

/// Analytics (design: admin-analytics): on-time rate, average trip, trips per day (last 7 days), report statistics.
class AdminAnalyticsScreen extends ConsumerWidget {
  const AdminAnalyticsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final dash = ref.watch(managerDashboardProvider);
    final stats = ref.watch(reportStatsProvider).value;
    final c = context.eva;
    return Scaffold(
      appBar: AppBar(title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(t('m.admin.analytics')),
        Text(t('m.admin.last7'), style: Theme.of(context).textTheme.bodySmall),
      ])),
      body: switch (dash) {
        AsyncValue(:final value?) => ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
            Row(children: [
              Expanded(child: KpiTile(icon: Icons.speed_rounded, tone: BadgeTone.success, value: value.onTimeRatePercent == null ? '—' : '${value.onTimeRatePercent!.round()}%', label: t('m.admin.onTime'))),
              const SizedBox(width: 12),
              Expanded(child: KpiTile(icon: Icons.schedule_rounded, tone: BadgeTone.warning, value: value.averageTripMinutes == null ? '—' : value.averageTripMinutes!.toStringAsFixed(0), label: t('m.admin.avgTripMin'))),
            ]),
            const SizedBox(height: 12),
            EvaCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(t('m.admin.tripsPerDay'), style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 16),
                SizedBox(
                  height: 170,
                  child: Builder(builder: (context) {
                    final days = value.last7Days;
                    final max = days.fold<int>(1, (m, d) => d.scheduled > m ? d.scheduled : m);
                    final fmt = DateFormat.E(tr.locale.languageCode == 'ar' ? 'ar' : 'en_GB');
                    return Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                      for (final d in days)
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 4),
                            child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                              Text('${d.scheduled}', style: Theme.of(context).textTheme.bodySmall),
                              const SizedBox(height: 4),
                              Container(
                                height: 120 * (d.scheduled / max).clamp(0.04, 1.0),
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(10),
                                  gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [c.primary, c.primary.withValues(alpha: 0.35)]),
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(fmt.format(d.date), style: Theme.of(context).textTheme.bodySmall, maxLines: 1),
                            ]),
                          ),
                        ),
                    ]);
                  }),
                ),
              ]),
            ),
            if (stats != null && stats.total > 0) ...[
              const SizedBox(height: 12),
              EvaCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(t('reports.stats'), style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 12),
                  for (final e in (stats.byType.entries.where((e) => e.value > 0).toList()..sort((a, b) => b.value.compareTo(a.value))))
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(children: [
                          Expanded(child: Text(reportTypeText(tr, e.key))),
                          Text('${(e.value * 100 / stats.total).round()}%', style: Theme.of(context).textTheme.bodySmall),
                        ]),
                        const SizedBox(height: 6),
                        ClipRRect(borderRadius: BorderRadius.circular(9), child: LinearProgressIndicator(value: e.value / stats.total, minHeight: 6)),
                      ]),
                    ),
                  if (stats.averageResolutionHours != null) Text('${t('reports.avgResolution')}: ${stats.averageResolutionHours!.toStringAsFixed(1)}', style: Theme.of(context).textTheme.bodySmall),
                ]),
              ),
            ],
          ]),
        AsyncError(:final error) => ErrorRetryView(error: error, onRetry: () => ref.invalidate(managerDashboardProvider)),
        _ => StateView.loading(),
      },
    );
  }
}

/// System status (admin only): environment, database, e-mail, geocoding, server time.
class AdminSystemScreen extends ConsumerWidget {
  const AdminSystemScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final s = ref.watch(systemStatusProvider);
    Widget row(String label, String value, {BadgeTone? tone}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(children: [
            Expanded(child: Text(label, style: Theme.of(context).textTheme.bodySmall)),
            if (tone != null) StatusBadge(value, tone: tone) else Text(value, style: Theme.of(context).textTheme.titleSmall),
          ]),
        );
    return Scaffold(
      appBar: AppBar(title: Text(t('m.admin.system'))),
      body: switch (s) {
        AsyncValue(:final value?) => ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
            EvaCard(
              child: Column(children: [
                row(t('m.admin.environment'), value.environment),
                const Divider(),
                row(t('m.admin.database'), value.isDevDatabase ? t('m.admin.devData') : value.databaseName, tone: value.isDevDatabase ? BadgeTone.warning : BadgeTone.success),
                const Divider(),
                row('${t('m.admin.email')} · ${value.emailProvider}', value.emailConfigured ? t('m.admin.configured') : t('m.admin.notConfigured'),
                    tone: value.emailConfigured ? BadgeTone.success : BadgeTone.muted),
                const Divider(),
                row(t('m.admin.geocoding'), value.geocodingProvider),
                const Divider(),
                row(t('m.admin.serverTime'), formatDateTime(value.serverTimeUtc, tr)),
              ]),
            ),
          ]),
        AsyncError(:final error) => ErrorRetryView(error: error, onRetry: () => ref.invalidate(systemStatusProvider)),
        _ => StateView.loading(),
      },
    );
  }
}
