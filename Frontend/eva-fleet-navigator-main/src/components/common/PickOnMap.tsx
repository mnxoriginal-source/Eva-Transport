import { MapContainer, Marker, TileLayer, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import SafeMapUnmount from "@/components/map/SafeMapUnmount";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x, iconUrl: markerIcon, shadowUrl: markerShadow });

const TILE_URL = import.meta.env.VITE_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = import.meta.env.VITE_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const DEFAULT_CENTER: [number, number] = [Number(import.meta.env.VITE_MAP_DEFAULT_LAT ?? 30.0444), Number(import.meta.env.VITE_MAP_DEFAULT_LNG ?? 31.2357)];

const ClickToPick = ({ onPick }: { onPick: (lat: number, lng: number) => void }) => {
  useMapEvents({ click: (e) => onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))) });
  return null;
};

/** Click the map to drop / move the pin; returns the coordinates. */
const PickOnMap = ({ lat, lng, onPick }: { lat: number | null; lng: number | null; onPick: (lat: number, lng: number) => void }) => {
  const has = lat !== null && lng !== null;
  return (
    <div className="h-56 rounded-xl overflow-hidden border border-border">
      <MapContainer center={has ? [lat, lng] : DEFAULT_CENTER} zoom={has ? 15 : 11} className="h-full w-full" scrollWheelZoom>
        <SafeMapUnmount />
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <ClickToPick onPick={onPick} />
        {has && <Marker position={[lat, lng]} draggable eventHandlers={{ dragend: (e) => { const p = (e.target as L.Marker).getLatLng(); onPick(Number(p.lat.toFixed(6)), Number(p.lng.toFixed(6))); } }} />}
      </MapContainer>
    </div>
  );
};

export default PickOnMap;
