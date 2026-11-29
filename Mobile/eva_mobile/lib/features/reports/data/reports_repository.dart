import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/models/models.dart';
import '../../../core/network/api_client.dart';
import '../../../core/realtime/realtime.dart';

/// Reports the user created (or that are assigned to them). Refreshed when a notification arrives (status changes, replies).
final myReportsProvider = FutureProvider.autoDispose<List<Report>>((ref) async {
  final sub = ref.watch(realtimeProvider).on('notification').listen((_) => ref.invalidateSelf());
  ref.onDispose(sub.cancel);
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/reports', queryParameters: {'pageSize': 50}));
  return PagedResult.fromJson(res.data!, Report.fromJson).items;
});

final reportDetailProvider = FutureProvider.autoDispose.family<ReportDetail, int>((ref, id) async {
  final dio = ref.watch(apiClientProvider);
  final res = await apiCall(() => dio.get<Map<String, dynamic>>('/api/reports/$id'));
  return ReportDetail.fromJson(res.data!);
});

/// A picked file for a report (photo or PDF).
class PickedAttachment {
  const PickedAttachment(this.path, this.name);
  final String path, name;
}

class ReportsRepository {
  ReportsRepository(this.ref);
  final Ref ref;

  /// POST /api/reports, then uploads the attachments one by one (server checks type and size: jpg/png/webp/pdf ≤ 10 MB).
  Future<Report> create({
    required String type,
    required String title,
    required String description,
    String priority = 'Medium',
    int? busId,
    int? truckId,
    int? busTripId,
    int? truckTripId,
    double? latitude,
    double? longitude,
    List<PickedAttachment> attachments = const [],
  }) async {
    final dio = ref.read(apiClientProvider);
    final res = await apiCall(() => dio.post<Map<String, dynamic>>('/api/reports', data: {
          'type': type,
          'title': title.trim(),
          'description': description.trim(),
          'priority': priority,
          'busId': ?busId,
          'truckId': ?truckId,
          'busTripId': ?busTripId,
          'truckTripId': ?truckTripId,
          'latitude': ?latitude,
          'longitude': ?longitude,
        }));
    final detail = ReportDetail.fromJson(res.data!);
    for (final a in attachments) {
      final form = FormData.fromMap({'file': await MultipartFile.fromFile(a.path, filename: a.name)});
      await apiCall(() => dio.post<void>('/api/reports/${detail.report.id}/attachments', data: form));
    }
    return detail.report;
  }
}

final reportsRepositoryProvider = Provider<ReportsRepository>(ReportsRepository.new);
