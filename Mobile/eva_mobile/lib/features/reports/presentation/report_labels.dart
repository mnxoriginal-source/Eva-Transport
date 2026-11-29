import '../../../core/i18n/i18n.dart';
import '../../../core/widgets/eva_widgets.dart';

String reportStatusText(Translations tr, String s) => tr.has('reportStatus.$s') ? tr.t('reportStatus.$s') : s;
String reportTypeText(Translations tr, String s) => tr.has('reportType.$s') ? tr.t('reportType.$s') : s;
String priorityText(Translations tr, String s) => tr.has('priority.$s') ? tr.t('priority.$s') : s;

BadgeTone reportStatusTone(String s) => switch (s) {
      'Resolved' || 'Closed' => BadgeTone.success,
      'Rejected' => BadgeTone.destructive,
      'InProgress' || 'Assigned' || 'UnderReview' => BadgeTone.primary,
      _ => BadgeTone.warning,
    };

BadgeTone priorityTone(String p) => switch (p) {
      'Critical' || 'High' => BadgeTone.destructive,
      'Medium' => BadgeTone.warning,
      _ => BadgeTone.muted,
    };

/// Display name of a server role.
String roleLabel(Translations tr, String role) => switch (role) {
      'Admin' || 'Supervisor' => tr.t('role.admin'),
      'BusDriver' => tr.t('role.bus'),
      'TruckDriver' => tr.t('role.truck'),
      _ => tr.t('role.worker'),
    };
