import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/auth/session.dart';
import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../reports/presentation/report_labels.dart';
import '../data/messages_repository.dart';

/// Conversations (design: shared-conversations): search, unread badges, new conversation sheet.
class ConversationsScreen extends ConsumerStatefulWidget {
  const ConversationsScreen({super.key, this.showBack = false});
  final bool showBack;

  @override
  ConsumerState<ConversationsScreen> createState() => _ConversationsScreenState();
}

class _ConversationsScreenState extends ConsumerState<ConversationsScreen> {
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final me = ref.watch(sessionProvider.notifier).user?.id ?? '';
    final list = ref.watch(conversationsProvider);

    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: widget.showBack,
        title: Text(t('m.nav.messages')),
        actions: [
          IconButton(key: const Key('new-conversation'), tooltip: t('m.chat.new'), icon: const Icon(Icons.edit_square), onPressed: () => _newConversation(context)),
          const SizedBox(width: 8),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(conversationsProvider);
          await ref.read(conversationsProvider.future).catchError((_) => <Conversation>[]);
        },
        child: switch (list) {
          AsyncValue(:final value?) => _list(context, tr, me, value),
          AsyncError(:final error) => ListView(children: [SizedBox(height: 420, child: ErrorRetryView(error: error, onRetry: () => ref.invalidate(conversationsProvider)))]),
          _ => StateView.loading(),
        },
      ),
    );
  }

  Widget _list(BuildContext context, Translations tr, String me, List<Conversation> all) {
    final t = tr.t;
    final q = _search.trim().toLowerCase();
    final items = q.isEmpty ? all : all.where((c) => c.displayName(me).toLowerCase().contains(q)).toList();
    final theme = Theme.of(context);
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: [
        TextField(
          decoration: InputDecoration(hintText: t('m.chat.search'), prefixIcon: const Icon(Icons.search_rounded)),
          onChanged: (v) => setState(() => _search = v),
        ),
        const SizedBox(height: 12),
        if (items.isEmpty)
          SizedBox(height: 340, child: StateView.empty(title: t('m.chat.empty'), message: t('m.chat.emptyHint'), icon: Icons.forum_outlined))
        else
          EvaCard(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Column(children: [
              for (var i = 0; i < items.length; i++) ...[
                if (i > 0) const Divider(),
                InkWell(
                  onTap: () => context.push('/chat/${items[i].id}'),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    child: Row(children: [
                      items[i].isGroup
                          ? const IconBox(Icons.campaign_outlined, size: 48)
                          : Initials(_initials(items[i].displayName(me)), size: 48),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text(items[i].displayName(me), maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleSmall),
                          Text(
                            items[i].lastMessage == null
                                ? '—'
                                : '${items[i].lastMessage!.senderUserId == me ? '${t('m.chat.you')}: ' : ''}${items[i].lastMessage!.content}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.bodySmall,
                          ),
                        ]),
                      ),
                      const SizedBox(width: 8),
                      Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                        Text(timeAgo(items[i].lastMessageAt, tr), style: theme.textTheme.bodySmall),
                        if (items[i].unreadCount > 0) ...[
                          const SizedBox(height: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                            decoration: BoxDecoration(color: context.eva.primary, borderRadius: BorderRadius.circular(99)),
                            child: Text('${items[i].unreadCount}', style: TextStyle(color: context.eva.onPrimary, fontSize: 11, fontWeight: FontWeight.w700)),
                          ),
                        ],
                      ]),
                    ]),
                  ),
                ),
              ],
            ]),
          ),
      ],
    );
  }

  static String _initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '?';
    return (parts.first[0] + (parts.length > 1 ? parts.last[0] : '')).toUpperCase();
  }

  Future<void> _newConversation(BuildContext context) async {
    final contact = await showModalBottomSheet<Contact>(context: context, isScrollControlled: true, builder: (_) => const _ContactPicker());
    if (contact == null) return;
    final conv = await ref.read(messagesRepositoryProvider).start([contact.userId]);
    ref.invalidate(conversationsProvider);
    if (context.mounted) context.push('/chat/${conv.id}');
  }
}

class _ContactPicker extends ConsumerStatefulWidget {
  const _ContactPicker();

  @override
  ConsumerState<_ContactPicker> createState() => _ContactPickerState();
}

class _ContactPickerState extends ConsumerState<_ContactPicker> {
  String _search = '';

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final contacts = ref.watch(contactsProvider(_search));
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(16, 0, 16, MediaQuery.viewInsetsOf(context).bottom + 16),
        child: SizedBox(
          height: MediaQuery.sizeOf(context).height * 0.7,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(tr.t('m.chat.new'), style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 12),
            TextField(
              autofocus: true,
              decoration: InputDecoration(hintText: tr.t('m.chat.searchContacts'), prefixIcon: const Icon(Icons.search_rounded)),
              onChanged: (v) => setState(() => _search = v.trim()),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: switch (contacts) {
                AsyncData(:final value) when value.isEmpty => StateView.empty(title: tr.t('common.empty')),
                AsyncValue(:final value?) => ListView.separated(
                    itemCount: value.length,
                    separatorBuilder: (_, _) => const Divider(),
                    itemBuilder: (_, i) => ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Initials(_ConversationsScreenState._initials(value[i].fullName)),
                      title: Text(value[i].fullName),
                      subtitle: Text([roleLabel(tr, value[i].role), ?value[i].companyName].join(' · ')),
                      onTap: () => Navigator.pop(context, value[i]),
                    ),
                  ),
                AsyncError(:final error) => ErrorRetryView(error: error, onRetry: () => ref.invalidate(contactsProvider(_search))),
                _ => StateView.loading(),
              },
            ),
          ]),
        ),
      ),
    );
  }
}
