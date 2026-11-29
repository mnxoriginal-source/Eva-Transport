import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../data/reports_repository.dart';
import 'report_labels.dart';

/// Read-only report view for the person who sent it: status, description and the timeline of status changes and replies.
/// (The administrator's editable version comes in step 5.)
class ReportDetailScreen extends ConsumerWidget {
  const ReportDetailScreen({super.key, required this.reportId});
  final int reportId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final detail = ref.watch(reportDetailProvider(reportId));
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: Text('#$reportId')),
      body: switch (detail) {
        AsyncData(:final value) => ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 24), children: [
            EvaCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Expanded(child: Text(value.report.title, style: theme.textTheme.titleLarge)),
                  StatusBadge(reportStatusText(tr, value.report.status), tone: reportStatusTone(value.report.status)),
                ]),
                const SizedBox(height: 8),
                Wrap(spacing: 8, runSpacing: 6, children: [
                  StatusBadge(reportTypeText(tr, value.report.type), dot: false),
                  StatusBadge(priorityText(tr, value.report.priority), tone: priorityTone(value.report.priority), dot: false),
                ]),
                const SizedBox(height: 12),
                Text(value.report.description, style: theme.textTheme.bodyMedium),
                if (value.report.resolutionDetails?.isNotEmpty ?? false) ...[
                  const SizedBox(height: 12),
                  CapsLabel(t('field.resolution')),
                  const SizedBox(height: 4),
                  Text(value.report.resolutionDetails!, style: theme.textTheme.bodyMedium),
                ],
              ]),
            ),
            const SizedBox(height: 16),
            CapsLabel(t('reports.history')),
            const SizedBox(height: 8),
            EvaCard(
              child: Column(children: [
                for (var i = 0; i < value.history.length; i++)
                  _TimelineItem(
                    last: i == value.history.length - 1,
                    title: value.history[i].toStatus != null && value.history[i].fromStatus != null
                        ? '${reportStatusText(tr, value.history[i].fromStatus!)} → ${reportStatusText(tr, value.history[i].toStatus!)}'
                        : (tr.has('m.report.action.${value.history[i].action}') ? t('m.report.action.${value.history[i].action}') : value.history[i].action),
                    note: value.history[i].note,
                    meta: '${value.history[i].changedByName} · ${formatDateTime(value.history[i].createdAt, tr)}',
                  ),
              ]),
            ),
          ]),
        AsyncError(:final error) => ErrorRetryView(error: error, onRetry: () => ref.invalidate(reportDetailProvider(reportId))),
        _ => StateView.loading(),
      },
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
