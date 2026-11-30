import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/auth/auth_models.dart';
import '../../../core/i18n/i18n.dart';
import '../../../core/models/models.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/format.dart';
import '../../../core/widgets/eva_widgets.dart';
import '../../driver/driver_widgets.dart';
import '../../reports/presentation/report_labels.dart';
import '../data/admin_repository.dart';

/// Search box that reports the text 350 ms after the user stops typing.
class SearchField extends StatefulWidget {
  const SearchField({super.key, required this.hint, required this.onChanged});
  final String hint;
  final ValueChanged<String> onChanged;

  @override
  State<SearchField> createState() => _SearchFieldState();
}

class _SearchFieldState extends State<SearchField> {
  Timer? _debounce;

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => TextField(
        key: const Key('search'),
        decoration: InputDecoration(hintText: widget.hint, prefixIcon: const Icon(Icons.search_rounded)),
        onChanged: (v) {
          _debounce?.cancel();
          _debounce = Timer(const Duration(milliseconds: 350), () => widget.onChanged(v));
        },
      );
}

/// Scaffold of a searchable admin list: title + count, search, optional chips, the rows, optional FAB.
class AdminListScaffold<T> extends ConsumerWidget {
  const AdminListScaffold({
    super.key,
    required this.title,
    required this.list,
    required this.row,
    required this.onSearch,
    required this.onRefresh,
    this.chips,
    this.fab,
    this.searchHint,
    this.countLabel,
  });
  final String title;
  final AsyncValue<PagedResult<T>> list;
  final Widget Function(BuildContext, T) row;
  final ValueChanged<String> onSearch;
  final VoidCallback onRefresh;
  final Widget? chips, fab;
  final String? searchHint;
  final String Function(int)? countLabel;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final total = list.value?.totalCount;
    return Scaffold(
      appBar: AppBar(title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title),
        if (total != null) Text(countLabel?.call(total) ?? '${t('common.total')}: $total', style: Theme.of(context).textTheme.bodySmall),
      ])),
      floatingActionButton: fab,
      body: RefreshIndicator(
        onRefresh: () async => onRefresh(),
        child: ListView(physics: const AlwaysScrollableScrollPhysics(), padding: const EdgeInsets.fromLTRB(16, 4, 16, 96), children: [
          SearchField(hint: searchHint ?? t('m.admin.search'), onChanged: onSearch),
          if (chips != null) ...[const SizedBox(height: 10), chips!],
          const SizedBox(height: 12),
          switch (list) {
            AsyncData(:final value) when value.items.isEmpty => SizedBox(height: 280, child: StateView.empty(title: t('m.admin.noResults'), icon: Icons.search_off_rounded)),
            AsyncValue(:final value?) => EvaCard(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
                child: Column(children: [
                  for (var i = 0; i < value.items.length; i++) ...[if (i > 0) const Divider(), row(context, value.items[i])],
                ]),
              ),
            AsyncError(:final error) => SizedBox(height: 320, child: ErrorRetryView(error: error, onRetry: onRefresh)),
            _ => const SizedBox(height: 200, child: Center(child: CircularProgressIndicator())),
          },
        ]),
      ),
    );
  }
}

/// A list row: leading widget, title, subtitle, trailing.
class AdminRow extends StatelessWidget {
  const AdminRow({super.key, required this.leading, required this.title, this.subtitle, this.trailing, this.onTap});
  final Widget leading;
  final String title;
  final String? subtitle;
  final Widget? trailing;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 10),
          child: Row(children: [
            leading,
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(title, style: Theme.of(context).textTheme.titleSmall, maxLines: 2, overflow: TextOverflow.ellipsis),
                if (subtitle?.isNotEmpty ?? false) Text(subtitle!, style: Theme.of(context).textTheme.bodySmall, maxLines: 2, overflow: TextOverflow.ellipsis),
              ]),
            ),
            if (trailing != null) ...[const SizedBox(width: 8), trailing!],
          ]),
        ),
      );
}

String initialsOf(String name) {
  final s = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).take(2).map((p) => p[0].toUpperCase()).join();
  return s.isEmpty ? '?' : s;
}

String roleLabel(Translations tr, String role) => switch (role) {
      'Admin' || 'Supervisor' => tr.t('role.admin'),
      'BusDriver' => tr.t('role.bus'),
      'TruckDriver' => tr.t('role.truck'),
      'Employee' => tr.t('role.employee'),
      _ => role,
    };

