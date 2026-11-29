import 'package:intl/intl.dart';

import '../i18n/i18n.dart';

/// Local time "07:20" (24 h, like the web in en-GB / ar-EG).
String formatTime(DateTime? utc, Translations tr) =>
    utc == null ? '—' : DateFormat.Hm(tr.isArabic ? 'ar' : 'en_GB').format(utc.toLocal());

/// "29 Nov 2026, 07:20".
String formatDateTime(DateTime? utc, Translations tr) =>
    utc == null ? '—' : DateFormat('d MMM y, HH:mm', tr.isArabic ? 'ar' : 'en_GB').format(utc.toLocal());

/// "now", "5 min ago", "2 h ago", "yesterday", "3 days ago".
String timeAgo(DateTime? utc, Translations tr, {DateTime? now}) {
  if (utc == null) return '—';
  final diff = (now ?? DateTime.now().toUtc()).difference(utc);
  if (diff.inSeconds < 60) return tr.t('m.time.now');
  if (diff.inMinutes < 60) return tr.t('m.time.minutes', {'n': diff.inMinutes});
  if (diff.inHours < 24) return tr.t('m.time.hours', {'n': diff.inHours});
  if (diff.inDays == 1) return tr.t('m.time.yesterday');
  return tr.t('m.time.days', {'n': diff.inDays});
}

/// ETA seconds → whole minutes, at least 1.
int etaMinutes(int seconds) => (seconds / 60).ceil().clamp(1, 999);
