import { useEffect } from "react";
import { useMap } from "react-leaflet";

type LeafletInternals = { _animatingZoom?: boolean; _stop?: () => void };

/**
 * Leaflet ends a zoom animation with a 250 ms timer that it does not cancel when the map is removed; if the page
 * changes mid-zoom the timer then throws "Cannot read properties of undefined (reading '_leaflet_pos')".
 * Put this inside a MapContainer: just before the map is removed it cancels running pan / fly animations and marks
 * the zoom as finished, so the pending timer does nothing. (Child effects are cleaned up before the MapContainer
 * removes the map.) It only touches flags – no zoom or position change, which would itself need the map panes.
 */
const SafeMapUnmount = () => {
  const map = useMap();
  useEffect(() => () => {
    const m = map as unknown as LeafletInternals;
    try { m._stop?.(); } catch { /* the map is being removed anyway */ }
    m._animatingZoom = false;
  }, [map]);
  return null;
};

export default SafeMapUnmount;
