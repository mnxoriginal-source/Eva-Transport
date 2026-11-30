import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../data/notifications_repository.dart';

/// Notifications list (design: shared-notifications), with All / Unread filter, mark one or all read, pull to refresh.
class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key, this.showBack = false});
  final bool showBack;

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  bool _unreadOnly = false;

  static IconData iconFor(String type) => switch (type) {
        'Trip' => Icons.directions_bus_rounded,
        'Message' => Icons.chat_bubble_outline_rounded,
        'Report' || 'ReportUpdate' => Icons.description_outlined,
        'Vehicle' => Icons.build_outlined,
        'Assignment' => Icons.task_alt_rounded,
        'Account' => Icons.person_outline_rounded,
        _ => Icons.campaign_outlined,
      };

  static BadgeTone toneFor(String type) => switch (type) {
        'Report' || 'Vehicle' => BadgeTone.warning,
        'Assignment' => BadgeTone.success,
        'Account' => BadgeTone.muted,
        _ => BadgeTone.primary,
      };

  Future<void> _markAll() async {
    await ref.read(notificationsRepositoryProvider).markAllRead();
    ref.invalidate(notificationsProvider);
    ref.invalidate(unreadNotificationsProvider);
  }

  Future<void> _open(AppNotification n) async {
    if (n.isRead) return;
    await ref.read(notificationsRepositoryProvider).markRead(n.id);
    ref.invalidate(notificationsProvider);
    ref.invalidate(unreadNotificationsProvider);
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final list = ref.watch(notificationsProvider);
    final unread = list.value?.where((n) => !n.isRead).length ?? 0;

    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: widget.showBack,
        title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t('notif.title')),
          if (unread > 0) Text(t('m.notif.unread', {'n': unread}), style: Theme.of(context).textTheme.bodySmall),
        ]),
        actions: [
          IconButton(tooltip: t('notif.markall'), icon: const Icon(Icons.done_all_rounded), onPressed: unread == 0 ? null : _markAll),
          const SizedBox(width: 8),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(notificationsProvider);
          await ref.read(notificationsProvider.future).catchError((_) => <AppNotification>[]);
        },
        child: switch (list) {
          AsyncValue(:final value?) => _list(context, tr, value),
          AsyncError(:final error) => ListView(children: [SizedBox(height: 420, child: ErrorRetryView(error: error, onRetry: () => ref.invalidate(notificationsProvider)))]),
          _ => StateView.loading(),
        },
      ),
    );
  }

  Widget _list(BuildContext context, Translations tr, List<AppNotification> all) {
    final t = tr.t;
    final items = _unreadOnly ? all.where((n) => !n.isRead).toList() : all;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: [
        Wrap(spacing: 8, children: [
          ChoiceChip(label: Text(t('common.all')), selected: !_unreadOnly, onSelected: (_) => setState(() => _unreadOnly = false)),
          ChoiceChip(label: Text(t('notif.unreadOnly')), selected: _unreadOnly, onSelected: (_) => setState(() => _unreadOnly = true)),
        ]),
        const SizedBox(height: 12),
        if (items.isEmpty)
          SizedBox(height: 360, child: StateView.empty(title: t('notif.empty'), icon: Icons.notifications_none_rounded))
        else
          EvaCard(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Column(children: [
              for (var i = 0; i < items.length; i++) ...[
                if (i > 0) const Divider(),
                _row(context, tr, items[i]),
              ],
            ]),
          ),
      ],
    );
  }

  Widget _row(BuildContext context, Translations tr, AppNotification n) {
    final (title, message) = notificationText(n, tr);
    final theme = Theme.of(context);
    return InkWell(
      onTap: () => _open(n),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          IconBox(iconFor(n.type), tone: toneFor(n.type)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: theme.textTheme.titleSmall?.copyWith(fontWeight: n.isRead ? FontWeight.w400 : FontWeight.w600)),
              if (message.isNotEmpty) Text(message, style: theme.textTheme.bodySmall),
            ]),
          ),
          const SizedBox(width: 8),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(timeAgo(n.createdAt, tr), style: theme.textTheme.bodySmall),
            if (!n.isRead) ...[
              const SizedBox(height: 6),
              Container(width: 8, height: 8, decoration: BoxDecoration(color: context.eva.primary, shape: BoxShape.circle)),
            ],
          ]),
        ]),
      ),
    );
  }
}
