import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_config.dart';

/// Colour tokens, copied from the web app (Frontend/eva-fleet-navigator-main/src/index.css) and the
/// Figma variables "Color – Dark" / "Color – Light". Values are HSL like in the CSS.
@immutable
class EvaColors extends ThemeExtension<EvaColors> {
  const EvaColors({
    required this.background, required this.foreground, required this.card, required this.popover,
    required this.primary, required this.onPrimary, required this.primaryText,
    required this.secondary, required this.onSecondary, required this.muted, required this.mutedForeground,
    required this.destructive, required this.destructiveText, required this.success, required this.successText,
    required this.warning, required this.warningText, required this.border, required this.nav,
  });

  final Color background, foreground, card, popover, primary, onPrimary, primaryText, secondary, onSecondary,
      muted, mutedForeground, destructive, destructiveText, success, successText, warning, warningText, border, nav;

  static Color _h(double h, double s, double l) => HSLColor.fromAHSL(1, h, s / 100, l / 100).toColor();

  static final dark = EvaColors(
    background: _h(210, 11, 4), foreground: _h(45, 100, 95), card: _h(210, 11, 7), popover: _h(210, 11, 7),
    primary: _h(43, 100, 58), onPrimary: _h(210, 30, 4), primaryText: _h(43, 100, 58),
    secondary: _h(210, 11, 12), onSecondary: _h(45, 100, 90), muted: _h(210, 11, 14), mutedForeground: _h(210, 10, 55),
    destructive: _h(0, 72, 51), destructiveText: _h(0, 72, 51), success: _h(142, 71, 45), successText: _h(142, 71, 45),
    warning: _h(38, 92, 50), warningText: _h(38, 92, 50), border: _h(210, 11, 16), nav: _h(210, 11, 6),
  );

  static final light = EvaColors(
    background: _h(40, 30, 96), foreground: _h(210, 20, 12), card: _h(40, 25, 93), popover: _h(40, 25, 93),
    primary: _h(43, 100, 45), onPrimary: _h(210, 30, 4), primaryText: _h(32, 100, 28),
    secondary: _h(40, 20, 88), onSecondary: _h(210, 20, 20), muted: _h(40, 15, 85), mutedForeground: _h(210, 10, 40),
    destructive: _h(0, 72, 51), destructiveText: _h(0, 72, 42), success: _h(142, 71, 35), successText: _h(142, 72, 27),
    warning: _h(38, 92, 45), warningText: _h(28, 95, 32), border: _h(40, 15, 82), nav: _h(40, 25, 94),
  );

  @override
  EvaColors copyWith() => this;

  @override
  EvaColors lerp(ThemeExtension<EvaColors>? other, double t) => t < 0.5 || other is! EvaColors ? this : other;
}

extension EvaThemeX on BuildContext {
  EvaColors get eva => Theme.of(this).extension<EvaColors>()!;
}

/// Spacing and radius (Figma variables "Spacing" / "Radius", Tailwind scale).
abstract final class Space {
  static const s1 = 4.0, s2 = 8.0, s3 = 12.0, s4 = 16.0, s5 = 20.0, s6 = 24.0, s8 = 32.0, s12 = 48.0;
}

abstract final class Radii {
  static const sm = 8.0, md = 10.0, lg = 12.0, xl = 14.0, card = 16.0, sheet = 24.0;
}

const kHeadingFont = 'SpaceGrotesk';
const kBodyFont = 'Inter';
const kArabicFont = 'NotoSansArabic';

