import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/auth/auth_models.dart';
import '../../../core/auth/session.dart';
import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../admin/data/admin_repository.dart';
import '../data/reports_repository.dart';
import 'report_labels.dart';

/// Report view (design: admin-report-detail). Everyone sees the report, its files and the timeline;
/// the administrator also changes the status, assigns it and adds comments.
class ReportDetailScreen extends ConsumerWidget {
  const ReportDetailScreen({super.key, required this.reportId});
  final int reportId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final detail = ref.watch(reportDetailProvider(reportId));
    final admin = ref.watch(sessionProvider.notifier).user?.role == AppRole.admin;
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('#$reportId'),
        if (detail.value != null) Text(reportTypeText(tr, detail.value!.report.type), style: theme.textTheme.bodySmall),
      ])),
      bottomNavigationBar: admin && detail.value != null ? _CommentBar(reportId: reportId) : null,
      body: switch (detail) {
        AsyncValue(:final value?) => RefreshIndicator(
            onRefresh: () async => ref.invalidate(reportDetailProvider(reportId)),
            child: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 24), children: [
              EvaCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Expanded(child: Text(value.report.title, style: theme.textTheme.titleLarge)),
                    StatusBadge(priorityText(tr, value.report.priority), tone: priorityTone(value.report.priority), dot: false),
                  ]),
                  const SizedBox(height: 8),
                  Text(value.report.description, style: theme.textTheme.bodyMedium),
                  if (value.attachments.isNotEmpty) ...[
                    const SizedBox(height: 12),
                    Wrap(spacing: 8, runSpacing: 8, children: [for (final a in value.attachments) _AttachmentChip(reportId: reportId, a: a)]),
                  ],
                  const SizedBox(height: 12),
                  Wrap(spacing: 14, runSpacing: 6, children: [
                    if (value.report.busPlateNumber != null) _Meta(Icons.directions_bus_outlined, value.report.busPlateNumber!),
                    if (value.report.truckPlateNumber != null) _Meta(Icons.local_shipping_outlined, value.report.truckPlateNumber!),
                    if (value.report.createdByName != null) _Meta(Icons.person_outline_rounded, value.report.createdByName!),
                    _Meta(Icons.schedule_rounded, formatDateTime(value.report.createdAt, tr)),
                  ]),
                  if (!admin) ...[
                    const SizedBox(height: 12),
                    StatusBadge(reportStatusText(tr, value.report.status), tone: reportStatusTone(value.report.status)),
                  ],
                  if (value.report.resolutionDetails?.isNotEmpty ?? false) ...[
                    const SizedBox(height: 12),
                    CapsLabel(t('field.resolution')),
                    const SizedBox(height: 4),
                    Text(value.report.resolutionDetails!, style: theme.textTheme.bodyMedium),
                  ],
                ]),
              ),
              if (admin) ...[const SizedBox(height: 16), _AdminControls(report: value.report)],
              const SizedBox(height: 16),
              CapsLabel(t('reports.history')),
              const SizedBox(height: 8),
              EvaCard(
                child: Column(children: [
                  // Newest first, like the design.
                  for (final (i, h) in value.history.reversed.indexed)
                    _TimelineItem(
                      last: i == value.history.length - 1,
                      title: h.toStatus != null && h.fromStatus != null
                          ? '${reportStatusText(tr, h.fromStatus!)} → ${reportStatusText(tr, h.toStatus!)}'
                          : (tr.has('m.report.action.${h.action}') ? t('m.report.action.${h.action}') : h.action),
                      note: h.note,
                      meta: '${h.changedByName} · ${timeAgo(h.createdAt, tr)}',
                    ),
                ]),
              ),
            ]),
          ),
        AsyncError(:final error) => ErrorRetryView(error: error, onRetry: () => ref.invalidate(reportDetailProvider(reportId))),
        _ => StateView.loading(),
      },
    );
  }
}

class _Meta extends StatelessWidget {
  const _Meta(this.icon, this.text);
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 16, color: context.eva.mutedForeground),
        const SizedBox(width: 4),
        Text(text, style: Theme.of(context).textTheme.bodySmall),
      ]);
}

/// A photo opens full screen (downloaded with the user's token); a PDF shows its name and size.
class _AttachmentChip extends ConsumerWidget {
  const _AttachmentChip({required this.reportId, required this.a});
  final int reportId;
  final ReportAttachment a;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    return ActionChip(
      key: Key('attachment-${a.id}'),
      avatar: Icon(a.isImage ? Icons.image_outlined : Icons.picture_as_pdf_outlined, size: 18),
      label: Text('${a.fileName.length > 18 ? '${a.fileName.substring(0, 16)}…' : a.fileName} · ${(a.sizeBytes / 1024).ceil()} KB'),
      onPressed: () async {
        if (!a.isImage) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(t('m.admin.pdfOnWeb'))));
          return;
        }
        await showDialog<void>(
          context: context,
          builder: (ctx) => Dialog(
            insetPadding: const EdgeInsets.all(12),
            child: FutureBuilder(
              future: ref.read(adminRepositoryProvider).attachment(reportId, a.id),
              builder: (ctx, snap) => snap.hasData
                  ? InteractiveViewer(child: Image.memory(snap.data!))
                  : SizedBox(height: 240, child: Center(child: snap.hasError ? Text(errorText(ref.read(translationsProvider), snap.error!)) : const CircularProgressIndicator())),
            ),
          ),
        );
      },
    );
  }
}

/// Status + "Assigned to" (admin).
class _AdminControls extends ConsumerStatefulWidget {
  const _AdminControls({required this.report});
  final Report report;

