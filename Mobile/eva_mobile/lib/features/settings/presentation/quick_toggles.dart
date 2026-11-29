import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/i18n.dart';
import '../../../core/theme/app_theme.dart';

/// Language (EN ↔ عربي) and theme (dark ↔ light) buttons, like the web header.
class QuickToggles extends ConsumerWidget {
  const QuickToggles({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final arabic = ref.watch(translationsProvider).isArabic;
    final dark = ref.watch(themeModeProvider) == ThemeMode.dark;
    final c = context.eva;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      OutlinedButton.icon(
        key: const Key('toggle-language'),
        style: OutlinedButton.styleFrom(
          side: BorderSide(color: c.border),
          foregroundColor: c.foreground,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg)),
          minimumSize: const Size(0, 44),
        ),
        onPressed: () => ref.read(localeProvider.notifier).set(arabic ? 'en' : 'ar'),
        icon: const Icon(Icons.language_rounded, size: 18),
        label: Text(arabic ? 'EN' : 'عربي'),
      ),
      const SizedBox(width: 4),
      IconButton(
        key: const Key('toggle-theme'),
        onPressed: () => ref.read(themeModeProvider.notifier).set(dark ? ThemeMode.light : ThemeMode.dark),
        icon: Icon(dark ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
      ),
    ]);
  }
}
