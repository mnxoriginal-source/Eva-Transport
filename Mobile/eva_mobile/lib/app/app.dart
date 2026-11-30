import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/i18n/i18n.dart';
import '../core/realtime/realtime.dart';
import '../core/theme/app_theme.dart';
import 'connection.dart';
import 'router.dart';

class EvaApp extends ConsumerWidget {
  const EvaApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    ref.watch(realtimeConnectorProvider); // SignalR while signed in
    return MaterialApp.router(
      title: 'EVA Transport',
      debugShowCheckedModeBanner: false,
      routerConfig: ref.watch(routerProvider),
      locale: tr.locale,
      supportedLocales: const [Locale('en'), Locale('ar')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      themeMode: ref.watch(themeModeProvider),
      theme: buildTheme(Brightness.light, arabic: tr.isArabic),
      darkTheme: buildTheme(Brightness.dark, arabic: tr.isArabic),
      builder: (context, child) => ConnectionBanner(child: child ?? const SizedBox.shrink()),
    );
  }
}
