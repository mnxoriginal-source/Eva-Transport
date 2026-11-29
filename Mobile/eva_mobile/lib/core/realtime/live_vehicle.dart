import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/models.dart';
import 'realtime.dart';

/// Latest GPS fix of one vehicle pushed by SignalR ("location"); null until the first fix arrives.
/// Key: (vehicleType "Bus"/"Truck", vehicleId).
class LiveVehicle extends Notifier<VehicleLocation?> {
  LiveVehicle(this.key);
  final (String, int) key;

  @override
  VehicleLocation? build() {
    final sub = ref.watch(realtimeProvider).on('location').listen((e) {
      final l = VehicleLocation.fromJson(e.data);
      if (l.vehicleType == key.$1 && l.vehicleId == key.$2) state = l;
    });
    ref.onDispose(sub.cancel);
    return null;
  }
}

final liveVehicleProvider = NotifierProvider.autoDispose.family<LiveVehicle, VehicleLocation?, (String, int)>(LiveVehicle.new);
