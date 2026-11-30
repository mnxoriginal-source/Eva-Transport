import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/auth/auth_models.dart';
import '../../../core/auth/session.dart';
import '../../../core/i18n/i18n.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../employee/data/employee_repository.dart';

String roleKeyOf(AppRole role) => switch (role) {
      AppRole.admin => 'role.admin',
      AppRole.busDriver => 'role.bus',
      AppRole.truckDriver => 'role.truck',
      AppRole.employee => 'role.worker',
    };

/// "My profile" (design: shared-profile): read-only details of the signed-in account + change password.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final theme = Theme.of(context);
    final user = ref.watch(sessionProvider.notifier).user;
    if (user == null) return const Scaffold(body: SizedBox.shrink());
    // The employee's pickup point comes with their dashboard.
    final pickup = user.role == AppRole.employee ? ref.watch(employeeDashboardProvider).value?.employee?.pickupLocation : null;
    Widget row(IconData icon, String value, String label, {TextDirection? dir}) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(children: [
            IconBox(icon),
            const SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(value, style: theme.textTheme.titleSmall, textDirection: dir),
                Text(label, style: theme.textTheme.bodySmall),
              ]),
            ),
          ]),
        );
    final rows = <Widget>[
      row(Icons.mail_outline_rounded, user.email, t('profile.email'), dir: TextDirection.ltr),
      if (user.phoneNumber?.isNotEmpty ?? false) row(Icons.call_outlined, user.phoneNumber!, t('profile.phone'), dir: TextDirection.ltr),
      if (user.companyName != null) row(Icons.apartment_outlined, user.companyName!, t('profile.company')),
      if (pickup != null) row(Icons.place_outlined, pickup, t('field.pickupLocation')),
    ];
    return Scaffold(
      appBar: AppBar(title: Text(t('profile.title'))),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 32), children: [
        Center(child: Initials(user.initials, size: 88, highlight: true)),
        const SizedBox(height: 12),
        Center(child: Text(user.fullName, style: theme.textTheme.headlineSmall, textAlign: TextAlign.center)),
        const SizedBox(height: 6),
        Center(child: StatusBadge(t(roleKeyOf(user.role)), tone: BadgeTone.primary, dot: false)),
        const SizedBox(height: 20),
        EvaCard(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
          child: Column(children: [
            for (var i = 0; i < rows.length; i++) ...[if (i > 0) const Divider(), rows[i]],
          ]),
        ),
        const SizedBox(height: 12),
        Row(children: [
          const Icon(Icons.info_outline_rounded, size: 18),
          const SizedBox(width: 8),
          Expanded(child: Text(t('profile.readOnly'), style: theme.textTheme.bodySmall)),
        ]),
        const SizedBox(height: 16),
        EvaButton(
          key: const Key('profile-change-password'),
          label: t('auth.changePassword'),
          icon: Icons.key_rounded,
          style: EvaButtonStyle.outline,
          onPressed: () => context.push('/change-password'),
        ),
      ]),
    );
  }
}