Widget activeBadge(Translations tr, bool active) =>
    StatusBadge(active ? tr.t('common.active') : tr.t('common.inactive'), tone: active ? BadgeTone.success : BadgeTone.muted);

/// Manage hub (design: admin-manage).
class AdminManageScreen extends ConsumerWidget {
  const AdminManageScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = ref.watch(translationsProvider).t;
    final d = ref.watch(managerDashboardProvider).value;
    Widget tile(String key, IconData icon, String title, String? sub, String path) => EvaCard(
          key: Key('manage-$key'),
          onTap: () => context.push(path),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            IconBox(icon),
            const Spacer(),
            Text(title, style: Theme.of(context).textTheme.titleMedium),
            Text(sub ?? '', style: Theme.of(context).textTheme.bodySmall, maxLines: 1, overflow: TextOverflow.ellipsis),
          ]),
        );
    return Scaffold(
      appBar: AppBar(title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(t('m.nav.manage')),
        Text(t('m.admin.manageSub'), style: Theme.of(context).textTheme.bodySmall),
      ])),
      body: RefreshIndicator(
        onRefresh: () async => ref.invalidate(managerDashboardProvider),
        child: GridView.count(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          crossAxisCount: 2,
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: 1.3,
          children: [
            tile('users', Icons.manage_accounts_outlined, t('nav.users'), d == null ? null : t('m.admin.accounts', {'n': d.totalUsers}), '/admin/users'),
            tile('companies', Icons.apartment_outlined, t('nav.companies'), d == null ? null : t('m.admin.companiesN', {'n': d.companies}), '/admin/companies'),
            tile('employees', Icons.badge_outlined, t('nav.employees'), d == null ? null : t('m.admin.employeesN', {'n': d.totalEmployees}), '/admin/employees'),
            tile('fleet', Icons.directions_bus_outlined, t('nav.fleet'), d == null ? null : t('m.admin.fleetN', {'b': d.totalBuses, 't': d.totalTrucks}), '/admin/fleet'),
            tile('drivers', Icons.person_pin_outlined, t('nav.drivers'), d == null ? null : t('m.admin.driversN', {'n': d.busDrivers + d.truckDrivers}), '/admin/drivers'),
            tile('trips', Icons.alt_route_rounded, t('nav.trips'), d == null ? null : t('m.admin.todayN', {'n': d.tripsToday}), '/admin/trips'),
            tile('maintenance', Icons.build_outlined, t('nav.maintenance'), d == null ? null : t('m.admin.openN', {'n': d.openMaintenance}), '/admin/maintenance'),
            tile('system', Icons.dns_outlined, t('m.admin.system'), t('m.admin.healthy'), '/admin/system'),
          ],
        ),
      ),
    );
  }
}

/// Users (design: admin-users): search, role filter, create account, activate / deactivate, reset password.
class AdminUsersScreen extends ConsumerStatefulWidget {
  const AdminUsersScreen({super.key});

  @override
  ConsumerState<AdminUsersScreen> createState() => _AdminUsersScreenState();
}

class _AdminUsersScreenState extends ConsumerState<AdminUsersScreen> {
  String _search = '';
  String? _role;

  ListQuery get _q => (path: '/api/users', search: _search, filters: filtersOf({'role': _role}));

