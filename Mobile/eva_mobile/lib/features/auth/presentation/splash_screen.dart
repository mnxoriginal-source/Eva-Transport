import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/auth/session.dart';
import '../../../core/i18n/i18n.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/eva_widgets.dart';

/// Shown while the stored session is restored. If the server cannot be reached it offers Retry and Settings
/// (to fix the server address) instead of throwing the user out.
class SplashScreen extends ConsumerWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    final unreachable = ref.watch(sessionProvider) is SessionUnreachable;
    final theme = Theme.of(context);
    return Scaffold(
      // Full width: the Scaffold body is laid out with loose constraints, so a bare Column would shrink to its
      // content and sit at the start edge (left in English) instead of in the middle.
      body: SafeArea(
        child: SizedBox(
          width: double.infinity,
          child: Column(children: [
          const Spacer(),
          Container(
            decoration: BoxDecoration(boxShadow: [BoxShadow(color: context.eva.primary.withValues(alpha: 0.35), blurRadius: 80)]),
            child: const EvaLogo(size: 120),
          ),
          const SizedBox(height: 22),
          Text('EVA Transport', style: theme.textTheme.headlineMedium),
          const SizedBox(height: 6),
          Text(tr.t('fleet.system'), style: theme.textTheme.bodyMedium?.copyWith(color: context.eva.mutedForeground)),
          const Spacer(),
          if (unreachable)
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 0, 24, 32),
              child: Column(children: [
                Text(tr.t('m.state.errorNetwork'), textAlign: TextAlign.center, style: theme.textTheme.bodyMedium),
                const SizedBox(height: 16),
                EvaButton(
                  label: tr.t('common.retry'),
                  icon: Icons.refresh_rounded,
                  onPressed: () => ref.read(sessionProvider.notifier).restore(),
                ),
                const SizedBox(height: 10),
                EvaButton(
                  label: tr.t('m.settings.server'),
                  icon: Icons.settings_outlined,
                  style: EvaButtonStyle.outline,
                  onPressed: () => context.push('/settings'),
                ),
              ]),
            )
          else
            Padding(
              padding: const EdgeInsets.only(bottom: 56),
              child: Column(children: [
                const SizedBox(width: 26, height: 26, child: CircularProgressIndicator(strokeWidth: 2.5)),
                const SizedBox(height: 10),
                Text(tr.t('m.splash.connecting'), style: theme.textTheme.bodySmall),
              ]),
            ),
        ]),
        ),
      ),
    );
  }
}
