import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/auth/session.dart';
import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/realtime/realtime.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../reports/presentation/report_labels.dart';
import '../data/messages_repository.dart';

/// One conversation (design: shared-chat). History from the API, new messages live via SignalR, marks read on open.
class ChatScreen extends ConsumerStatefulWidget {
  const ChatScreen({super.key, required this.conversationId});
  final int conversationId;

  @override
  ConsumerState<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends ConsumerState<ChatScreen> {
  final _text = TextEditingController();
  final _scroll = ScrollController();
  List<ChatMessage>? _messages;
  Object? _error;
  bool _sending = false;
  StreamSubscription<RealtimeEvent>? _sub;

  MessagesRepository get _repo => ref.read(messagesRepositoryProvider);

  @override
  void initState() {
    super.initState();
    _load();
    _sub = ref.read(realtimeProvider).on('message').listen((e) {
      final m = ChatMessage.fromJson(e.data);
      if (m.conversationId != widget.conversationId) return;
      _add(m);
      // Read while the chat is open → the tab badge must not count it.
      _repo.markRead(widget.conversationId).then((_) {
        if (mounted) ref.invalidate(unreadMessagesProvider);
      }, onError: (_) {});
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final list = await _repo.messages(widget.conversationId);
      if (!mounted) return;
      setState(() => _messages = list);
      await _repo.markRead(widget.conversationId);
      ref.invalidate(conversationsProvider);
      ref.invalidate(unreadMessagesProvider);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  void _add(ChatMessage m) {
    if (!mounted) return;
    setState(() {
      final list = [...?_messages];
      if (!list.any((x) => x.id == m.id)) list.add(m);
      _messages = list;
    });
  }

  Future<void> _send([String? preset]) async {
    final text = (preset ?? _text.text).trim();
    if (text.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      _add(await _repo.send(widget.conversationId, text));
      if (preset == null) _text.clear();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(errorText(ref.read(translationsProvider), e))));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final c = context.eva;
    final me = ref.watch(sessionProvider.notifier).user?.id ?? '';
    final conv = ref.watch(conversationProvider(widget.conversationId)).value;
    final title = conv?.displayName(me) ?? '';
    final other = conv?.participants.where((p) => p.userId != me).firstOrNull;
    final messages = (_messages ?? const <ChatMessage>[]).reversed.toList();

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: Row(children: [
          Initials(title.isEmpty ? '?' : title.trim()[0].toUpperCase(), size: 38),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.titleMedium),
              if (other != null) Text(roleLabel(tr, other.role), style: Theme.of(context).textTheme.bodySmall),
            ]),
          ),
        ]),
      ),
      body: Column(children: [
        Expanded(
          child: _error != null && _messages == null
              ? ErrorRetryView(error: _error!, onRetry: _load)
              : _messages == null
                  ? StateView.loading()
                  : messages.isEmpty
                      ? StateView.empty(title: t('m.chat.noMessages'), icon: Icons.chat_bubble_outline_rounded)
                      : ListView.builder(
                          controller: _scroll,
                          reverse: true,
                          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                          itemCount: messages.length,
                          itemBuilder: (_, i) => _Bubble(m: messages[i], mine: messages[i].senderUserId == me, tr: tr),
                        ),
        ),
        Container(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
          decoration: BoxDecoration(color: c.nav, border: Border(top: BorderSide(color: c.border))),
          child: SafeArea(
            top: false,
            child: Row(children: [
              Expanded(
                child: TextField(
                  key: const Key('chat-input'),
                  controller: _text,
                  minLines: 1,
                  maxLines: 4,
                  maxLength: 2000,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => _send(),
                  decoration: InputDecoration(
                    hintText: t('m.chat.typeHint'),
                    counterText: '',
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(28), borderSide: BorderSide(color: c.border)),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(28), borderSide: BorderSide(color: c.border)),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Material(
                color: c.primary,
                shape: const CircleBorder(),
                child: InkWell(
                  key: const Key('chat-send'),
                  customBorder: const CircleBorder(),
                  onTap: _sending ? null : _send,
                  child: SizedBox(
                    width: 48,
                    height: 48,
                    child: _sending
                        ? Padding(padding: const EdgeInsets.all(14), child: CircularProgressIndicator(strokeWidth: 2, color: c.onPrimary))
                        : Icon(Icons.send_rounded, color: c.onPrimary, textDirection: tr.direction),
                  ),
                ),
              ),
            ]),
          ),
        ),
      ]),
    );
  }
}

class _Bubble extends StatelessWidget {
  const _Bubble({required this.m, required this.mine, required this.tr});
  final ChatMessage m;
  final bool mine;
  final Translations tr;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    return Align(
      alignment: mine ? AlignmentDirectional.centerEnd : AlignmentDirectional.centerStart,
      child: Container(
        margin: const EdgeInsets.symmetric(vertical: 4),
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.78),
        padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
        decoration: BoxDecoration(
          color: mine ? c.primary : c.secondary,
          borderRadius: BorderRadiusDirectional.only(
            topStart: const Radius.circular(18),
            topEnd: const Radius.circular(18),
            bottomStart: Radius.circular(mine ? 18 : 6),
            bottomEnd: Radius.circular(mine ? 6 : 18),
          ),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
          if (!mine && m.senderName.isNotEmpty)
            Align(alignment: AlignmentDirectional.centerStart, child: Text(m.senderName, style: TextStyle(fontSize: 11, color: c.primaryText, fontWeight: FontWeight.w600))),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: Text(m.content, style: TextStyle(color: mine ? c.onPrimary : c.foreground, fontSize: 14, height: 1.4)),
          ),
          const SizedBox(height: 4),
          Text(formatTime(m.sentAt, tr), style: TextStyle(fontSize: 11, color: (mine ? c.onPrimary : c.mutedForeground).withValues(alpha: 0.75))),
        ]),
      ),
    );
  }
}
