import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_foreground_task/flutter_foreground_task.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geolocator/geolocator.dart';

enum GpsPermission { granted, denied, deniedForever }

/// One GPS fix from the phone.
class GpsFix {
  const GpsFix({required this.latitude, required this.longitude, this.accuracyMeters, this.speedKmh, this.heading, required this.time});
  final double latitude, longitude;
  final double? accuracyMeters, speedKmh, heading;
  final DateTime time;
}

/// Everything location sharing needs from the phone (geolocator + foreground service), behind an interface so tests
/// can run without a device.
abstract class GpsPlatform {
  Future<bool> serviceEnabled();
  Future<GpsPermission> checkPermission();
  Future<GpsPermission> requestPermission();
  Stream<GpsFix> positions();
  Future<void> openAppSettings();
  Future<void> openLocationSettings();

  /// Starts the foreground service with a persistent notification and a "Stop sharing" button.
  Future<void> startService({required String title, required String text, required String stopLabel});
  Future<void> stopService();

  /// [onStop] runs when the driver taps "Stop sharing" in the notification.
  void listenForStop(VoidCallback onStop);
}

final gpsPlatformProvider = Provider<GpsPlatform>((ref) => DeviceGpsPlatform());

const _stopButtonId = 'stop';
const _stopMessage = 'eva-stop-sharing';

/// Entry point of the foreground-service task. The GPS stream runs HERE, in the service's own Flutter engine:
/// geolocator stops the app engine's stream as soon as the screen goes off ("Flutter engine disconnected"),
/// while the service engine stays connected. Each fix is passed to the app, which sends it to the API with its
/// signed-in client (same 10 s limit), and the "Stop sharing" button is forwarded too.
@pragma('vm:entry-point')
void gpsServiceCallback() => FlutterForegroundTask.setTaskHandler(_GpsTaskHandler());

Stream<Position> _devicePositions() => Geolocator.getPositionStream(
      locationSettings: defaultTargetPlatform == TargetPlatform.android
          // The platform GPS provider, not Google's fused provider: fused "stationary throttling" stops updates while
          // the screen is off and the phone seems still (e.g. a bus waiting at a stop).
          ? AndroidSettings(accuracy: LocationAccuracy.high, distanceFilter: 0, intervalDuration: const Duration(seconds: 5), forceLocationManager: true)
          : const LocationSettings(accuracy: LocationAccuracy.high),
    );

class _GpsTaskHandler extends TaskHandler {
  StreamSubscription<Position>? _sub;

  @override
  Future<void> onStart(DateTime timestamp, TaskStarter starter) async {
    _sub = _devicePositions().listen((p) => FlutterForegroundTask.sendDataToMain(<String, Object?>{
          'lat': p.latitude,
          'lng': p.longitude,
          'acc': p.accuracy,
          'speed': p.speed,
          'heading': p.heading,
          't': p.timestamp.toUtc().millisecondsSinceEpoch,
        }));
  }

  @override
  void onRepeatEvent(DateTime timestamp) {}

  @override
  Future<void> onDestroy(DateTime timestamp, bool isTimeout) async => _sub?.cancel();

  @override
  void onNotificationButtonPressed(String id) {
    if (id != _stopButtonId) return;
    FlutterForegroundTask.sendDataToMain(_stopMessage); // the app clears its state
    FlutterForegroundTask.stopService(); // and the service stops even if the app is gone
  }

  @override
  void onNotificationPressed() => FlutterForegroundTask.launchApp();
}

/// Turns a fix sent by the service task back into a [GpsFix].
GpsFix? gpsFixFromTask(Object? data) {
  if (data is! Map) return null;
  final lat = data['lat'], lng = data['lng'], t = data['t'];
  if (lat is! num || lng is! num || t is! int) return null;
  final acc = data['acc'], speed = data['speed'], heading = data['heading'];
  return GpsFix(
    latitude: lat.toDouble(),
    longitude: lng.toDouble(),
    accuracyMeters: acc is num && acc >= 0 ? acc.toDouble() : null,
    speedKmh: speed is num && speed >= 0 ? (speed * 3.6).clamp(0, 400).toDouble() : null,
    heading: heading is num && heading >= 0 && heading <= 360 ? heading.toDouble() : null,
    time: DateTime.fromMillisecondsSinceEpoch(t, isUtc: true),
  );
}

class DeviceGpsPlatform implements GpsPlatform {
  VoidCallback? _onStop;
  bool _listening = false;
  final _fixes = StreamController<GpsFix>.broadcast();

  /// One callback for everything the service task sends: fixes and the "Stop sharing" button.
  void _listen() {
    if (_listening) return;
    _listening = true;
    FlutterForegroundTask.addTaskDataCallback((data) {
      if (data == _stopMessage) {
        _onStop?.call();
        return;
      }
      final fix = gpsFixFromTask(data);
      if (fix != null) _fixes.add(fix);
    });
  }

  static GpsPermission _map(LocationPermission p) => switch (p) {
        LocationPermission.always || LocationPermission.whileInUse => GpsPermission.granted,
        LocationPermission.deniedForever => GpsPermission.deniedForever,
        _ => GpsPermission.denied,
      };

  @override
  Future<bool> serviceEnabled() => Geolocator.isLocationServiceEnabled();

  @override
  Future<GpsPermission> checkPermission() async => _map(await Geolocator.checkPermission());

  @override
  Future<GpsPermission> requestPermission() async => _map(await Geolocator.requestPermission());

  /// Fixes come from the foreground-service task (see [gpsServiceCallback]).
  @override
  Stream<GpsFix> positions() {
    _listen();
    return _fixes.stream;
  }

  @override
  Future<void> openAppSettings() async => Geolocator.openAppSettings();

  @override
  Future<void> openLocationSettings() async => Geolocator.openLocationSettings();

  @override
  Future<void> startService({required String title, required String text, required String stopLabel}) async {
    // Android 13+: the persistent notification needs the notification permission (sharing works without it).
    if (await FlutterForegroundTask.checkNotificationPermission() != NotificationPermission.granted) {
      await FlutterForegroundTask.requestNotificationPermission();
    }
    FlutterForegroundTask.init(
      androidNotificationOptions: AndroidNotificationOptions(
        channelId: 'eva_location_sharing',
        channelName: 'Location sharing',
        channelDescription: 'Shown while the bus location is shared.',
        onlyAlertOnce: true,
      ),
      iosNotificationOptions: const IOSNotificationOptions(showNotification: true),
      // No plugin "stopWithTask": in v11 it stops the service as soon as the app pauses (screen off). Swiping the app
      // away still stops it through android:stopWithTask="true" in the manifest.
      foregroundTaskOptions: ForegroundTaskOptions(eventAction: ForegroundTaskEventAction.nothing(), allowWakeLock: true, allowAutoRestart: false),
    );
    final buttons = [NotificationButton(id: _stopButtonId, text: stopLabel)];
    final result = await FlutterForegroundTask.isRunningService
        ? await FlutterForegroundTask.updateService(notificationTitle: title, notificationText: text, notificationButtons: buttons)
        : await FlutterForegroundTask.startService(
            serviceTypes: [ForegroundServiceTypes.location],
            notificationTitle: title,
            notificationText: text,
            notificationButtons: buttons,
            callback: gpsServiceCallback,
          );
    if (result is ServiceRequestFailure) throw result.error;
  }

  @override
  Future<void> stopService() async {
    if (await FlutterForegroundTask.isRunningService) await FlutterForegroundTask.stopService();
  }

  @override
  void listenForStop(VoidCallback onStop) {
    _onStop = onStop;
    _listen();
  }
}
