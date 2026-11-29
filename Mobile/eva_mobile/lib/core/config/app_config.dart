import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Default API address. The Android emulator reaches the PC's localhost as 10.0.2.2.
/// Change it at build time:  flutter run --dart-define=EVA_API=http://192.168.1.20:5017
/// or at run time in Settings → Server address (stored on the phone).
const String kDefaultApiUrl = String.fromEnvironment('EVA_API', defaultValue: 'http://10.0.2.2:5017');

const _apiUrlKey = 'eva-api-url';

/// SharedPreferences, loaded once in main() and injected with an override.
final sharedPreferencesProvider = Provider<SharedPreferences>((ref) => throw UnimplementedError('override in main()'));

/// The API base URL currently in use (settings override or the default), without a trailing slash.
class ApiUrlController extends Notifier<String> {
  @override
  String build() => normalize(ref.watch(sharedPreferencesProvider).getString(_apiUrlKey)) ?? kDefaultApiUrl;

  /// Saves a custom address; an empty value goes back to the default.
  Future<void> set(String? value) async {
    final prefs = ref.read(sharedPreferencesProvider);
    final url = normalize(value);
    if (url == null) {
      await prefs.remove(_apiUrlKey);
      state = kDefaultApiUrl;
    } else {
      await prefs.setString(_apiUrlKey, url);
      state = url;
    }
  }

  static String? normalize(String? value) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return null;
    final withScheme = v.startsWith('http://') || v.startsWith('https://') ? v : 'http://$v';
    return withScheme.replaceAll(RegExp(r'/+$'), '');
  }
}

final apiUrlProvider = NotifierProvider<ApiUrlController, String>(ApiUrlController.new);