  @override
  ConsumerState<_AdminControls> createState() => _AdminControlsState();
}

class _AdminControlsState extends ConsumerState<_AdminControls> {
  bool _busy = false;

  Future<void> _run(Future<void> Function() action) async {
    final tr = ref.read(translationsProvider);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await action();
      messenger.showSnackBar(SnackBar(content: Text(tr.t('common.saved'))));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(tr, e))));
    } finally {
      ref.invalidate(reportDetailProvider(widget.report.id));
      ref.invalidate(adminReportsProvider);
      ref.invalidate(managerDashboardProvider);
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _status(String to) async {
    final tr = ref.read(translationsProvider);
    String? resolution;
    if (to == 'Resolved') {
      final c = TextEditingController(text: widget.report.resolutionDetails ?? '');
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(tr.t('field.resolution')),
          content: TextField(key: const Key('resolution'), controller: c, minLines: 3, maxLines: 6, decoration: InputDecoration(hintText: tr.t('m.admin.resolutionNeeded'))),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(tr.t('common.cancel'))),
            TextButton(key: const Key('resolution-save'), onPressed: () => Navigator.pop(ctx, true), child: Text(tr.t('common.save'))),
          ],
        ),
      );
      resolution = c.text.trim();
      c.dispose();
      if (ok != true || resolution.isEmpty) return;
    }
    await _run(() => ref.read(adminRepositoryProvider).setReportStatus(widget.report.id, to, resolution: resolution));
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final r = widget.report;
    final me = ref.watch(sessionProvider.notifier).user;
    final admins = ref.watch(adminUsersProvider).value ?? const <UserRow>[];
    final next = nextReportStatuses(r.status);
    Widget box(String label, Widget child) => Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [CapsLabel(label), const SizedBox(height: 8), child]));
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      box(
        t('field.status'),
        DropdownButtonFormField<String>(
          key: const Key('report-status'),
          initialValue: r.status,
          isExpanded: true,
          items: [
            DropdownMenuItem(value: r.status, child: Text(reportStatusText(tr, r.status))),
            for (final s in next) DropdownMenuItem(value: s, child: Text(reportStatusText(tr, s))),
          ],
          onChanged: _busy ? null : (s) => s != null && s != r.status ? _status(s) : null,
        ),
      ),
      const SizedBox(width: 12),
      box(
        t('field.assignee'),
        DropdownButtonFormField<String?>(
          key: const Key('report-assignee'),
          initialValue: r.assignedToUserId,
          isExpanded: true,
          items: [
            if (r.assignedToUserId == null) DropdownMenuItem<String?>(value: null, child: Text(t('m.admin.unassigned'))),
            if (r.assignedToUserId != null && !admins.any((a) => a.id == r.assignedToUserId))
              DropdownMenuItem<String?>(value: r.assignedToUserId, child: Text(r.assignedToName ?? '—')),
            for (final a in admins) DropdownMenuItem<String?>(value: a.id, child: Text(a.id == me?.id ? t('m.admin.assignToMe') : a.fullName, overflow: TextOverflow.ellipsis)),
          ],
          onChanged: _busy ? null : (id) => id != null && id != r.assignedToUserId ? _run(() => ref.read(adminRepositoryProvider).assignReport(r.id, id)) : null,
        ),
      ),
    ]);
  }
}

/// "Add a comment…" bar (admin).
class _CommentBar extends ConsumerStatefulWidget {
  const _CommentBar({required this.reportId});
  final int reportId;

  @override
  ConsumerState<_CommentBar> createState() => _CommentBarState();
}

class _CommentBarState extends ConsumerState<_CommentBar> {
  final _c = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _c.text.trim();
    if (text.isEmpty) return;
    final tr = ref.read(translationsProvider);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await ref.read(adminRepositoryProvider).commentReport(widget.reportId, text);
      _c.clear();
      ref.invalidate(reportDetailProvider(widget.reportId));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(tr, e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(translationsProvider).t;
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(12, 8, 12, 8 + MediaQuery.viewInsetsOf(context).bottom),
        child: Row(children: [
          Expanded(
            child: TextField(
              key: const Key('comment-input'),
              controller: _c,
              minLines: 1,
              maxLines: 4,
              maxLength: 2000,
              decoration: InputDecoration(hintText: t('m.admin.addComment'), counterText: ''),
            ),
          ),
          const SizedBox(width: 8),
          IconButton.filled(
            key: const Key('comment-send'),
            onPressed: _busy ? null : _send,
            icon: _busy ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send_rounded),
          ),
        ]),
      ),
    );
  }
}

class _TimelineItem extends StatelessWidget {
  const _TimelineItem({required this.title, required this.meta, this.note, required this.last});
  final String title, meta;
  final String? note;
  final bool last;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    final theme = Theme.of(context);
    return IntrinsicHeight(
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          width: 20,
          child: Column(children: [
            const SizedBox(height: 4),
            Container(width: 12, height: 12, decoration: BoxDecoration(color: c.primary, shape: BoxShape.circle)),
            if (!last) Expanded(child: Container(width: 2, margin: const EdgeInsets.symmetric(vertical: 4), color: c.border)),
          ]),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(bottom: last ? 0 : 14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: theme.textTheme.titleSmall),
              if (note?.isNotEmpty ?? false) Text(note!, style: theme.textTheme.bodyMedium),
              Text(meta, style: theme.textTheme.bodySmall),
            ]),
          ),
        ),
      ]),
    );
  }
}
