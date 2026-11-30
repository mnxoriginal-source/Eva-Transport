import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../data/reports_repository.dart';
import 'report_labels.dart';
import 'report_sheet.dart';

/// "My reports" (design: employee-report): filters, status, the administrator's resolution, "New report" button.
class MyReportsScreen extends ConsumerStatefulWidget {
  const MyReportsScreen({super.key, required this.types, this.sheetTitleKey = 'm.report.title', this.busId, this.truckId, this.busTripId, this.truckTripId});
  final List<String> types;
  final String sheetTitleKey;
  final int? busId, truckId, busTripId, truckTripId;

  @override
  ConsumerState<MyReportsScreen> createState() => _MyReportsScreenState();
}

class _MyReportsScreenState extends ConsumerState<MyReportsScreen> {
  int _filter = 0; // 0 all, 1 open, 2 resolved

  static bool _isDone(String s) => s == 'Resolved' || s == 'Closed' || s == 'Rejected';

  Future<void> _new() async {
    final t = ref.read(translationsProvider).t;
    final messenger = ScaffoldMessenger.of(context);
    final sent = await ReportSheet.show(context, types: widget.types, titleKey: widget.sheetTitleKey, busId: widget.busId, truckId: widget.truckId,
        busTripId: widget.busTripId, truckTripId: widget.truckTripId);
    if (sent) messenger.showSnackBar(SnackBar(content: Text(t('reports.submitted'))));
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final list = ref.watch(myReportsProvider);
    return Scaffold(
      appBar: AppBar(automaticallyImplyLeading: false, title: Text(t('reports.mine'))),
      floatingActionButton: FloatingActionButton.extended(
        key: const Key('new-report'),
        onPressed: _new,
        icon: const Icon(Icons.add_rounded),
        label: Text(t('reports.new')),
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(myReportsProvider);
          await ref.read(myReportsProvider.future).catchError((_) => <Report>[]);
        },
        child: switch (list) {
          AsyncValue(:final value?) => _list(context, tr, value),
          AsyncError(:final error) => ListView(children: [SizedBox(height: 420, child: ErrorRetryView(error: error, onRetry: () => ref.invalidate(myReportsProvider)))]),
          _ => StateView.loading(),
        },
      ),
    );
  }

  Widget _list(BuildContext context, Translations tr, List<Report> all) {
    final t = tr.t;
    final items = switch (_filter) { 1 => all.where((r) => !_isDone(r.status)).toList(), 2 => all.where((r) => _isDone(r.status)).toList(), _ => all };
    final theme = Theme.of(context);
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
      children: [
        Wrap(spacing: 8, children: [
          for (final (i, key) in const [(0, 'common.all'), (1, 'reportStatus.Open'), (2, 'reportStatus.Resolved')])
            ChoiceChip(label: Text(t(key)), selected: _filter == i, onSelected: (_) => setState(() => _filter = i)),
        ]),
        const SizedBox(height: 12),
        if (items.isEmpty)
          SizedBox(height: 340, child: StateView.empty(title: t('m.report.empty'), message: t('m.report.emptyHint'), icon: Icons.description_outlined))
        else
          for (final r in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: EvaCard(
                onTap: () => context.push('/report/${r.id}'),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Expanded(child: Text(r.title, style: theme.textTheme.titleSmall)),
                    const SizedBox(width: 8),
                    StatusBadge(reportStatusText(tr, r.status), tone: reportStatusTone(r.status)),
                  ]),
                  const SizedBox(height: 4),
                  Text(
                    [reportTypeText(tr, r.type), ?r.busPlateNumber, ?r.truckPlateNumber, formatDateTime(r.createdAt, tr)].join(' · '),
                    style: theme.textTheme.bodySmall,
                  ),
                  if (r.resolutionDetails != null && r.resolutionDetails!.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Text('${t('field.resolution')}: ${r.resolutionDetails}', style: theme.textTheme.bodySmall),
                  ],
                ]),
              ),
            ),
      ],
    );
  }
}
