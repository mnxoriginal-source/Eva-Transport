import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:signalr_netcore/signalr_client.dart';

import '../auth/session.dart';
import '../config/app_config.dart';

enum RealtimeStatus { disconnected, connecting, connected, reconnecting }

/// One server → client event from /hubs/eva: message, conversationRead, notification, location.
class RealtimeEvent {
  const RealtimeEvent(this.name, this.data);
  final String name;
  final Map<String, dynamic> data;
}

/// SignalR connection (same hub and events as the web's src/lib/realtime.ts). Connects while signed in,
/// reconnects automatically (0, 2, 5, 10, 30 s) and retries every 30 s after the connection was closed.
class RealtimeService {
  RealtimeService(this._baseUrl, this._token);

  final String _baseUrl;
  final Future<String?> Function() _token;
  final _events = StreamController<RealtimeEvent>.broadcast();
  final status = ValueNotifier(RealtimeStatus.disconnected);
  HubConnection? _hub;
  Timer? _retry;
  bool _wanted = false;

  static const eventNames = ['message', 'conversationRead', 'notification', 'location'];

  Stream<RealtimeEvent> get events => _events.stream;
  Stream<RealtimeEvent> on(String name) => _events.stream.where((e) => e.name == name);

  Future<void> connect() async {
    _wanted = true;
    if (_hub != null) return;
    final hub = HubConnectionBuilder()
        .withUrl('$_baseUrl/hubs/eva', options: HttpConnectionOptions(accessTokenFactory: () async => await _token() ?? ''))
        .withAutomaticReconnect(retryDelays: [0, 2000, 5000, 10000, 30000])
        .build();
    for (final name in eventNames) {
      hub.on(name, (args) {
        final first = args?.isNotEmpty == true ? args!.first : null;
        if (first is Map) _events.add(RealtimeEvent(name, Map<String, dynamic>.from(first)));
      });
    }
    hub.onreconnecting(({error}) => status.value = RealtimeStatus.reconnecting);
    hub.onreconnected(({connectionId}) => status.value = RealtimeStatus.connected);
    hub.onclose(({error}) {
      status.value = RealtimeStatus.disconnected;
      _hub = null;
      _scheduleRetry();
    });
    _hub = hub;
    status.value = RealtimeStatus.connecting;
    try {
      await hub.start();
      status.value = RealtimeStatus.connected;
    } catch (_) {
      status.value = RealtimeStatus.disconnected;
      _hub = null;
      _scheduleRetry();
    }
  }

  void _scheduleRetry() {
    _retry?.cancel();
    if (_wanted) _retry = Timer(const Duration(seconds: 30), connect);
  }

  Future<void> disconnect() async {
    _wanted = false;
    _retry?.cancel();
    final hub = _hub;
    _hub = null;
    status.value = RealtimeStatus.disconnected;
    if (hub != null) {
      try {
        await hub.stop();
      } catch (_) {}
    }
  }

  void dispose() {
    disconnect();
    _events.close();
    status.dispose();
  }
}

final realtimeProvider = Provider<RealtimeService>((ref) {
  final session = ref.read(sessionProvider.notifier);
  final service = RealtimeService(ref.watch(apiUrlProvider), session.validAccessToken);
  ref.onDispose(service.dispose);
  return service;
});

/// Keeps the hub connected while someone is signed in (watched by the app widget).
final realtimeConnectorProvider = Provider<void>((ref) {
  final service = ref.watch(realtimeProvider);
  void apply(SessionState s) => s is SignedIn && !s.user.mustChangePassword ? service.connect() : service.disconnect();
  ref.listen(sessionProvider, (_, next) => apply(next));
  apply(ref.read(sessionProvider));
});