  Future<void> _action(UserRow u, String action) async {
    final tr = ref.read(translationsProvider);
    final messenger = ScaffoldMessenger.of(context);
    final repo = ref.read(adminRepositoryProvider);
    try {
      if (action == 'reset') {
        final pw = generatePassword();
        final ok = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: Text('${tr.t('m.admin.resetPassword')} · ${u.fullName}'),
            content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(tr.t('m.admin.newPassword')),
              const SizedBox(height: 6),
              SelectableText(pw, key: const Key('reset-password-value'), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 18)),
            ]),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(tr.t('common.cancel'))),
              TextButton(key: const Key('reset-confirm'), onPressed: () => Navigator.pop(ctx, true), child: Text(tr.t('m.admin.resetPassword'))),
            ],
          ),
        );
        if (ok != true) return;
        await repo.resetPassword(u.id, pw);
        await Clipboard.setData(ClipboardData(text: pw));
        messenger.showSnackBar(SnackBar(content: Text('${tr.t('m.admin.resetDone')} (${tr.t('m.admin.copied')})')));
      } else {
        await repo.setUserActive(u.id, action == 'activate');
        messenger.showSnackBar(SnackBar(content: Text(tr.t('common.saved'))));
      }
      ref.invalidate(usersProvider);
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(errorText(tr, e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    return AdminListScaffold<UserRow>(
      title: t('nav.users'),
      list: ref.watch(usersProvider(_q)),
      searchHint: t('m.admin.searchNameEmail'),
      countLabel: (n) => t('m.admin.accounts', {'n': n}),
      onSearch: (v) => setState(() => _search = v),
      onRefresh: () => ref.invalidate(usersProvider),
      chips: Wrap(spacing: 8, runSpacing: 8, children: [
        for (final (role, key) in const [(null, 'common.all'), ('Admin', 'm.admin.admins'), ('BusDriver', 'role.bus'), ('TruckDriver', 'role.truck'), ('Employee', 'm.admin.employees')])
          ChoiceChip(label: Text(t(key)), selected: _role == role, onSelected: (_) => setState(() => _role = role)),
      ]),
      fab: FloatingActionButton.extended(
        key: const Key('create-account'),
        onPressed: () async {
          final created = await CreateAccountSheet.show(context);
          if (created) ref.invalidate(usersProvider);
        },
        icon: const Icon(Icons.person_add_alt_1_rounded),
        label: Text(t('m.admin.createAccount')),
      ),
      row: (context, u) => AdminRow(
        key: Key('user-${u.email}'),
        leading: Initials(initialsOf(u.fullName)),
        title: u.fullName,
        subtitle: [u.email, roleLabel(tr, u.role), ?u.companyName].join(' · '),
        trailing: Row(mainAxisSize: MainAxisSize.min, children: [
          if (!u.isActive)
            StatusBadge(t('common.inactive'), tone: BadgeTone.muted)
          else if (u.mustChangePassword)
            StatusBadge(t('m.admin.firstSignIn'), tone: BadgeTone.warning)
          else if (u.role == 'Admin')
            StatusBadge(t('role.admin'), tone: BadgeTone.primary, dot: false)
          else
            StatusBadge(t('common.active'), tone: BadgeTone.success),
          PopupMenuButton<String>(
            key: Key('user-menu-${u.email}'),
            onSelected: (a) => _action(u, a),
            itemBuilder: (_) => [
              PopupMenuItem(value: u.isActive ? 'deactivate' : 'activate', child: Text(t(u.isActive ? 'users.deactivate' : 'users.activate'))),
              PopupMenuItem(value: 'reset', child: Text(t('m.admin.resetPassword'))),
            ],
          ),
        ]),
      ),
    );
  }
}

/// A password that passes the API rules (8+ characters, upper + lower case, a digit).
String generatePassword() {
  const lower = 'abcdefghjkmnpqrstuvwxyz', upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ', digits = '23456789', symbols = '#!@\$%';
  final r = Random.secure();
  String pick(String s) => s[r.nextInt(s.length)];
  final chars = [pick(upper), pick(lower), pick(digits), pick(symbols), for (var i = 0; i < 6; i++) pick(lower + upper + digits)]..shuffle(r);
  return chars.join();
}

/// "Create account" sheet (design: admin-user-sheet): role, name, email, phone, company, role fields, first password.
class CreateAccountSheet extends ConsumerStatefulWidget {
  const CreateAccountSheet({super.key});

  static Future<bool> show(BuildContext context) async =>
      await showModalBottomSheet<bool>(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => const CreateAccountSheet()) ?? false;

  @override
  ConsumerState<CreateAccountSheet> createState() => _CreateAccountSheetState();
}

