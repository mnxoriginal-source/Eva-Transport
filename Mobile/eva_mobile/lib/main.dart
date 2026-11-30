import 'package:flutter/material.dart';
import 'package:flutter_foreground_task/flutter_foreground_task.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app/app.dart';
import 'core/config/app_config.dart';
import 'core/i18n/i18n.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Lets the location-sharing service's "Stop sharing" notification button talk to the app.
  FlutterForegroundTask.initCommunicationPort();
  await Future.wait([initializeDateFormatting('en_GB'), initializeDateFormatting('ar')]);
  final prefs = await SharedPreferences.getInstance();
  final texts = await TextBundles.load();
  runApp(ProviderScope(
    // Screens show errors with a Retry button; no silent automatic retries.
    retry: (_, _) => null,
    overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      textBundlesProvider.overrideWithValue(texts),
    ],
    child: const EvaApp(),
  ));
}
