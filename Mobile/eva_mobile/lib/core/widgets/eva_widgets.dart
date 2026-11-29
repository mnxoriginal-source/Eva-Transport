import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../i18n/i18n.dart';
import '../network/api_exception.dart';
import '../theme/app_theme.dart';

/// Shortcut: `final t = ref.watch(translationsProvider).t;` is used everywhere; this helper translates an
/// [ApiException] (server text, or one of our "m." keys).
String errorText(Translations tr, Object error) {
  if (error is ApiException) return error.messageKey != null ? tr.t(error.messageKey!) : error.message;
  return tr.t('m.state.errorUnknown');
}

/// The EVA logo in its yellow rounded tile (like the web header and the design).
class EvaLogo extends StatelessWidget {
  const EvaLogo({super.key, this.size = 40});
  final double size;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(size * 0.28),
        child: Container(
          width: size,
          height: size,
          color: EvaColors.dark.primary,
          child: Image.asset('assets/images/logo.png', fit: BoxFit.cover, semanticLabel: 'EVA Transport'),
        ),
      );
}

enum EvaButtonStyle { primary, secondary, outline, ghost, warning, destructive }

/// Large touch-friendly button (52 px). Primary = yellow gradient with glow, like the web .btn-premium.
class EvaButton extends StatelessWidget {
  const EvaButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.icon,
    this.style = EvaButtonStyle.primary,
    this.loading = false,
    this.expand = true,
    this.compact = false,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final EvaButtonStyle style;
  final bool loading;
  final bool expand;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    final arabic = Directionality.of(context) == TextDirection.rtl;
    final enabled = onPressed != null && !loading;
    final (Color? bg, Color fg, Color? border) = switch (style) {
      EvaButtonStyle.primary => (null, c.onPrimary, null),
      EvaButtonStyle.secondary => (c.secondary, c.onSecondary, null),
      EvaButtonStyle.outline => (Colors.transparent, c.foreground, c.border),
      EvaButtonStyle.ghost => (Colors.transparent, c.foreground, null),
      EvaButtonStyle.warning => (c.warning.withValues(alpha: 0.15), c.warningText, null),
      EvaButtonStyle.destructive => (c.destructive.withValues(alpha: 0.12), c.destructiveText, null),
    };
    final radius = BorderRadius.circular(compact ? Radii.lg : Radii.xl);
    final text = Text(
      arabic ? label : label.toUpperCase(),
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: TextStyle(color: fg, fontSize: arabic ? 15 : 13, fontWeight: FontWeight.w600, letterSpacing: arabic ? 0 : 1.6),
    );
    final child = Row(
      mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (loading)
          SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: fg))
        else if (icon != null)
          Icon(icon, size: 18, color: fg),
        if (loading || icon != null) const SizedBox(width: 8),
        Flexible(child: text),
      ],
    );
    return Opacity(
      opacity: enabled || loading ? 1 : 0.5,
      child: Container(
        height: compact ? 42 : 52,
        decoration: BoxDecoration(
          borderRadius: radius,
          color: bg,
          border: border == null ? null : Border.all(color: border),
          gradient: style == EvaButtonStyle.primary
              ? LinearGradient(colors: [c.primary, const HSLColor.fromAHSL(1, 35, 1, 0.5).toColor()])
              : null,
          boxShadow: style == EvaButtonStyle.primary && enabled
              ? [BoxShadow(color: c.primary.withValues(alpha: 0.3), blurRadius: 20, offset: const Offset(0, 4))]
              : null,
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            borderRadius: radius,
            onTap: enabled ? onPressed : null,
            child: Padding(padding: const EdgeInsets.symmetric(horizontal: 18), child: child),
          ),
        ),
      ),
    );
  }
}

/// Small uppercase label above a field or section (web: .caps / Label/Caps style).
class CapsLabel extends StatelessWidget {
  const CapsLabel(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) {
    final arabic = Directionality.of(context) == TextDirection.rtl;
    return Text(arabic ? text : text.toUpperCase(), style: Theme.of(context).textTheme.labelSmall);
  }
}

enum BadgeTone { success, warning, destructive, primary, muted }