class _CreateAccountSheetState extends ConsumerState<CreateAccountSheet> {
  final _form = GlobalKey<FormState>();
  String _role = 'Employee';
  final _name = TextEditingController(), _email = TextEditingController(), _phone = TextEditingController();
  final _department = TextEditingController(), _pickup = TextEditingController();
  final _licenseType = TextEditingController(text: 'C'), _license = TextEditingController();
  late final _password = TextEditingController(text: generatePassword());
  int? _companyId, _vehicleId;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_name, _email, _phone, _department, _pickup, _licenseType, _license, _password]) {
      c.dispose();
    }
    super.dispose();
  }

  bool get _admin => _role == 'Admin';
  bool get _driver => _role == 'BusDriver' || _role == 'TruckDriver';

  Future<void> _create() async {
    if (!_form.currentState!.validate()) return;
    final tr = ref.read(translationsProvider);
    final messenger = ScaffoldMessenger.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    String? clean(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();
    try {
      await ref.read(adminRepositoryProvider).createAccount({
        'role': _role,
        'fullName': _name.text.trim(),
        'email': _email.text.trim(),
        'password': _password.text,
        'phoneNumber': clean(_phone),
        'companyId': _admin ? null : _companyId,
        'isActive': true,
        if (_role == 'Employee') ...{'department': clean(_department), 'pickupLocation': clean(_pickup)},
        if (_driver) ...{'licenseType': clean(_licenseType), 'licenseNumber': clean(_license), 'vehicleId': _vehicleId},
      });
      await Clipboard.setData(ClipboardData(text: _password.text));
      if (mounted) Navigator.pop(context, true);
      messenger.showSnackBar(SnackBar(content: Text('${tr.t('m.admin.accountCreated')} (${tr.t('m.admin.copied')})')));
    } catch (e) {
      setState(() => _error = errorText(tr, e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    final companies = ref.watch(companiesProvider((path: '/api/companies', search: '', filters: 'isActive=true'))).value?.items ?? const <CompanyRow>[];
    _companyId ??= companies.length == 1 ? companies.first.id : null;
    final vehicles = !_driver
        ? const <FleetVehicle>[]
        : ref.watch(fleetProvider((path: _role == 'BusDriver' ? '/api/buses' : '/api/trucks', search: '', filters: ''))).value?.items ?? const <FleetVehicle>[];
    String? required(String? v) => (v?.trim().isEmpty ?? true) ? t('m.auth.required') : null;
    Widget label(String key) => Padding(padding: const EdgeInsets.only(top: 14, bottom: 8), child: CapsLabel(t(key)));
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: Form(
        key: _form,
        child: ListView(shrinkWrap: true, padding: const EdgeInsets.fromLTRB(20, 0, 20, 24), children: [
          Text(t('m.admin.createAccount'), style: Theme.of(context).textTheme.titleLarge),
          label('field.role'),
          SegmentedButton<String>(
            showSelectedIcon: false,
            segments: [
              ButtonSegment(value: 'Employee', label: Text(t('role.employee'), maxLines: 1)),
              ButtonSegment(value: 'BusDriver', label: Text(t('field.bus'), maxLines: 1)),
              ButtonSegment(value: 'TruckDriver', label: Text(t('field.truck'), maxLines: 1)),
              ButtonSegment(value: 'Admin', label: Text(t('m.admin.admins'), maxLines: 1)),
            ],
            selected: {_role},
            onSelectionChanged: (s) => setState(() {
              _role = s.first;
              _vehicleId = null;
            }),
          ),
          label('field.fullName'),
          TextFormField(key: const Key('acc-name'), controller: _name, validator: (v) => (v?.trim().length ?? 0) < 2 ? t('m.report.titleShort') : null),
          label('field.emailLogin'),
          TextFormField(
            key: const Key('acc-email'),
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            textDirection: TextDirection.ltr,
            validator: (v) => RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(v?.trim() ?? '') ? null : t('m.auth.emailInvalid'),
          ),
          label('field.phone'),
          TextFormField(key: const Key('acc-phone'), controller: _phone, keyboardType: TextInputType.phone, textDirection: TextDirection.ltr, validator: _admin ? null : required),
          if (!_admin) ...[
            label('field.company'),
            DropdownButtonFormField<int>(
              key: const Key('acc-company'),
              initialValue: _companyId,
              items: [for (final c in companies) DropdownMenuItem(value: c.id, child: Text(c.name))],
              onChanged: (v) => setState(() => _companyId = v),
              validator: (v) => v == null ? t('m.auth.required') : null,
            ),
          ],
          if (_role == 'Employee') ...[
            label('field.pickupLocation'),
            TextFormField(key: const Key('acc-pickup'), controller: _pickup, validator: required),
            label('field.department'),
            TextFormField(controller: _department),
          ],
          if (_driver) ...[
            Row(children: [
              SizedBox(width: 110, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [label('field.licenseType'), TextFormField(controller: _licenseType, validator: required)])),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [label('field.license'), TextFormField(key: const Key('acc-license'), controller: _license, validator: (v) => (v?.trim().length ?? 0) < 3 ? t('m.report.titleShort') : null)])),
            ]),
            label(_role == 'BusDriver' ? 'field.assignedBus' : 'field.assignedTruck'),
            DropdownButtonFormField<int?>(
              initialValue: _vehicleId,
              items: [
                DropdownMenuItem<int?>(value: null, child: Text(t('common.none'))),
                for (final v in vehicles) DropdownMenuItem<int?>(value: v.id, child: Text([v.plateNumber, ...v.driverNames].join(' · '), overflow: TextOverflow.ellipsis)),
              ],
              onChanged: (v) => setState(() => _vehicleId = v),
            ),
          ],
          label('m.admin.firstPassword'),
          Row(children: [
            Expanded(
              child: TextFormField(
                key: const Key('acc-password'),
                controller: _password,
                textDirection: TextDirection.ltr,
                validator: (v) => PasswordRules.valid(v ?? '') ? null : '${t('m.auth.ruleLength')} · ${t('m.auth.ruleCase')} · ${t('m.auth.ruleDigit')}',
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton.icon(onPressed: () => setState(() => _password.text = generatePassword()), icon: const Icon(Icons.auto_awesome_rounded, size: 18), label: Text(t('m.admin.generate'))),
          ]),
          if (_error != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(_error!, style: TextStyle(color: context.eva.destructiveText))),
          const SizedBox(height: 18),
          EvaButton(key: const Key('acc-create'), label: t('m.admin.createAccount'), icon: Icons.person_add_alt_1_rounded, loading: _busy, onPressed: _create),
        ]),
      ),
    );
  }
}

/// Companies (read-only list with counts).
class AdminCompaniesScreen extends ConsumerStatefulWidget {
  const AdminCompaniesScreen({super.key});
  @override
  ConsumerState<AdminCompaniesScreen> createState() => _AdminCompaniesScreenState();
}

class _AdminCompaniesScreenState extends ConsumerState<AdminCompaniesScreen> {
  String _search = '';
  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    return AdminListScaffold<CompanyRow>(
      title: tr.t('nav.companies'),
      list: ref.watch(companiesProvider((path: '/api/companies', search: _search, filters: ''))),
      onSearch: (v) => setState(() => _search = v),
      onRefresh: () => ref.invalidate(companiesProvider),
      row: (context, c) => AdminRow(
        leading: const IconBox(Icons.apartment_outlined),
        title: c.name,
        subtitle: '${c.address} · ${c.phone}\n${tr.t('field.counts')}: ${c.employeeCount} / ${c.busCount} / ${c.truckCount}',
        trailing: activeBadge(tr, c.isActive),
      ),
    );
  }
}

