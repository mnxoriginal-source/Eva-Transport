import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../data/reports_repository.dart';
import 'report_labels.dart';

/// "Report a problem" bottom sheet (design: employee-report-sheet, busdriver-report-sheet, truckdriver-report-sheet).
/// [types] are the report types the role may use (the server enforces the same rule).
class ReportSheet extends ConsumerStatefulWidget {
  const ReportSheet({super.key, required this.types, this.titleKey = 'm.report.title', this.busId, this.truckId, this.busTripId, this.truckTripId});

  final List<String> types;
  final String titleKey;
  final int? busId, truckId, busTripId, truckTripId;

  /// Opens the sheet; returns true when a report was sent.
  static Future<bool> show(BuildContext context, {required List<String> types, String titleKey = 'm.report.title', int? busId, int? truckId, int? busTripId, int? truckTripId}) async =>
      await showModalBottomSheet<bool>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => ReportSheet(types: types, titleKey: titleKey, busId: busId, truckId: truckId, busTripId: busTripId, truckTripId: truckTripId),
      ) ??
      false;

  @override
  ConsumerState<ReportSheet> createState() => _ReportSheetState();
}

class _ReportSheetState extends ConsumerState<ReportSheet> {
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _description = TextEditingController();
  late String _type = widget.types.first;
  String _priority = 'Medium';
  final _files = <PickedAttachment>[];
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _photo() async {
    final x = await ImagePicker().pickImage(source: ImageSource.camera, maxWidth: 2000, imageQuality: 80);
    if (x != null) setState(() => _files.add(PickedAttachment(x.path, x.name)));
  }

  Future<void> _file() async {
    final f = await FilePicker.pickFile(type: FileType.custom, allowedExtensions: const ['jpg', 'jpeg', 'png', 'webp', 'pdf']);
    if (f?.path != null) setState(() => _files.add(PickedAttachment(f!.path!, f.name)));
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(reportsRepositoryProvider).create(
            type: _type,
            title: _title.text,
            description: _description.text,
            priority: _priority,
            busId: widget.busId,
            truckId: widget.truckId,
            busTripId: widget.busTripId,
            truckTripId: widget.truckTripId,
            attachments: _files,
          );
      ref.invalidate(myReportsProvider);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = errorText(ref.read(translationsProvider), e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final c = context.eva;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Form(
        key: _form,
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          children: [
            Text(t(widget.titleKey), style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 16),
            if (widget.types.length > 1) ...[
              CapsLabel(t('field.type')),
              const SizedBox(height: 8),
              Wrap(spacing: 8, runSpacing: 8, children: [
                for (final type in widget.types)
                  ChoiceChip(key: Key('type-$type'), label: Text(reportTypeText(tr, type)), selected: _type == type, onSelected: (_) => setState(() => _type = type)),
              ]),
              const SizedBox(height: 16),
            ],
            CapsLabel(t('field.title')),
            const SizedBox(height: 8),
            TextFormField(
              key: const Key('report-title'),
              controller: _title,
              maxLength: 150,
              decoration: const InputDecoration(counterText: ''),
              validator: (v) => (v?.trim().length ?? 0) < 3 ? t('m.report.titleShort') : null,
            ),
            const SizedBox(height: 14),
            CapsLabel(t('field.description')),
            const SizedBox(height: 8),
            TextFormField(
              key: const Key('report-description'),
              controller: _description,
              minLines: 3,
              maxLines: 6,
              maxLength: 4000,
              decoration: InputDecoration(hintText: t('worker.report.placeholder'), counterText: ''),
              validator: (v) => (v?.trim().length ?? 0) < 5 ? t('m.report.descriptionShort') : null,
            ),
            const SizedBox(height: 14),
            CapsLabel(t('field.priority')),
            const SizedBox(height: 8),
            Wrap(spacing: 8, children: [
              for (final p in const ['Low', 'Medium', 'High', 'Critical'])
                ChoiceChip(label: Text(priorityText(tr, p)), selected: _priority == p, onSelected: (_) => setState(() => _priority = p)),
            ]),
            const SizedBox(height: 16),
            Wrap(spacing: 8, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
              OutlinedButton.icon(onPressed: _busy ? null : _photo, icon: const Icon(Icons.photo_camera_outlined, size: 18), label: Text(t('m.report.photo'))),
              OutlinedButton.icon(onPressed: _busy ? null : _file, icon: const Icon(Icons.attach_file_rounded, size: 18), label: Text(t('m.report.file'))),
              Text(t('m.report.fileRules'), style: Theme.of(context).textTheme.bodySmall),
            ]),
            for (final f in _files)
              ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                leading: Icon(f.name.toLowerCase().endsWith('.pdf') ? Icons.picture_as_pdf_outlined : Icons.image_outlined),
                title: Text(f.name, maxLines: 1, overflow: TextOverflow.ellipsis),
                trailing: IconButton(icon: const Icon(Icons.close_rounded), onPressed: () => setState(() => _files.remove(f))),
              ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: TextStyle(color: c.destructiveText)),
            ],
            const SizedBox(height: 20),
            EvaButton(key: const Key('report-submit'), label: t('worker.report.submit'), icon: Icons.send_rounded, loading: _busy, onPressed: _submit),
          ],
        ),
      ),
    );
  }
}
