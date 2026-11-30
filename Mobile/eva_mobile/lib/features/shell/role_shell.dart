import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/auth/auth_models.dart';
import '../../core/auth/session.dart';
import '../../core/i18n/i18n.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/eva_widgets.dart';
import '../messages/data/messages_repository.dart';
import '../notifications/data/notifications_repository.dart';

/// One bottom-navigation tab.
class TabSpec {
  const TabSpec(this.path, this.labelKey, this.icon, this.selectedIcon);
  final String path;
  final String labelKey;
  final IconData icon;
  final IconData selectedIcon;
}

/// Tabs per role (design: docs/design/mobile, MOBILE_PLAN.md §1).
const roleTabs = <AppRole, List<TabSpec>>{
  AppRole.employee: [
    TabSpec('/employee/home', 'm.nav.home', Icons.home_outlined, Icons.home_rounded),
    TabSpec('/employee/map', 'm.nav.map', Icons.place_outlined, Icons.place_rounded),
    TabSpec('/employee/messages', 'm.nav.messages', Icons.chat_bubble_outline_rounded, Icons.chat_bubble_rounded),
    TabSpec('/employee/alerts', 'm.nav.alerts', Icons.notifications_none_rounded, Icons.notifications_rounded),
    TabSpec('/employee/report', 'm.nav.report', Icons.report_gmailerrorred_rounded, Icons.report_rounded),
  ],
  AppRole.busDriver: [
    TabSpec('/bus/home', 'm.nav.home', Icons.home_outlined, Icons.home_rounded),
    TabSpec('/bus/route', 'm.nav.route', Icons.navigation_outlined, Icons.navigation_rounded),
    TabSpec('/bus/workers', 'm.nav.workers', Icons.groups_outlined, Icons.groups_rounded),
    TabSpec('/bus/reports', 'm.nav.reports', Icons.description_outlined, Icons.description_rounded),
    TabSpec('/bus/messages', 'm.nav.messages', Icons.chat_bubble_outline_rounded, Icons.chat_bubble_rounded),
  ],
  AppRole.truckDriver: [
    TabSpec('/truck/home', 'm.nav.home', Icons.home_outlined, Icons.home_rounded),
    TabSpec('/truck/deliveries', 'm.nav.deliveries', Icons.inventory_2_outlined, Icons.inventory_2_rounded),
    TabSpec('/truck/route', 'm.nav.route', Icons.navigation_outlined, Icons.navigation_rounded),
    TabSpec('/truck/reports', 'm.nav.reports', Icons.description_outlined, Icons.description_rounded),
    TabSpec('/truck/messages', 'm.nav.messages', Icons.chat_bubble_outline_rounded, Icons.chat_bubble_rounded),
  ],
  AppRole.admin: [
    TabSpec('/admin/dashboard', 'm.nav.dashboard', Icons.grid_view_outlined, Icons.grid_view_rounded),
    TabSpec('/admin/map', 'm.nav.map', Icons.place_outlined, Icons.place_rounded),
    TabSpec('/admin/manage', 'm.nav.manage', Icons.groups_outlined, Icons.groups_rounded),
    TabSpec('/admin/reports', 'm.nav.reports', Icons.description_outlined, Icons.description_rounded),
    TabSpec('/admin/more', 'm.nav.more', Icons.more_horiz_rounded, Icons.more_horiz_rounded),
  ],
};

String homeOf(AppRole role) => roleTabs[role]!.first.path;

/// Scaffold with the role's bottom navigation around the current tab.
class RoleShell extends ConsumerWidget {
  const RoleShell({super.key, required this.role, required this.shell});
  final AppRole role;
  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final tabs = roleTabs[role]!;
    // Unread counts on the Messages and Alerts tabs (live: refreshed by SignalR events).
    final unreadMessages = ref.watch(unreadMessagesProvider).value ?? 0;
    final unreadAlerts = role == AppRole.employee ? ref.watch(unreadNotificationsProvider).value ?? 0 : 0;
    int countFor(TabSpec tab) => tab.path.endsWith('/messages') ? unreadMessages : (tab.path.endsWith('/alerts') ? unreadAlerts : 0);
    Widget icon(TabSpec tab, IconData data) {
      final n = countFor(tab);
      return Badge(key: Key('badge-${tab.path}'), isLabelVisible: n > 0, label: Text(n > 99 ? '99+' : '$n'), child: Icon(data));
    }