/// Employees (search, active badge, account).
class AdminEmployeesScreen extends ConsumerStatefulWidget {
  const AdminEmployeesScreen({super.key});
  @override
  ConsumerState<AdminEmployeesScreen> createState() => _AdminEmployeesScreenState();
}

class _AdminEmployeesScreenState extends ConsumerState<AdminEmployeesScreen> {
  String _search = '';
  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    return AdminListScaffold<EmployeeRow>(
      title: tr.t('nav.employees'),
      list: ref.watch(employeesProvider((path: '/api/employees', search: _search, filters: ''))),
      countLabel: (n) => tr.t('m.admin.employeesN', {'n': n}),
      onSearch: (v) => setState(() => _search = v),
      onRefresh: () => ref.invalidate(employeesProvider),
      row: (context, e) => AdminRow(
        leading: Initials(initialsOf(e.name)),
        title: e.name,
        subtitle: [e.pickupLocation, ?e.department, e.phone, ?e.companyName].join(' · '),
        trailing: activeBadge(tr, e.isActive),
      ),
    );
  }
}

/// Fleet: buses / trucks with drivers, current trip and last GPS.
class AdminFleetScreen extends ConsumerStatefulWidget {
  const AdminFleetScreen({super.key});
  @override
  ConsumerState<AdminFleetScreen> createState() => _AdminFleetScreenState();
}

