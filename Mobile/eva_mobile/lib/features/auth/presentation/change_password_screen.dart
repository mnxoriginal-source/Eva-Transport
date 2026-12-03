import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/auth/auth_models.dart';
import '../../../core/auth/session.dart';
import '../../../core/i18n/i18n.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../shell/role_shell.dart';

/// First sign-in (and after an administrator reset): the user must choose their own password.
/// Same rules as the web and the server: 8+ characters, upper- and lower-case letters, a digit, different from the given one.
class ChangePasswordScreen extends ConsumerStatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  ConsumerState<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends ConsumerState<ChangePasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  bool _obscure = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _next.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final voluntary = Navigator.of(context).canPop();
    final messenger = ScaffoldMessenger.of(context);
    final done = ref.read(translationsProvider).t('auth.passwordChanged');
    try {
      await ref.read(sessionProvider.notifier).changePassword(_current.text, _next.text);
      if (!mounted) return;
      if (voluntary) {
        // Opened from "My profile": go back there.
        Navigator.of(context).pop();
        messenger.showSnackBar(SnackBar(content: Text(done)));
      } else {
        // First sign-in: open the role's home. The router does not move us on by itself, because
        // /change-password is a page every signed-in user may open (from "My profile"), so it lets us stay.
        final user = ref.read(sessionProvider.notifier).user;
        if (user != null) context.go(homeOf(user.role));
      }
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
    final c = context.eva;
    final theme = Theme.of(context);
    final user = ref.watch(sessionProvider.notifier).user;
    final pw = _next.text;

    Widget rule(bool ok, String text) => Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Row(children: [
            Icon(ok ? Icons.check_circle_outline_rounded : Icons.radio_button_unchecked_rounded, size: 16, color: ok ? c.successText : c.mutedForeground),
            const SizedBox(width: 8),
            Expanded(child: Text(text, style: TextStyle(fontSize: 13, color: ok ? c.successText : c.mutedForeground))),
          ]),
        );

    return Scaffold(
      appBar: AppBar(title: Text(t(user?.mustChangePassword == false ? 'auth.changePassword' : 'auth.firstLogin.title'), style: theme.textTheme.titleLarge)),
      body: SafeArea(
        child: Form(
          key: _form,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              EvaCard(
                highlight: true,
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const IconBox(Icons.key_rounded),
                  const SizedBox(width: 12),
                  Expanded(child: Text(t('auth.firstLogin.desc'), style: theme.textTheme.bodySmall?.copyWith(color: c.foreground))),
                ]),
              ),
              if (user != null) ...[
                const SizedBox(height: 12),
                Text('${t('auth.signedInAs')} ${user.fullName} · ${user.email}', style: theme.textTheme.bodySmall),
              ],
              const SizedBox(height: 20),
              CapsLabel(t('auth.firstLogin.current')),
              const SizedBox(height: 8),
              TextFormField(
                key: const Key('pw-current'),
                controller: _current,
                obscureText: true,
                textDirection: TextDirection.ltr,
                decoration: const InputDecoration(prefixIcon: Icon(Icons.lock_outline_rounded)),
                validator: (v) => (v ?? '').isEmpty ? t('m.auth.required') : null,
              ),
              const SizedBox(height: 18),
              CapsLabel(t('auth.newPassword')),
              const SizedBox(height: 8),
              TextFormField(
                key: const Key('pw-new'),
                controller: _next,
                obscureText: _obscure,
                textDirection: TextDirection.ltr,
                decoration: InputDecoration(
                  prefixIcon: const Icon(Icons.lock_outline_rounded),
                  suffixIcon: IconButton(
                    icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                    onPressed: () => setState(() => _obscure = !_obscure),
                  ),
                ),
                validator: (v) {
                  final value = v ?? '';
                  if (!PasswordRules.valid(value)) return t('auth.passwordRules');
                  if (value == _current.text) return t('auth.firstLogin.same');
                  return null;
                },
              ),
              rule(PasswordRules.length(pw), t('m.auth.ruleLength')),
              rule(PasswordRules.cases(pw), t('m.auth.ruleCase')),
              rule(PasswordRules.digit(pw), t('m.auth.ruleDigit')),
              const SizedBox(height: 18),
              CapsLabel(t('m.auth.confirm')),
              const SizedBox(height: 8),
              TextFormField(
                key: const Key('pw-confirm'),
                controller: _confirm,
                obscureText: true,
                textDirection: TextDirection.ltr,
                decoration: const InputDecoration(prefixIcon: Icon(Icons.lock_outline_rounded)),
                validator: (v) => v != _next.text ? t('auth.passwordMismatch') : null,
              ),
              if (_error != null) ...[
                const SizedBox(height: 16),
                Text(_error!, key: const Key('pw-error'), style: TextStyle(color: c.destructiveText)),
              ],
              const SizedBox(height: 28),
              EvaButton(label: t('auth.firstLogin.submit'), loading: _busy, onPressed: _submit),
              const SizedBox(height: 8),
              TextButton.icon(
                onPressed: () => ref.read(sessionProvider.notifier).logout(),
                icon: Icon(Icons.logout_rounded, size: 16, color: c.mutedForeground),
                label: Text(t('m.auth.signOut'), style: TextStyle(color: c.mutedForeground)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