/// Status pill: tone at 15 % as background, readable tone text on top.
class StatusBadge extends StatelessWidget {
  const StatusBadge(this.text, {super.key, this.tone = BadgeTone.muted, this.dot = true});
  final String text;
  final BadgeTone tone;
  final bool dot;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    final (Color bg, Color fg) = switch (tone) {
      BadgeTone.success => (c.success.withValues(alpha: 0.15), c.successText),
      BadgeTone.warning => (c.warning.withValues(alpha: 0.15), c.warningText),
      BadgeTone.destructive => (c.destructive.withValues(alpha: 0.15), c.destructiveText),
      BadgeTone.primary => (c.primary.withValues(alpha: 0.15), c.primaryText),
      BadgeTone.muted => (c.muted, c.mutedForeground),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (dot) ...[Container(width: 6, height: 6, decoration: BoxDecoration(color: fg, shape: BoxShape.circle)), const SizedBox(width: 6)],
        Text(text, style: TextStyle(color: fg, fontSize: 12, fontWeight: FontWeight.w500)),
      ]),
    );
  }
}

/// Rounded icon tile (primary 12 % by default).
class IconBox extends StatelessWidget {
  const IconBox(this.icon, {super.key, this.tone = BadgeTone.primary, this.size = 40});
  final IconData icon;
  final BadgeTone tone;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    final (Color bg, Color fg) = switch (tone) {
      BadgeTone.success => (c.success.withValues(alpha: 0.15), c.successText),
      BadgeTone.warning => (c.warning.withValues(alpha: 0.15), c.warningText),
      BadgeTone.destructive => (c.destructive.withValues(alpha: 0.15), c.destructiveText),
      BadgeTone.primary => (c.primary.withValues(alpha: 0.12), c.primaryText),
      BadgeTone.muted => (c.muted, c.mutedForeground),
    };
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(Radii.md)),
      child: Icon(icon, size: size / 2, color: fg),
    );
  }
}

/// Centered loading / empty / error states (with Retry), used by every list and screen.
class StateView extends StatelessWidget {
  const StateView._({required this.icon, required this.title, this.message, this.tone = BadgeTone.primary, this.action, this.loading = false});

  factory StateView.loading() => const StateView._(icon: Icons.hourglass_empty_rounded, title: '', loading: true);

  factory StateView.empty({required String title, String? message, IconData icon = Icons.inbox_outlined}) =>
      StateView._(icon: icon, title: title, message: message);

  factory StateView.error({required String title, String? message, VoidCallback? onRetry, String? retryLabel}) => StateView._(
        icon: Icons.error_outline_rounded,
        title: title,
        message: message,
        tone: BadgeTone.destructive,
        action: onRetry == null
            ? null
            : EvaButton(label: retryLabel ?? 'Retry', icon: Icons.refresh_rounded, onPressed: onRetry, expand: false),
      );

  final IconData icon;
  final String title;
  final String? message;
  final BadgeTone tone;
  final Widget? action;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    if (loading) return const Center(child: CircularProgressIndicator());
    final theme = Theme.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 36, vertical: 24),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          IconBox(icon, tone: tone, size: 88),
          const SizedBox(height: 16),
          Text(title, textAlign: TextAlign.center, style: theme.textTheme.titleLarge),
          if (message != null) ...[
            const SizedBox(height: 8),
            Text(message!, textAlign: TextAlign.center, style: theme.textTheme.bodyMedium?.copyWith(color: context.eva.mutedForeground)),
          ],
          if (action != null) ...[const SizedBox(height: 20), action!],
        ]),
      ),
    );
  }
}

/// Error view wired to translations and an [ApiException].
class ErrorRetryView extends ConsumerWidget {
  const ErrorRetryView({super.key, required this.error, required this.onRetry});
  final Object error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tr = ref.watch(translationsProvider);
    return StateView.error(
      title: tr.t('m.state.errorTitle'),
      message: errorText(tr, error),
      onRetry: onRetry,
      retryLabel: tr.t('common.retry'),
    );
  }
}

/// A card with the design's padding and border.
class EvaCard extends StatelessWidget {
  const EvaCard({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.highlight = false, this.onTap});
  final Widget child;
  final EdgeInsetsGeometry padding;
  final bool highlight;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    return Material(
      color: c.card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(Radii.card),
        side: BorderSide(color: highlight ? c.primary.withValues(alpha: 0.4) : c.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
    );
  }
}

/// Circle with initials.
class Initials extends StatelessWidget {
  const Initials(this.text, {super.key, this.size = 40, this.highlight = false});
  final String text;
  final double size;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: highlight ? c.primary.withValues(alpha: 0.15) : c.secondary, shape: BoxShape.circle),
      child: Text(text, style: TextStyle(fontWeight: FontWeight.w600, fontSize: size * 0.34, color: highlight ? c.primaryText : c.foreground)),
    );
  }
}
