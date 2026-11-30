import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../i18n/i18n.dart';
import '../models/models.dart';
import '../theme/app_theme.dart';
import '../widgets/eva_widgets.dart';
import 'gps_platform.dart';
import 'location_sharing.dart';

/// Switch on / off location sharing for [vehicle] (design: busdriver-location-permission, busdriver-gps-notification).
/// The first time, an explanation sheet comes before Android's own permission dialog.
Future<void> toggleSharing(BuildContext context, WidgetRef ref, Vehicle vehicle, bool on) async {
  final controller = ref.read(locationSharingProvider.notifier);
  if (!on) return controller.stop();
  final tr = ref.read(translationsProvider);
  final messenger = ScaffoldMessenger.of(context);
  final gps = ref.read(gpsPlatformProvider);

  if (await gps.checkPermission() != GpsPermission.granted) {
    if (!context.mounted) return;
    final go = await showModalBottomSheet<bool>(
        context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => _Explainer(truck: vehicle.vehicleType == 'Truck'));
    if (go != true) return;
  }
  final truck = vehicle.vehicleType == 'Truck';
  final result = await controller.start(
    vehicle.vehicleType,
    vehicle.id,
    SharingTexts(
      title: tr.t(truck ? 'm.gps.notifTruck' : 'm.gps.notifTitle', {'plate': vehicle.plateNumber}),
      text: tr.t(truck ? 'm.gps.notifTruckText' : 'm.gps.notifText'),
      stop: tr.t('gps.stop'),
    ),
  );
  final (key, action) = switch (result) {
    SharingStartResult.started => (null, null),
    SharingStartResult.serviceOff => ('m.gps.serviceOff', gps.openLocationSettings),
    SharingStartResult.deniedForever => ('m.gps.deniedForever', gps.openAppSettings),
    SharingStartResult.denied => ('m.gps.denied', null),
    SharingStartResult.failed => ('m.gps.failed', null),
  };
  if (key == null) return;
  messenger.showSnackBar(SnackBar(
    content: Text(tr.t(key)),
    action: action == null ? null : SnackBarAction(label: tr.t('m.gps.openSettings'), onPressed: () => action()),
  ));
}

/// Restarts sharing after an app restart if it was on for one of [vehicles] and the permission is still granted.
Future<void> resumeSharing(BuildContext context, WidgetRef ref, List<Vehicle> vehicles) async {
  final controller = ref.read(locationSharingProvider.notifier);
  final remembered = controller.remembered;
  if (remembered == null || ref.read(locationSharingProvider).active) return;
  final v = vehicles.where((v) => v.vehicleType == remembered.$1 && v.id == remembered.$2).firstOrNull;
  if (v == null || await ref.read(gpsPlatformProvider).checkPermission() != GpsPermission.granted) return;
  if (context.mounted) await toggleSharing(context, ref, v, true);
}

class _Explainer extends ConsumerWidget {
  const _Explainer({required this.truck});
  final bool truck;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final theme = Theme.of(context);
    Widget point(IconData icon, String text) => Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Icon(icon, size: 20, color: context.eva.primaryText),
            const SizedBox(width: 12),
            Expanded(child: Text(text, style: theme.textTheme.bodyMedium)),
          ]),
        );
    return ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(24, 0, 24, 24), children: [
      const Center(child: IconBox(Icons.satellite_alt_rounded, tone: BadgeTone.success, size: 72)),
      const SizedBox(height: 16),
      Text(t(truck ? 'm.gps.explainTitleTruck' : 'm.gps.explainTitle'), textAlign: TextAlign.center, style: theme.textTheme.titleLarge),
      const SizedBox(height: 20),
      point(truck ? Icons.local_shipping_outlined : Icons.directions_bus_outlined, t(truck ? 'm.gps.explain1Truck' : 'm.gps.explain1')),
      point(Icons.screen_lock_portrait_outlined, t('m.gps.explain2')),
      point(Icons.lock_outline_rounded, t('m.gps.explain3')),
      const SizedBox(height: 8),
      EvaButton(key: const Key('gps-allow'), label: t('m.gps.continue'), icon: Icons.my_location_rounded, onPressed: () => Navigator.pop(context, true)),
      const SizedBox(height: 8),
      EvaButton(key: const Key('gps-cancel'), label: t('common.cancel'), style: EvaButtonStyle.ghost, onPressed: () => Navigator.pop(context, false)),
    ]);
  }
}
