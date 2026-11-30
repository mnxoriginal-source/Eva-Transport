import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/models.dart';
import '../../../core/network/api_client.dart';
import '../../../core/realtime/realtime.dart';

/// Conversations with last message and unread count; refreshed on every "message" / "conversationRead" event.
final conversationsProvider = FutureProvider.autoDispose<List<Conversation>>((ref) async {
  final rt = ref.watch(realtimeProvider);
  final subs = [rt.on('message').listen((_) => ref.invalidateSelf()), rt.on('conversationRead').listen((_) => ref.invalidateSelf())];
  ref.onDispose(() {
    for (final s in subs) {
      s.cancel();
    }
  });
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<List<dynamic>>('/api/conversations'));
  return res.data!.map((e) => Conversation.fromJson(e as Map<String, dynamic>)).toList();
});

/// Total unread messages for the tab badge.
final unreadMessagesProvider = FutureProvider.autoDispose<int>((ref) async {
  // New message, or a conversation read here or on another device.
  final rt = ref.watch(realtimeProvider);
  final sub = rt.events.where((e) => e.name == 'message' || e.name == 'conversationRead').listen((_) => ref.invalidateSelf());
  ref.onDispose(sub.cancel);
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/conversations/unread-count'));
  return res.data!['count'] as int? ?? 0;
});

final conversationProvider = FutureProvider.autoDispose.family<Conversation, int>((ref, id) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/conversations/$id'));
  return Conversation.fromJson(res.data!);
});

final contactsProvider = FutureProvider.autoDispose.family<List<Contact>, String>((ref, search) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<List<dynamic>>('/api/conversations/contacts', queryParameters: {if (search.isNotEmpty) 'search': search}));
  return res.data!.map((e) => Contact.fromJson(e as Map<String, dynamic>)).toList();
});

class MessagesRepository {
  MessagesRepository(this.ref);
  final Ref ref;

  Future<List<ChatMessage>> messages(int conversationId, {int? beforeId}) async {
    final dio = ref.read(apiClientProvider);
    final res = await apiCall(() => dio.get<List<dynamic>>('/api/conversations/$conversationId/messages',
        queryParameters: {'take': 50, 'beforeId': ?beforeId}));
    return res.data!.map((e) => ChatMessage.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<ChatMessage> send(int conversationId, String content) async {
    final dio = ref.read(apiClientProvider);
    final res = await apiCall(() => dio.post<Map<String, dynamic>>('/api/conversations/$conversationId/messages', data: {'content': content}));
    return ChatMessage.fromJson(res.data!);
  }

  /// Opens (or reuses) a 1:1 conversation, optionally with a first message.
  Future<Conversation> start(List<String> userIds, {String? message}) async {
    final dio = ref.read(apiClientProvider);
    final res = await apiCall(() => dio.post<Map<String, dynamic>>('/api/conversations',
        data: {'participantUserIds': userIds, 'message': ?message}));
    return Conversation.fromJson(res.data!);
  }

  Future<void> markRead(int conversationId) async {
    final dio = ref.read(apiClientProvider);
    await apiCall(() => dio.post<void>('/api/conversations/$conversationId/read'));
  }
}

final messagesRepositoryProvider = Provider<MessagesRepository>(MessagesRepository.new);
