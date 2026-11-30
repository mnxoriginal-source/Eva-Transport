import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../theme/app_theme.dart';

enum MarkerKind { bus, truck, me, stop, worker, pickedUp }

class EvaMarker {
  const EvaMarker(this.point, this.kind, {this.label, this.onTap});
  final LatLng point;
  final MarkerKind kind;
  final String? label;
  final VoidCallback? onTap;
}

/// OpenStreetMap map like the web's LiveMap: same tiles, dark filter in dark mode, planned route dashed in yellow,
/// GPS trail solid. Fits all [markers] and [planned] points when [fitAll] is true.
class EvaMap extends StatelessWidget {
  const EvaMap({
    super.key,
    this.markers = const [],
    this.planned = const [],
    this.actual = const [],
    this.center,
    this.zoom = 12,
    this.fitAll = true,
    this.padding = const EdgeInsets.all(40),
    this.controller,
    this.interactive = true,
    this.fitTo,
  });

  /// Points the camera fits at start (default: every marker and the planned route).
  final List<LatLng>? fitTo;

  final List<EvaMarker> markers;
  final List<LatLng> planned;
  final List<LatLng> actual;
  final LatLng? center;
  final double zoom;
  final bool fitAll;
  final EdgeInsets padding;
  final MapController? controller;
  final bool interactive;

  static const cairo = LatLng(30.0444, 31.2357);

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final points = fitTo ?? [...markers.map((m) => m.point), ...planned];
    final CameraFit? fit = fitAll && points.length >= 2
        // Whole zoom levels: at some fitted fractional zooms (seen ~11.x on the truck route) no tiles were drawn until the user zoomed.
        ? CameraFit.bounds(bounds: LatLngBounds.fromPoints(points), padding: padding, maxZoom: 16, forceIntegerZoomLevel: true)
        : null;
    return FlutterMap(
      mapController: controller,
      options: MapOptions(
        initialCenter: center ?? (points.isNotEmpty ? points.first : cairo),
        initialZoom: points.length == 1 ? 15 : zoom,
        initialCameraFit: fit,
        interactionOptions: InteractionOptions(flags: interactive ? InteractiveFlag.all & ~InteractiveFlag.rotate : InteractiveFlag.none),
      ),
      children: [
        TileLayer(
          urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          userAgentPackageName: 'com.evatransport.eva_mobile',
          tileBuilder: dark ? darkModeTileBuilder : null,        ),
        if (actual.length >= 2)
          PolylineLayer(polylines: [Polyline(points: actual, strokeWidth: 4, color: const Color(0xFFFFC528))]),
        if (planned.length >= 2)
          PolylineLayer(polylines: [
            Polyline(points: planned, strokeWidth: 4, color: const Color(0xFFFFC528).withValues(alpha: 0.9), pattern: StrokePattern.dashed(segments: const [10, 8])),
          ]),
        MarkerLayer(markers: [for (final m in markers) _marker(context, m)]),
        const RichAttributionWidget(attributions: [TextSourceAttribution('OpenStreetMap contributors')], alignment: AttributionAlignment.bottomRight),
      ],
    );
  }

  Marker _marker(BuildContext context, EvaMarker m) {
    final bg = Theme.of(context).scaffoldBackgroundColor;
    Widget dot(Color color, double size, {Color? border}) => Container(
          width: size,
          height: size,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle, border: Border.all(color: border ?? const Color(0xFF0A0D10), width: 3)),
        );
    final marker = switch (m.kind) {
      MarkerKind.bus || MarkerKind.truck => Marker(
          point: m.point,
          width: 40,
          height: 40,
          child: Container(
            decoration: BoxDecoration(
              color: m.kind == MarkerKind.bus ? EvaColors.dark.primary : const Color(0xFF38BDF8),
              borderRadius: BorderRadius.circular(11),
              border: Border.all(color: bg, width: 3),
              boxShadow: const [BoxShadow(color: Colors.black45, blurRadius: 10, offset: Offset(0, 3))],
            ),
            child: Icon(m.kind == MarkerKind.bus ? Icons.directions_bus_rounded : Icons.local_shipping_rounded, size: 20, color: const Color(0xFF0A0D10)),
          ),
        ),
      MarkerKind.me => Marker(point: m.point, width: 26, height: 26, child: dot(const Color(0xFF22C55E), 26, border: bg)),
      MarkerKind.worker => Marker(point: m.point, width: 20, height: 20, child: dot(const Color(0xFF22C55E), 20)),
      MarkerKind.pickedUp => Marker(point: m.point, width: 18, height: 18, child: dot(const Color(0xFF8A8F98), 18)),
      MarkerKind.stop => Marker(point: m.point, width: 18, height: 18, child: dot(Colors.white, 18)),
    };
    if (m.onTap == null) return marker;
    return Marker(point: marker.point, width: marker.width, height: marker.height, child: GestureDetector(onTap: m.onTap, child: marker.child));
  }
}
