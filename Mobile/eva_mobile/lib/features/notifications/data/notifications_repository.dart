import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/network/api_client.dart';
import '../../../core/realtime/realtime.dart';
import '../../../core/utils/format.dart';

/// Latest 50 notifications; refreshed when a "notification" event arrives.
final notificationsProvider = FutureProvider.autoDispose<List<AppNotification>>((ref) async {
  final sub = ref.watch(realtimeProvider).on('notification').listen((_) => ref.invalidateSelf());
  ref.onDispose(sub.cancel);
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/notifications', queryParameters: {'pageSize': 50}));
  return PagedResult.fromJson(res.data!, AppNotification.fromJson).items;
});

/// Unread count for the tab badge.
final unreadNotificationsProvider = FutureProvider.autoDispose<int>((ref) async {
  final sub = ref.watch(realtimeProvider).on('notification').listen((_) => ref.invalidateSelf());
  ref.onDispose(sub.cancel);
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/notifications/unread-count'));
  return res.data!['count'] as int? ?? 0;
});

class NotificationsRepository {
  NotificationsRepository(this.ref);
  final Ref ref;

  Future<void> markRead(int id) async {
    final dio = ref.read(apiClientProvider);
    await apiCall(() => dio.post<void>('/api/notifications/$id/read'));
  }

  Future<void> markAllRead() async {
    final dio = ref.read(apiClientProvider);
    await apiCall(() => dio.post<void>('/api/notifications/read-all'));
  }
}

final notificationsRepositoryProvider = Provider<NotificationsRepository>(NotificationsRepository.new);

/// Title and message in the reader's language, like the web's notificationText(): server templates
/// (textKey + textArgs → `nt.KEY.title` / `.message`) are translated; older rows show their stored text.
(String, String) notificationText(AppNotification n, Translations tr) {
  final titleKey = 'nt.${n.textKey}.title', messageKey = 'nt.${n.textKey}.message';
  if (n.textKey == null || !tr.has(titleKey) || !tr.has(messageKey)) return (n.title, n.message);
  final args = n.textArgs;
  String tx(String key, String fallback) => tr.has(key) ? tr.t(key) : fallback;
  String value(String name, String? v) {
    if (v == null || v.isEmpty) return name == 'destination' ? tr.t('nt.destination') : '';
    if (name.toLowerCase().endsWith('tripstatus')) return tx('tripStatus.$v', v);
    if (name.endsWith('ReportStatus')) return tx('reportStatus.$v', v);
    if (name == 'pickupStatus') return tx(pickupStatusKey(v), v);
    if (name == 'reportType') return tx('reportType.$v', v);
    if (name == 'priority') return tx('priority.$v', v);
    if (name == 'start') return formatDateTime(DateTime.tryParse(v)?.toUtc(), tr);
    return v;
  }

  String fill(String template) => template.replaceAllMapped(RegExp(r'\{(\w+)\}'), (m) {
        final name = m[1]!;
        if (name == 'noteSuffix') return (args['note']?.isNotEmpty ?? false) ? ' ${tr.t('nt.notePrefix')} ${args['note']}' : '';
        if (name == 'minutesSuffix') {
          return (args['minutes']?.isNotEmpty ?? false) ? tr.t('nt.minutesSuffix').replaceAll('{minutes}', args['minutes']!) : '';
        }
        return value(name, args[name]);
      });

  return (fill(tr.t(titleKey)), fill(tr.t(messageKey)));
}

/// Same mapping as the web's src/lib/labels.ts.
String pickupStatusKey(String status) => switch (status) {
      'PickedUp' => 'trips.pickedUp',
      'Absent' => 'trips.absent',
      'DroppedOff' => 'trips.droppedOff',
      _ => 'trips.waiting',
    };