ThemeData buildTheme(Brightness brightness, {required bool arabic}) {
  final c = brightness == Brightness.dark ? EvaColors.dark : EvaColors.light;
  final body = arabic ? kArabicFont : kBodyFont;
  final heading = arabic ? kArabicFont : kHeadingFont;
  final fallback = [arabic ? kBodyFont : kArabicFont];

  final scheme = ColorScheme(
    brightness: brightness,
    primary: c.primary, onPrimary: c.onPrimary,
    secondary: c.secondary, onSecondary: c.onSecondary,
    error: c.destructive, onError: Colors.white,
    surface: c.background, onSurface: c.foreground,
    surfaceContainerLowest: c.background, surfaceContainerLow: c.card, surfaceContainer: c.card,
    surfaceContainerHigh: c.popover, surfaceContainerHighest: c.secondary,
    onSurfaceVariant: c.mutedForeground, outline: c.border, outlineVariant: c.border,
  );

  TextStyle s(String family, double size, FontWeight w, double height, [double spacing = 0]) => TextStyle(
      fontFamily: family, fontFamilyFallback: fallback, fontSize: size, fontWeight: w, height: height / size,
      letterSpacing: spacing, color: c.foreground);

  final text = TextTheme(
    displaySmall: s(heading, 34, FontWeight.w700, 40),
    headlineMedium: s(heading, 28, FontWeight.w700, 34),
    headlineSmall: s(heading, 22, FontWeight.w700, 28),
    titleLarge: s(heading, 20, FontWeight.w700, 28),
    titleMedium: s(body, 16, FontWeight.w600, 22),
    titleSmall: s(body, 14, FontWeight.w600, 20),
    bodyLarge: s(body, 16, FontWeight.w400, 24),
    bodyMedium: s(body, 14, FontWeight.w400, 20),
    bodySmall: s(body, 12, FontWeight.w400, 16).copyWith(color: c.mutedForeground),
    labelLarge: s(body, 14, FontWeight.w600, 20),
    labelMedium: s(body, 12, FontWeight.w500, 16),
    labelSmall: s(body, 11, FontWeight.w600, 16, arabic ? 0 : 1.3).copyWith(color: c.mutedForeground),
  );

  OutlineInputBorder field(Color color, [double width = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(Radii.xl), borderSide: BorderSide(color: color, width: width));

  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: c.background,
    fontFamily: body,
    fontFamilyFallback: fallback,
    textTheme: text,
    extensions: [c],
    dividerTheme: DividerThemeData(color: c.border, thickness: 1, space: 1),
    appBarTheme: AppBarTheme(
      backgroundColor: c.background, foregroundColor: c.foreground, elevation: 0, scrolledUnderElevation: 0,
      centerTitle: false, titleTextStyle: text.headlineSmall,
    ),
    cardTheme: CardThemeData(
      color: c.card, elevation: 0, margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.card), side: BorderSide(color: c.border)),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: c.secondary.withValues(alpha: 0.5),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
      hintStyle: TextStyle(color: c.mutedForeground),
      prefixIconColor: c.mutedForeground,
      suffixIconColor: c.mutedForeground,
      border: field(c.border),
      enabledBorder: field(c.border),
      focusedBorder: field(c.primary, 1.4),
      errorBorder: field(c.destructive),
      focusedErrorBorder: field(c.destructive, 1.4),
      errorStyle: TextStyle(color: c.destructiveText, fontSize: 12),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: c.nav,
      indicatorColor: c.primary.withValues(alpha: 0.15),
      surfaceTintColor: Colors.transparent,
      height: 72,
      iconTheme: WidgetStateProperty.resolveWith((st) => IconThemeData(color: st.contains(WidgetState.selected) ? c.primaryText : c.mutedForeground)),
      labelTextStyle: WidgetStateProperty.resolveWith((st) => TextStyle(
          fontFamily: body, fontSize: 11, fontWeight: FontWeight.w500,
          color: st.contains(WidgetState.selected) ? c.primaryText : c.mutedForeground)),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: c.popover, surfaceTintColor: Colors.transparent, showDragHandle: true, dragHandleColor: c.mutedForeground,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(Radii.sheet))),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: c.popover, surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.card), side: BorderSide(color: c.border)),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating, backgroundColor: c.popover,
      contentTextStyle: TextStyle(color: c.foreground, fontFamily: body),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Radii.lg), side: BorderSide(color: c.border)),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: c.primary, linearTrackColor: c.muted),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((st) => st.contains(WidgetState.selected) ? Colors.white : c.mutedForeground),
      trackColor: WidgetStateProperty.resolveWith((st) => st.contains(WidgetState.selected) ? c.success : c.muted),
      trackOutlineColor: WidgetStateProperty.all(Colors.transparent),
    ),
  );
}

const _themeKey = 'eva-theme';

/// Dark by default, like the web app. Stored with the same key as the web.
class ThemeModeController extends Notifier<ThemeMode> {
  @override
  ThemeMode build() => ref.watch(sharedPreferencesProvider).getString(_themeKey) == 'light' ? ThemeMode.light : ThemeMode.dark;

  Future<void> set(ThemeMode mode) async {
    await ref.read(sharedPreferencesProvider).setString(_themeKey, mode == ThemeMode.light ? 'light' : 'dark');
    state = mode;
  }
}

final themeModeProvider = NotifierProvider<ThemeModeController, ThemeMode>(ThemeModeController.new);