class _AdminFleetScreenState extends ConsumerState<AdminFleetScreen> {
  String _search = '';
  bool _trucks = false;
  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    return AdminListScaffold<FleetVehicle>(
      title: t('nav.fleet'),
      list: ref.watch(fleetProvider((path: _trucks ? '/api/trucks' : '/api/buses', search: _search, filters: ''))),
      onSearch: (v) => setState(() => _search = v),
      onRefresh: () => ref.invalidate(fleetProvider),
      chips: Wrap(spacing: 8, children: [
        ChoiceChip(label: Text(t('fleet.buses')), selected: !_trucks, onSelected: (_) => setState(() => _trucks = false)),
        ChoiceChip(label: Text(t('fleet.trucks')), selected: _trucks, onSelected: (_) => setState(() => _trucks = true)),
      ]),
      row: (context, v) => AdminRow(
        leading: IconBox(v.vehicleType == 'Truck' ? Icons.local_shipping_outlined : Icons.directions_bus_outlined),
        title: [v.plateNumber, ?v.model].join(' · '),
        subtitle: [
          '${t(v.vehicleType == 'Truck' ? 'field.capacityKg' : 'field.capacitySeats')}: ${v.capacity}',
          v.driverNames.isEmpty ? '${t('field.drivers')}: ${t('common.none')}' : v.driverNames.join(', '),
          v.lastLocationAt == null ? t('m.admin.noGps') : '${t('field.lastGps')}: ${timeAgo(v.lastLocationAt, tr)}',
        ].join(' · '),
        trailing: v.currentTripStatus != null ? StatusBadge(tripStatusLabel(tr, v.currentTripStatus!), tone: tripTone(v.currentTripStatus!)) : activeBadge(tr, v.isActive),
      ),
    );
  }
}

/// Drivers: bus / truck drivers with licence, vehicle and account.
class AdminDriversScreen extends ConsumerStatefulWidget {
  const AdminDriversScreen({super.key});
  @override
  ConsumerState<AdminDriversScreen> createState() => _AdminDriversScreenState();
}

class _AdminDriversScreenState extends ConsumerState<AdminDriversScreen> {
  String _search = '';
  bool _trucks = false;
  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    return AdminListScaffold<DriverRow>(
      title: t('nav.drivers'),
      list: ref.watch(driversProvider((path: _trucks ? '/api/truck-drivers' : '/api/bus-drivers', search: _search, filters: ''))),
      onSearch: (v) => setState(() => _search = v),
      onRefresh: () => ref.invalidate(driversProvider),
      chips: Wrap(spacing: 8, children: [
        ChoiceChip(label: Text(t('fleet.busDrivers')), selected: !_trucks, onSelected: (_) => setState(() => _trucks = false)),
        ChoiceChip(label: Text(t('fleet.truckDrivers')), selected: _trucks, onSelected: (_) => setState(() => _trucks = true)),
      ]),
      row: (context, d) => AdminRow(
        leading: Initials(initialsOf(d.name)),
        title: d.name,
        subtitle: ['${t('field.license')}: ${d.licenseNumber}', d.phone, if (d.vehicles.isNotEmpty) d.vehicles.join(', ')].join(' · '),
        trailing: activeBadge(tr, d.isActive),
      ),
    );
  }
}

/// Maintenance requests (bus / truck) with status and priority.
class AdminMaintenanceScreen extends ConsumerStatefulWidget {
  const AdminMaintenanceScreen({super.key});
  @override
  ConsumerState<AdminMaintenanceScreen> createState() => _AdminMaintenanceScreenState();
}

class _AdminMaintenanceScreenState extends ConsumerState<AdminMaintenanceScreen> {
  String _search = '';
  bool _trucks = false;
  @override
  Widget build(BuildContext context) {
    final tr = ref.watch(translationsProvider);
    final t = tr.t;
    String statusText(String s) => tr.has('maintStatus.$s') ? t('maintStatus.$s') : (tr.has('tripStatus.$s') ? t('tripStatus.$s') : s);
    return AdminListScaffold<MaintenanceRow>(
      title: t('nav.maintenance'),
      list: ref.watch(maintenanceProvider((path: _trucks ? '/api/maintenance/truck' : '/api/maintenance/bus', search: _search, filters: ''))),
      onSearch: (v) => setState(() => _search = v),
      onRefresh: () => ref.invalidate(maintenanceProvider),
      chips: Wrap(spacing: 8, children: [
        ChoiceChip(label: Text(t('fleet.buses')), selected: !_trucks, onSelected: (_) => setState(() => _trucks = false)),
        ChoiceChip(label: Text(t('fleet.trucks')), selected: _trucks, onSelected: (_) => setState(() => _trucks = true)),
      ]),
      row: (context, m) => AdminRow(
        leading: IconBox(Icons.build_outlined, tone: priorityTone(m.priority)),
        title: '${m.plateNumber} · ${m.issue ?? '—'}',
        subtitle: [formatDateTime(m.requestDate, tr), priorityText(tr, m.priority), ?m.createdByName].join(' · '),
        trailing: StatusBadge(statusText(m.status), tone: switch (m.status) { 'Completed' => BadgeTone.success, 'Rejected' => BadgeTone.destructive, 'InProgress' => BadgeTone.primary, _ => BadgeTone.warning }),
      ),
    );
  }
}
