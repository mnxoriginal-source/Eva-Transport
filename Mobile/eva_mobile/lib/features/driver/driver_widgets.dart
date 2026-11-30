import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/i18n.dart';
import '../../core/location/location_sharing.dart';
import '../../core/models/models.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/format.dart';
import '../../core/widgets/eva_widgets.dart';

/// Widgets shared by the bus and truck driver apps.

BadgeTone tripTone(String status) => switch (status) {
      'InProgress' => BadgeTone.primary,
      'Delayed' => BadgeTone.warning,
      'Completed' => BadgeTone.success,
      'Cancelled' => BadgeTone.destructive,
      _ => BadgeTone.muted,
    };

String tripStatusLabel(Translations tr, String status) => tr.has('tripStatus.$status') ? tr.t('tripStatus.$status') : status;

/// "Bus DEV-BUS-1" / "Truck DEV-TRK-1".
String vehicleLabel(Translations tr, Vehicle v) => '${tr.t(v.vehicleType == 'Truck' ? 'field.truck' : 'field.bus')} ${v.plateNumber}';

/// Location-sharing card with a switch (design: busdriver-home "Sharing location · Last sent 4 s ago").
class SharingCard extends ConsumerWidget {
  const SharingCard({super.key, required this.vehicle, required this.onToggle});
  final Vehicle? vehicle;
  final ValueChanged<bool> onToggle;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final c = context.eva;
    final s = ref.watch(locationSharingProvider);
    final v = vehicle;
    final on = v != null && s.sharing(v.vehicleType, v.id);
    final subtitle = v == null
        ? t('trips.noVehicle')
        : !on
            ? vehicleLabel(tr, v)
            : s.lastSentAt == null
                ? t('m.gps.waitingFix')
                : t('m.gps.lastSentAgo', {'ago': timeAgo(s.lastSentAt, tr)});
    return EvaCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          IconBox(on ? Icons.satellite_alt_rounded : Icons.location_off_outlined, tone: on ? BadgeTone.success : BadgeTone.muted),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(on ? t('gps.sharing') : t('m.gps.off'), style: Theme.of(context).textTheme.titleSmall),
              Text(subtitle, style: Theme.of(context).textTheme.bodySmall),
            ]),
          ),
          Switch(
            key: const Key('gps-switch'),
            value: on || (v != null && s.status == SharingStatus.starting && s.vehicleId == v.id),
            onChanged: v == null || s.status == SharingStatus.starting ? null : onToggle,
          ),
        ]),
        if (on && s.error != null) ...[
          const SizedBox(height: 8),
          Text(errorText(tr, s.error!), style: TextStyle(color: c.destructiveText, fontSize: 12)),
        ],
      ]),
    );
  }
}

/// Result of the delay sheet.
class DelayChoice {
  const DelayChoice(this.reasonKey, this.minutes, this.note);
  final String reasonKey; // bus.traffic | bus.blocked | bus.delayed | bus.breakdown
  final int? minutes;
  final String note;
  bool get breakdown => reasonKey == 'bus.breakdown';

  /// Status note sent to the API (max 300 chars), e.g. "Heavy Traffic · +10 min · Accident on Salah Salem".
  String statusNote(Translations tr) {
    final parts = [tr.t(reasonKey), if (minutes != null) tr.t('m.bus.plusMin', {'n': minutes}), if (note.trim().isNotEmpty) note.trim()];
    final s = parts.join(' · ');
    return s.length > 300 ? s.substring(0, 300) : s;
  }
}

/// Delay sheet (design: busdriver-delay-sheet): reason, expected delay, note. [titleKey]/[subtitleKey] differ per role.
class DelaySheet extends ConsumerStatefulWidget {
  const DelaySheet({super.key, this.titleKey = 'bus.update.title', this.subtitleKey = 'm.bus.delaySub'});
  final String titleKey, subtitleKey;

  static Future<DelayChoice?> show(BuildContext context, {String titleKey = 'bus.update.title', String subtitleKey = 'm.bus.delaySub'}) =>
      showModalBottomSheet<DelayChoice>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => DelaySheet(titleKey: titleKey, subtitleKey: subtitleKey),
      );

  @override
  ConsumerState<DelaySheet> createState() => _DelaySheetState();
}

class _DelaySheetState extends ConsumerState<DelaySheet> {
  static const _reasons = [
    ('bus.traffic', Icons.traffic_outlined),
    ('bus.blocked', Icons.block_rounded),
    ('bus.delayed', Icons.schedule_rounded),
    ('bus.breakdown', Icons.build_outlined),
  ];
  String _reason = 'bus.traffic';
  int? _minutes = 10;
  final _note = TextEditingController();

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translationsProvider).t;
    final c = context.eva;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(20, 0, 20, 24), children: [
        Text(t(widget.titleKey), style: Theme.of(context).textTheme.titleLarge),
        const SizedBox(height: 4),
        Text(t(widget.subtitleKey), style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 16),
        for (final (key, icon) in _reasons)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: EvaCard(
              key: Key('reason-$key'),
              highlight: _reason == key,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              onTap: () => setState(() => _reason = key),
              child: Row(children: [
                IconBox(icon, tone: key == 'bus.breakdown' ? BadgeTone.destructive : BadgeTone.warning, size: 36),
                const SizedBox(width: 12),
                Expanded(child: Text(t(key), style: Theme.of(context).textTheme.titleSmall)),
                Icon(_reason == key ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, color: _reason == key ? c.primary : c.mutedForeground),
              ]),
            ),
          ),
        if (_reason != 'bus.breakdown') ...[
          const SizedBox(height: 8),
          CapsLabel(t('m.bus.expectedDelay')),
          const SizedBox(height: 8),
          Wrap(spacing: 8, children: [
            for (final m in const [5, 10, 15, 30])
              ChoiceChip(label: Text(t('m.bus.plusMin', {'n': m})), selected: _minutes == m, onSelected: (sel) => setState(() => _minutes = sel ? m : null)),
          ]),
        ],
        const SizedBox(height: 16),
        CapsLabel(t('m.bus.note')),
        const SizedBox(height: 8),
        TextField(key: const Key('delay-note'), controller: _note, maxLength: 200, decoration: const InputDecoration(counterText: '')),
        const SizedBox(height: 16),
        EvaButton(
          key: const Key('delay-send'),
          label: _reason == 'bus.breakdown' ? t('bus.breakdown') : t('m.bus.send'),
          icon: _reason == 'bus.breakdown' ? Icons.build_rounded : Icons.send_rounded,
          style: _reason == 'bus.breakdown' ? EvaButtonStyle.destructive : EvaButtonStyle.primary,
          onPressed: () => Navigator.pop(context, DelayChoice(_reason, _reason == 'bus.breakdown' ? null : _minutes, _note.text)),
        ),
      ]),
    );
  }
}
