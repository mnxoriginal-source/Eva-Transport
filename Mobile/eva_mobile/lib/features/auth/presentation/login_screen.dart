import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/auth/session.dart';
import '../../../core/i18n/i18n.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../settings/presentation/quick_toggles.dart';

/// Sign in (design: shared-signin). There is no sign-up: the administrator creates accounts.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _obscure = true;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(sessionProvider.notifier).login(_email.text, _password.text);
      // The router redirects to the role home (or to Change password) when the session changes.
    } catch (e) {
      if (mounted) setState(() => _error = errorText(ref.read(translationsProvider), e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final theme = Theme.of(context);
    final c = context.eva;
    final expired = switch (ref.watch(sessionProvider)) { SignedOut(:final expired) => expired, _ => false };

    return Scaffold(
      body: SafeArea(
        child: Form(
          key: _form,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
            children: [
              Row(mainAxisAlignment: MainAxisAlignment.end, children: [
                const QuickToggles(),
                IconButton(
                  tooltip: t('m.settings.title'),
                  icon: const Icon(Icons.settings_outlined),
                  onPressed: () => context.push('/settings'),
                ),
              ]),
              const SizedBox(height: 16),
              const Align(alignment: AlignmentDirectional.centerStart, child: EvaLogo(size: 72)),
              const SizedBox(height: 16),
              Text(t('m.auth.welcome'), style: theme.textTheme.bodyMedium?.copyWith(color: c.mutedForeground)),
              const SizedBox(height: 6),
              Text(t('m.auth.signin'), style: theme.textTheme.displaySmall),
              const SizedBox(height: 8),
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: Container(width: 40, height: 3, decoration: BoxDecoration(color: c.primary, borderRadius: BorderRadius.circular(9))),
              ),
              const SizedBox(height: 28),
              if (expired) ...[
                _Banner(text: t('m.auth.sessionExpired'), tone: BadgeTone.warning),
                const SizedBox(height: 16),
              ],
              CapsLabel(t('m.auth.email')),
              const SizedBox(height: 8),
              TextFormField(
                key: const Key('login-email'),
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.username, AutofillHints.email],
                textInputAction: TextInputAction.next,
                textDirection: TextDirection.ltr,
                decoration: const InputDecoration(hintText: 'name@company.com', prefixIcon: Icon(Icons.mail_outline_rounded)),
                validator: (v) {
                  final value = v?.trim() ?? '';
                  if (value.isEmpty) return t('m.auth.required');
                  if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(value)) return t('m.auth.emailInvalid');
                  return null;
                },
              ),
              const SizedBox(height: 18),
              CapsLabel(t('m.auth.password')),
              const SizedBox(height: 8),
              TextFormField(
                key: const Key('login-password'),
                controller: _password,
                obscureText: _obscure,
                autofillHints: const [AutofillHints.password],
                textInputAction: TextInputAction.done,
                textDirection: TextDirection.ltr,
                onFieldSubmitted: (_) => _submit(),
                decoration: InputDecoration(
                  hintText: '••••••••',
                  prefixIcon: const Icon(Icons.lock_outline_rounded),
                  suffixIcon: IconButton(
                    icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                    onPressed: () => setState(() => _obscure = !_obscure),
                  ),
                ),
                validator: (v) => (v ?? '').isEmpty ? t('m.auth.required') : null,
              ),
              const SizedBox(height: 12),
              Text(t('auth.askAdmin'), style: theme.textTheme.bodySmall),
              if (_error != null) ...[
                const SizedBox(height: 16),
                _Banner(key: const Key('login-error'), text: _error!, tone: BadgeTone.destructive),
              ],
              const SizedBox(height: 24),
              EvaButton(
                key: const Key('login-submit'),
                label: t('m.auth.signin'),
                icon: tr.isArabic ? Icons.chevron_left_rounded : Icons.chevron_right_rounded,
                loading: _busy,
                onPressed: _submit,
              ),
              const SizedBox(height: 20),
              Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Icon(Icons.person_outline_rounded, size: 16, color: c.mutedForeground),
                const SizedBox(width: 8),
                Expanded(child: Text(t('auth.noSignup'), style: theme.textTheme.bodySmall)),
              ]),
            ],
          ),
        ),
      ),
    );
  }
}

class _Banner extends StatelessWidget {
  const _Banner({super.key, required this.text, required this.tone});
  final String text;
  final BadgeTone tone;

  @override
  Widget build(BuildContext context) {
    final c = context.eva;
    final color = tone == BadgeTone.destructive ? c.destructive : c.warning;
    final textColor = tone == BadgeTone.destructive ? c.destructiveText : c.warningText;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(Radii.lg),
        border: Border.all(color: color.withValues(alpha: 0.4)),
      ),
      child: Row(children: [
        Icon(tone == BadgeTone.destructive ? Icons.error_outline_rounded : Icons.info_outline_rounded, size: 18, color: textColor),
        const SizedBox(width: 10),
        Expanded(child: Text(text, style: TextStyle(color: textColor, fontSize: 13))),
      ]),
    );
  }
}