    return Scaffold(
      body: shell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: shell.currentIndex,
        onDestinationSelected: (i) => shell.goBranch(i, initialLocation: i == shell.currentIndex),
        destinations: [
          for (final tab in tabs) NavigationDestination(icon: icon(tab, tab.icon), selectedIcon: icon(tab, tab.selectedIcon), label: t(tab.labelKey)),
        ],
      ),
    );
  }
}

/// Main app bar of a role's home tab: logo, greeting + subtitle, notifications and settings.
class HomeAppBar extends ConsumerWidget implements PreferredSizeWidget {
  const HomeAppBar({super.key, required this.subtitle, this.showAlerts = false});
  final String subtitle;

  /// Roles without an Alerts tab get a bell with the unread count.
  final bool showAlerts;

  @override
  Size get preferredSize => const Size.fromHeight(72);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final user = ref.watch(sessionProvider.notifier).user;
    final hour = DateTime.now().hour;
    final greetKey = hour < 12 ? 'm.greet.morning' : (hour < 18 ? 'm.greet.afternoon' : 'm.greet.evening');
    final theme = Theme.of(context);
    return AppBar(
      toolbarHeight: 72,
      titleSpacing: 16,
      title: Row(children: [
        const EvaLogo(),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(t(greetKey, {'name': user?.firstName ?? ''}), maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.titleLarge),
            Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
          ]),
        ),
      ]),
      actions: [
        if (showAlerts)
          IconButton(
            key: const Key('alerts-bell'),
            tooltip: t('notif.title'),
            onPressed: () => context.push('/notifications'),
            icon: Badge(
              isLabelVisible: (ref.watch(unreadNotificationsProvider).value ?? 0) > 0,
              label: Text('${ref.watch(unreadNotificationsProvider).value ?? 0}'),
              child: const Icon(Icons.notifications_none_rounded),
            ),
          ),
        IconButton(tooltip: t('m.settings.title'), icon: const Icon(Icons.settings_outlined), onPressed: () => context.push('/settings')),
        const SizedBox(width: 8),
      ],
    );
  }
}

/// Placeholder for tabs that are built in later steps.
class ComingSoonTab extends ConsumerWidget {
  const ComingSoonTab({super.key, required this.titleKey, required this.icon});
  final String titleKey;
  final IconData icon;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    return Scaffold(
      appBar: AppBar(title: Text(t(titleKey))),
      body: StateView.empty(title: t(titleKey), message: t('m.state.comingSoon'), icon: icon),
    );
  }
}

/// Step-1 home: greeting, role and company (the real home screens come in steps 2–5).
class RoleHomePlaceholder extends ConsumerWidget {
  const RoleHomePlaceholder({super.key, required this.roleKey});
  final String roleKey;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final user = ref.watch(sessionProvider.notifier).user;
    final company = user?.companyName;
    return Scaffold(
      appBar: HomeAppBar(subtitle: [t(roleKey), ?company].join(' · ')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        EvaCard(
          highlight: true,
          child: Row(children: [
            const IconBox(Icons.verified_user_outlined, tone: BadgeTone.success),
            const SizedBox(width: 12),
            Expanded(child: Text(user?.email ?? '', textDirection: TextDirection.ltr, style: Theme.of(context).textTheme.titleSmall)),
            StatusBadge(t(roleKey), tone: BadgeTone.primary, dot: false),
          ]),
        ),
        const SizedBox(height: 12),
        Text(t('m.state.comingSoon'), style: Theme.of(context).textTheme.bodySmall?.copyWith(color: context.eva.mutedForeground)),
      ]),
    );
  }
}
