import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/auth/session.dart';
import '../../../core/config/app_config.dart';
import '../../../core/i18n/i18n.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/eva_widgets.dart';

/// Language, theme, server address (for testing on a phone) and sign out.
class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  late final TextEditingController _url;

  @override
  void initState() {
    super.initState();
    final current = ref.read(apiUrlProvider);
    _url = TextEditingController(text: current == kDefaultApiUrl ? '' : current);
  }

  @override
  void dispose() {
    _url.dispose();
    super.dispose();
  }

  Future<void> _confirmSignOut() async {
    final t = ref.read(translationsProvider).t;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t('m.auth.signOut')),
        content: Text(t('m.auth.signOutConfirm')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(t('common.cancel'))),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(t('m.auth.signOut'))),
        ],
      ),
    );
    if (ok == true) await ref.read(sessionProvider.notifier).logout();
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final c = context.eva;
    final theme = Theme.of(context);
    final user = ref.watch(sessionProvider.notifier).user;
    final dark = ref.watch(themeModeProvider) == ThemeMode.dark;

    return Scaffold(
      appBar: AppBar(title: Text(t('m.settings.title'), style: theme.textTheme.titleLarge)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          if (user != null) ...[
            EvaCard(
              key: const Key('settings-profile'),
              onTap: user.mustChangePassword ? null : () => context.push('/profile'),
              child: Row(children: [
                Initials(user.initials, size: 48, highlight: true),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(user.fullName, style: theme.textTheme.titleMedium),
                    Text(user.email, style: theme.textTheme.bodySmall, textDirection: TextDirection.ltr),
                    if (user.companyName != null) Text(user.companyName!, style: theme.textTheme.bodySmall),
                  ]),
                ),
                if (!user.mustChangePassword) const Icon(Icons.chevron_right_rounded),
              ]),
            ),
            const SizedBox(height: 16),
          ],
          CapsLabel(t('m.settings.language')),
          const SizedBox(height: 8),
          SegmentedButton<String>(
            segments: const [ButtonSegment(value: 'en', label: Text('English')), ButtonSegment(value: 'ar', label: Text('العربية'))],
            selected: {tr.locale.languageCode},
            onSelectionChanged: (s) => ref.read(localeProvider.notifier).set(s.first),
          ),
          const SizedBox(height: 18),
          CapsLabel(t('m.settings.theme')),
          const SizedBox(height: 8),
          SegmentedButton<ThemeMode>(
            segments: const [
              ButtonSegment(value: ThemeMode.dark, icon: Icon(Icons.dark_mode_outlined)),
              ButtonSegment(value: ThemeMode.light, icon: Icon(Icons.light_mode_outlined)),
            ],
            selected: {dark ? ThemeMode.dark : ThemeMode.light},
            onSelectionChanged: (s) => ref.read(themeModeProvider.notifier).set(s.first),
          ),
          const SizedBox(height: 18),
          CapsLabel(t('m.settings.server')),
          const SizedBox(height: 8),
          TextField(
            key: const Key('server-url'),
            controller: _url,
            keyboardType: TextInputType.url,
            textDirection: TextDirection.ltr,
            decoration: InputDecoration(hintText: kDefaultApiUrl, prefixIcon: const Icon(Icons.dns_outlined)),
            onSubmitted: (v) => ref.read(apiUrlProvider.notifier).set(v),
          ),
          const SizedBox(height: 6),
          Text(t('m.settings.serverHelp'), style: theme.textTheme.bodySmall),
          const SizedBox(height: 8),
          Align(
            alignment: AlignmentDirectional.centerEnd,
            child: EvaButton(
              label: t('common.save'),
              compact: true,
              expand: false,
              style: EvaButtonStyle.secondary,
              onPressed: () async {
                await ref.read(apiUrlProvider.notifier).set(_url.text);
                if (!context.mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ref.read(apiUrlProvider))));
                if (ref.read(sessionProvider) is SessionUnreachable) ref.read(sessionProvider.notifier).restore();
              },
            ),
          ),
          if (user != null) ...[
            const SizedBox(height: 28),
            EvaButton(
              key: const Key('sign-out'),
              label: t('m.auth.signOut'),
              icon: Icons.logout_rounded,
              style: EvaButtonStyle.destructive,
              onPressed: _confirmSignOut,
            ),
          ],
          const SizedBox(height: 16),
          Center(child: Text('EVA Transport 1.0.0', style: theme.textTheme.bodySmall?.copyWith(color: c.mutedForeground))),
        ],
      ),
    );
  }
}
