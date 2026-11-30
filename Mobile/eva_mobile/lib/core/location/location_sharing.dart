import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:latlong2/latlong.dart';

import '../auth/session.dart';
import '../config/app_config.dart';
import '../network/api_client.dart';
import 'gps_platform.dart';

/// Same limit as the web (LocationSharing.tsx): at most one fix every 10 s (the API allows 120 per minute).
const kMinSendInterval = Duration(seconds: 10);

enum SharingStatus { off, starting, on }

/// Why sharing could not start.
enum SharingStartResult { started, serviceOff, denied, deniedForever, failed }

class SharingState {
  const SharingState({this.status = SharingStatus.off, this.vehicleType, this.vehicleId, this.lastSentAt, this.lastPoint, this.error, this.sent = 0});
  final SharingStatus status;
  final String? vehicleType;
  final int? vehicleId;
  final DateTime? lastSentAt;
  final LatLng? lastPoint;

  /// Last error while sending (shown under the switch); cleared by the next successful send.
  final Object? error;
  final int sent;

  bool get active => status != SharingStatus.off;
  bool sharing(String type, int id) => active && vehicleType == type && vehicleId == id;

  SharingState copyWith({SharingStatus? status, DateTime? lastSentAt, LatLng? lastPoint, Object? error, bool clearError = false, int? sent}) => SharingState(
        status: status ?? this.status,
        vehicleType: vehicleType,
        vehicleId: vehicleId,
        lastSentAt: lastSentAt ?? this.lastSentAt,
        lastPoint: lastPoint ?? this.lastPoint,
        error: clearError ? null : (error ?? this.error),
        sent: sent ?? this.sent,
      );
}

/// Notification texts (translated by the caller).
class SharingTexts {
  const SharingTexts({required this.title, required this.text, required this.stop});
  final String title, text, stop;
}

/// Shares the phone's GPS position for the driver's vehicle: POST /api/locations, at most every 10 s, inside an
/// Android foreground service so it keeps working with the screen off. Remembered across app restarts
/// (like the web's "eva-gps-sharing" flag) and stopped on sign-out.
class LocationSharing extends Notifier<SharingState> {
  static const prefsKey = 'eva-gps-sharing';
  StreamSubscription<GpsFix>? _sub;
  DateTime? _lastAttempt;

  @override
  SharingState build() {
    ref.listen(sessionProvider, (prev, next) {
      if (prev is SignedIn && next is! SignedIn && state.active) stop(); // signed out / session ended
    });
    ref.onDispose(() => _sub?.cancel());
    return const SharingState();
  }

  GpsPlatform get _gps => ref.read(gpsPlatformProvider);

  /// Vehicle remembered from the last session ("Bus:12"), if sharing was on.
  (String, int)? get remembered {
    final v = ref.read(sharedPreferencesProvider).getString(prefsKey);
    final parts = v?.split(':');
    final id = parts?.length == 2 ? int.tryParse(parts![1]) : null;
    return id == null ? null : (parts![0], id);
  }

  /// Checks the GPS switch and the permission (asking once). Does not start anything.
  Future<SharingStartResult> ensurePermission() async {
    if (!await _gps.serviceEnabled()) return SharingStartResult.serviceOff;
    var p = await _gps.checkPermission();
    if (p == GpsPermission.denied) p = await _gps.requestPermission();
    return switch (p) {
      GpsPermission.granted => SharingStartResult.started,
      GpsPermission.deniedForever => SharingStartResult.deniedForever,
      GpsPermission.denied => SharingStartResult.denied,
    };
  }

  Future<SharingStartResult> start(String vehicleType, int vehicleId, SharingTexts texts) async {
    if (state.sharing(vehicleType, vehicleId)) return SharingStartResult.started;
    if (state.active) await stop();
    state = SharingState(status: SharingStatus.starting, vehicleType: vehicleType, vehicleId: vehicleId);
    final allowed = await ensurePermission();
    if (allowed != SharingStartResult.started) {
      state = const SharingState();
      return allowed;
    }
    try {
      await _gps.startService(title: texts.title, text: texts.text, stopLabel: texts.stop);
    } catch (e) {
      state = SharingState(error: e);
      return SharingStartResult.failed;
    }
    _gps.listenForStop(() => stop());
    _lastAttempt = null;
    _sub = _gps.positions().listen(_onFix, onError: (Object e) => state = state.copyWith(error: e));
    state = state.copyWith(status: SharingStatus.on);
    await ref.read(sharedPreferencesProvider).setString(prefsKey, '$vehicleType:$vehicleId');
    return SharingStartResult.started;
  }

  Future<void> _onFix(GpsFix fix) async {
    final now = DateTime.now();
    if (_lastAttempt != null && now.difference(_lastAttempt!) < kMinSendInterval) return;
    _lastAttempt = now;
    final type = state.vehicleType, id = state.vehicleId;
    if (type == null || id == null) return;
    try {
      final dio = ref.read(apiClientProvider);
      await apiCall(() => dio.post<Map<String, dynamic>>('/api/locations', data: {
            'vehicleType': type,
            'vehicleId': id,
            'latitude': fix.latitude,
            'longitude': fix.longitude,
            'accuracyMeters': fix.accuracyMeters,
            'speedKmh': fix.speedKmh,
            'heading': fix.heading,
            'recordedAt': fix.time.toIso8601String(),
          }));
      if (state.sharing(type, id)) {
        state = state.copyWith(lastSentAt: DateTime.now(), lastPoint: LatLng(fix.latitude, fix.longitude), clearError: true, sent: state.sent + 1);
      }
    } catch (e) {
      if (state.sharing(type, id)) state = state.copyWith(error: e);
    }
  }

  Future<void> stop() async {
    await _sub?.cancel();
    _sub = null;
    state = const SharingState();
    await ref.read(sharedPreferencesProvider).remove(prefsKey);
    try {
      await _gps.stopService();
    } catch (_) {
      // The service may already be gone (e.g. stopped from the notification).
    }
  }
}

final locationSharingProvider = NotifierProvider<LocationSharing, SharingState>(LocationSharing.new);
