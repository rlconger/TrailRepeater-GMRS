import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Crosshair,
  Layers,
  Loader2,
  MapPin,
  Mountain,
  Search,
  X,
} from 'lucide-react';
import type { UserCoordinates } from '../types/repeater';
import { fetchElevationFt } from '../utils/elevation';
import {
  calculateBearingDegrees,
  calculateDistanceMiles,
  degreesToCardinal,
  formatCoordinates,
  formatDistance,
  normalizeLongitude,
} from '../utils/geo';

const TILE_CACHE_NAME = 'map-tiles';
const METERS_PER_MILE = 1609.344;

type TileStyleId = 'topo' | 'osm';

const TILE_STYLES: Record<
  TileStyleId,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  topo: {
    label: 'Topo',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap · © OpenTopoMap',
    maxZoom: 15,
  },
  osm: {
    label: 'Street',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors',
    maxZoom: 18,
  },
};

class PickerOfflineTileLayer extends L.TileLayer {
  createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const img = document.createElement('img');
    img.alt = '';
    img.setAttribute('role', 'presentation');
    img.crossOrigin = 'anonymous';
    const tileUrl = this.getTileUrl(coords);

    const loadFallbackDirect = () => {
      img.onload = () => done(undefined, img);
      img.onerror = (err) => done(err as unknown as Error, img);
      img.src = tileUrl;
    };

    if (typeof caches === 'undefined') {
      loadFallbackDirect();
      return img;
    }

    caches
      .open(TILE_CACHE_NAME)
      .then(async (cache) => {
        const cached = await cache.match(tileUrl);
        if (cached) {
          const blob = await cached.blob();
          const objUrl = URL.createObjectURL(blob);
          img.onload = () => {
            URL.revokeObjectURL(objUrl);
            done(undefined, img);
          };
          img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            done(undefined, img);
          };
          img.src = objUrl;
          return;
        }

        try {
          const response = await fetch(tileUrl, { mode: 'cors' });
          if (response.ok) {
            cache.put(tileUrl, response.clone()).catch(() => {});
            const blob = await response.blob();
            const objUrl = URL.createObjectURL(blob);
            img.onload = () => {
              URL.revokeObjectURL(objUrl);
              done(undefined, img);
            };
            img.onerror = () => {
              URL.revokeObjectURL(objUrl);
              done(undefined, img);
            };
            img.src = objUrl;
            return;
          }
        } catch {
          // Offline or CORS blocked — fall back to direct img src
        }
        loadFallbackDirect();
      })
      .catch(() => loadFallbackDirect());

    return img;
  }
}

export interface MapPinPickerModalProps {
  isOpen: boolean;
  siteLabel?: string;
  initialCoords?: { latitude: number; longitude: number } | null;
  userCoords?: UserCoordinates | null;
  estimatedRangeMiles?: number | null;
  onConfirm: (coords: {
    latitude: number;
    longitude: number;
    elevationFt: number | null;
  }) => void;
  onClose: () => void;
}

const DEFAULT_CENTER = { latitude: 36.1699, longitude: -115.1398 };

export const MapPinPickerModal: React.FC<MapPinPickerModalProps> = ({
  isOpen,
  siteLabel,
  initialCoords,
  userCoords,
  estimatedRangeMiles,
  onConfirm,
  onClose,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const pinMarkerRef = useRef<L.Marker | null>(null);
  const rangeCircleRef = useRef<L.Circle | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);

  const [tileStyle, setTileStyle] = useState<TileStyleId>('topo');
  const [selectedCoords, setSelectedCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [pinElevationFt, setPinElevationFt] = useState<number | null>(null);
  const [elevationSource, setElevationSource] = useState<'USGS' | 'Open-Meteo' | null>(null);
  const [loadingElevation, setLoadingElevation] = useState(false);
  const [elevationUnavailable, setElevationUnavailable] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);
  const elevationPromiseRef = useRef<Promise<number | null> | null>(null);
  const wasOpenRef = useRef(false);

  // Sync initial selection ONLY on the closed -> open transition so parent re-renders
  // (e.g. live GPS updates in App.tsx) never overwrite a newly placed pin.
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const normalizedInitial = initialCoords
      ? {
          latitude: Number(Math.max(-90, Math.min(90, initialCoords.latitude)).toFixed(5)),
          longitude: Number(normalizeLongitude(initialCoords.longitude).toFixed(5)),
        }
      : null;

    setSelectedCoords(normalizedInitial);
    setPinElevationFt(null);
    setElevationSource(null);
    setLoadingElevation(false);
    setElevationUnavailable(false);
    setConfirming(false);
    setSearchQuery('');
    setSearchMessage(null);
    setSearching(false);
  }, [isOpen, initialCoords]);

  // Automatically fetch ground elevation whenever the pin is placed or moved
  useEffect(() => {
    if (!isOpen || !selectedCoords) {
      setPinElevationFt(null);
      setElevationSource(null);
      setLoadingElevation(false);
      setElevationUnavailable(false);
      elevationPromiseRef.current = null;
      return;
    }

    const controller = new AbortController();
    setPinElevationFt(null);
    setElevationSource(null);
    setElevationUnavailable(false);
    setLoadingElevation(true);

    const lookupPromise = fetchElevationFt(
      selectedCoords.latitude,
      selectedCoords.longitude,
      controller.signal
    )
      .then((result) => {
        if (controller.signal.aborted) return null;
        if (result) {
          setPinElevationFt(result.elevationFt);
          setElevationSource(result.source);
          setElevationUnavailable(false);
          return result.elevationFt;
        }
        setElevationUnavailable(true);
        return null;
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingElevation(false);
        }
      });

    elevationPromiseRef.current = lookupPromise;

    return () => {
      controller.abort();
    };
  }, [isOpen, selectedCoords]);

  // Helper to create/move the draggable repeater pin (always wrapped to [-180, 180])
  const placeOrMovePin = (lat: number, lon: number) => {
    const clampedLat = Math.max(-90, Math.min(90, lat));
    const wrappedLon = normalizeLongitude(lon);
    const roundedLat = Number(clampedLat.toFixed(5));
    const roundedLon = Number(wrappedLon.toFixed(5));
    setSelectedCoords({ latitude: roundedLat, longitude: roundedLon });
  };

  // Mount & clean up Leaflet map while open
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    const startCenter = initialCoords
      ? {
          latitude: Math.max(-90, Math.min(90, initialCoords.latitude)),
          longitude: normalizeLongitude(initialCoords.longitude),
        }
      : userCoords ?? DEFAULT_CENTER;
    const startZoom = initialCoords ? 12 : userCoords ? 10 : 8;

    const map = L.map(mapContainerRef.current, {
      center: [startCenter.latitude, startCenter.longitude],
      zoom: startZoom,
      zoomControl: true,
      worldCopyJump: true,
    });
    mapRef.current = map;

    const styleSpec = TILE_STYLES[tileStyle];
    const layer = new PickerOfflineTileLayer(styleSpec.url, {
      attribution: styleSpec.attribution,
      maxZoom: styleSpec.maxZoom,
    }).addTo(map);
    tileLayerRef.current = layer;

    // Show user's reference location marker so they can orient themselves
    if (userCoords) {
      const userIcon = L.divIcon({
        className: 'trail-user-dot-picker',
        html: `
          <div style="position:relative;width:18px;height:18px;display:flex;align-items:center;justify-content:center;">
            <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(14,165,233,0.28);border:1.5px solid rgba(14,165,233,0.65);"></span>
            <span style="position:relative;width:9px;height:9px;border-radius:9999px;background:#0284c7;border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.45);"></span>
          </div>
        `,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });
      userMarkerRef.current = L.marker([userCoords.latitude, userCoords.longitude], {
        icon: userIcon,
        interactive: false,
        zIndexOffset: 200,
      }).addTo(map);
    }

    map.on('click', (ev: L.LeafletMouseEvent) => {
      placeOrMovePin(ev.latlng.lat, ev.latlng.lng);
    });

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      pinMarkerRef.current = null;
      rangeCircleRef.current = null;
      userMarkerRef.current = null;
    };
    // Intentionally mount/unmount when modal opens/closes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Switch tile layer when user toggles Topo / Street
  useEffect(() => {
    const map = mapRef.current;
    if (!isOpen || !map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const styleSpec = TILE_STYLES[tileStyle];
    tileLayerRef.current = new PickerOfflineTileLayer(styleSpec.url, {
      attribution: styleSpec.attribution,
      maxZoom: styleSpec.maxZoom,
    }).addTo(map);
  }, [tileStyle, isOpen]);

  // Render/update draggable pin marker + optional estimated range preview circle
  useEffect(() => {
    const map = mapRef.current;
    if (!isOpen || !map) return;

    if (!selectedCoords) {
      if (pinMarkerRef.current) {
        map.removeLayer(pinMarkerRef.current);
        pinMarkerRef.current = null;
      }
      if (rangeCircleRef.current) {
        map.removeLayer(rangeCircleRef.current);
        rangeCircleRef.current = null;
      }
      return;
    }

    const latLng: [number, number] = [selectedCoords.latitude, selectedCoords.longitude];

    if (!pinMarkerRef.current) {
      const pinIcon = L.divIcon({
        className: 'trail-picker-pin',
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-4px);">
            <div style="width:28px;height:28px;border-radius:9999px;background:#f59e0b;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;">
              <div style="width:8px;height:8px;border-radius:9999px;background:#0f172a;"></div>
            </div>
            <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #ffffff;margin-top:-2px;filter:drop-shadow(0 2px 2px rgba(0,0,0,0.35));"></div>
          </div>
        `,
        iconSize: [28, 36],
        iconAnchor: [14, 34],
      });

      const marker = L.marker(latLng, {
        icon: pinIcon,
        draggable: true,
        zIndexOffset: 600,
      }).addTo(map);

      marker.on('dragend', () => {
        const pos = marker.getLatLng().wrap();
        placeOrMovePin(pos.lat, pos.lng);
      });

      pinMarkerRef.current = marker;
    } else {
      pinMarkerRef.current.setLatLng(latLng);
    }

    // Optional estimated range preview circle
    const hasRange =
      typeof estimatedRangeMiles === 'number' &&
      Number.isFinite(estimatedRangeMiles) &&
      estimatedRangeMiles > 0;

    if (hasRange) {
      const radiusMeters = estimatedRangeMiles! * METERS_PER_MILE;
      if (!rangeCircleRef.current) {
        rangeCircleRef.current = L.circle(latLng, {
          radius: radiusMeters,
          color: '#d97706',
          weight: 2,
          dashArray: '6 5',
          fillColor: '#f59e0b',
          fillOpacity: 0.1,
          interactive: false,
        }).addTo(map);
      } else {
        rangeCircleRef.current.setLatLng(latLng);
        rangeCircleRef.current.setRadius(radiusMeters);
      }
    } else if (rangeCircleRef.current) {
      map.removeLayer(rangeCircleRef.current);
      rangeCircleRef.current = null;
    }
  }, [selectedCoords, estimatedRangeMiles, isOpen]);

  // Escape key closes only this picker modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleRecenterOnUser = () => {
    const map = mapRef.current;
    if (!map) return;
    if (userCoords) {
      map.flyTo([userCoords.latitude, userCoords.longitude], Math.max(map.getZoom(), 11), {
        duration: 0.5,
      });
    } else if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          map.flyTo([pos.coords.latitude, pos.coords.longitude], 11, { duration: 0.5 });
        },
        () => {
          setSearchMessage('Could not read live GPS. Pan the map manually to place your pin.');
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    }
  };

  const handlePlaceSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (!query || searching) return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSearchMessage('Place search requires internet. Pan the cached map and tap to drop a pin.');
      return;
    }

    setSearching(true);
    setSearchMessage(null);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
        query
      )}`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        setSearchMessage('Place lookup unavailable right now. Pan the map to place a pin.');
        return;
      }
      const data = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name?: string;
      }>;
      if (!Array.isArray(data) || data.length === 0) {
        setSearchMessage(`No map match found for "${query}". Try a nearby town or peak name.`);
        return;
      }
      const lat = Number.parseFloat(data[0].lat);
      const lon = Number.parseFloat(data[0].lon);
      if (Number.isNaN(lat) || Number.isNaN(lon)) return;

      placeOrMovePin(lat, lon);
      mapRef.current?.flyTo([lat, lon], 11, { duration: 0.6 });
      const shortName = data[0].display_name?.split(',').slice(0, 2).join(', ');
      if (shortName) {
        setSearchMessage(`Centered near ${shortName} — drag pin or tap map to adjust.`);
      }
    } catch {
      setSearchMessage('Offline or blocked — pan the map and tap anywhere to place a pin.');
    } finally {
      setSearching(false);
    }
  };

  const distanceFromUser =
    selectedCoords && userCoords
      ? calculateDistanceMiles(
          userCoords.latitude,
          userCoords.longitude,
          selectedCoords.latitude,
          selectedCoords.longitude
        )
      : null;
  const bearingFromUser =
    selectedCoords && userCoords
      ? degreesToCardinal(
          calculateBearingDegrees(
            userCoords.latitude,
            userCoords.longitude,
            selectedCoords.latitude,
            selectedCoords.longitude
          )
        )
      : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="map-pin-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[90vh] max-h-[760px] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-700 dark:bg-[#14181F]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <MapPin className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="map-pin-picker-title"
                className="text-sm sm:text-base font-bold text-slate-950 dark:text-slate-50 truncate"
              >
                Pick Location on Map
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {siteLabel
                  ? `Tap anywhere to place or drag pin for ${siteLabel}`
                  : 'Tap anywhere to drop a pin — approximate is fine, drag to fine-tune'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close map picker"
            className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search + Map Layer Controls */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 dark:border-slate-800 dark:bg-[#0E1116]">
          <form onSubmit={handlePlaceSearch} className="flex flex-1 min-w-[190px] items-center gap-1.5">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Jump to city, peak, or valley..."
                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none dark:border-slate-700 dark:bg-[#14181F] dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !searchQuery.trim()}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936] cursor-pointer"
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Go'}
            </button>
          </form>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTileStyle((prev) => (prev === 'topo' ? 'osm' : 'topo'))}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] cursor-pointer"
              title="Switch between Topo Contours and Street map"
            >
              <Layers className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>{tileStyle === 'topo' ? 'Topo' : 'Street'}</span>
            </button>

            <button
              type="button"
              onClick={handleRecenterOnUser}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] cursor-pointer"
              title="Center map on your current position"
            >
              <Crosshair className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              <span className="hidden sm:inline">My Area</span>
            </button>
          </div>
        </div>

        {searchMessage && (
          <div className="border-b border-slate-200 bg-amber-50/90 px-4 py-1.5 text-[11px] font-medium text-amber-950 dark:border-slate-800 dark:bg-amber-950/35 dark:text-amber-200">
            {searchMessage}
          </div>
        )}

        {selectedCoords &&
          userCoords &&
          userCoords.longitude < 0 &&
          selectedCoords.longitude > 50 &&
          distanceFromUser !== null &&
          distanceFromUser > 2000 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-900 dark:border-red-500/35 dark:bg-red-950/45 dark:text-red-200">
              <span>
                Pin is in the <strong>Eastern Hemisphere ({selectedCoords.longitude.toFixed(4)}°E)</strong> —{' '}
                {formatDistance(distanceFromUser)} away. Missing a minus sign?
              </span>
              <button
                type="button"
                onClick={() => {
                  const flippedLon = -Math.abs(selectedCoords.longitude);
                  placeOrMovePin(selectedCoords.latitude, flippedLon);
                  mapRef.current?.flyTo([selectedCoords.latitude, flippedLon], 11, {
                    duration: 0.6,
                  });
                }}
                className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-red-700 cursor-pointer whitespace-nowrap"
              >
                Flip to {Math.abs(selectedCoords.longitude).toFixed(4)}°W
              </button>
            </div>
          )}

        {/* Interactive Leaflet Map Canvas */}
        <div className="relative flex-1 min-h-[280px] bg-slate-200 dark:bg-slate-900">
          <div ref={mapContainerRef} className="h-full w-full z-0" />

          {!selectedCoords && (
            <div className="pointer-events-none absolute left-1/2 top-3 z-[400] -translate-x-1/2 rounded-full border border-slate-300/90 bg-white/95 px-3.5 py-1.5 text-xs font-bold text-slate-800 shadow-md dark:border-slate-700 dark:bg-[#14181F]/95 dark:text-slate-100 whitespace-nowrap">
              Tap anywhere on the map to drop a pin
            </div>
          )}
        </div>

        {/* Footer Readout & Confirm Button */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#14181F]">
          <div className="min-w-0">
            {selectedCoords ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-xs sm:text-sm font-bold tabular-nums text-slate-950 dark:text-slate-50">
                    {selectedCoords.latitude.toFixed(5)}, {selectedCoords.longitude.toFixed(5)}
                  </span>
                  <span className="font-mono text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    ({formatCoordinates(selectedCoords.latitude, selectedCoords.longitude)})
                  </span>

                  {loadingElevation ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      <span>Elev...</span>
                    </span>
                  ) : pinElevationFt !== null ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/45 dark:text-emerald-300"
                      title={`Terrain elevation from ${elevationSource ?? 'DEM'}`}
                    >
                      <Mountain className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{pinElevationFt.toLocaleString()} ft</span>
                    </span>
                  ) : elevationUnavailable ? (
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      Elev unavailable
                    </span>
                  ) : null}

                  {distanceFromUser !== null && bearingFromUser && (
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {formatDistance(distanceFromUser)} {bearingFromUser}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Drag the pin or tap elsewhere to adjust lat, lon &amp; elevation.
                </p>
              </>
            ) : (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                No pin placed yet — tap the map near the repeater&apos;s hilltop or city.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-slate-300 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedCoords || confirming}
              onClick={async () => {
                if (!selectedCoords || confirming) return;
                let resolvedElev = pinElevationFt;
                if (resolvedElev === null && loadingElevation && elevationPromiseRef.current) {
                  setConfirming(true);
                  try {
                    resolvedElev = await Promise.race([
                      elevationPromiseRef.current,
                      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
                    ]);
                  } finally {
                    setConfirming(false);
                  }
                }
                onConfirm({
                  latitude: selectedCoords.latitude,
                  longitude: selectedCoords.longitude,
                  elevationFt: resolvedElev,
                });
                onClose();
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 shadow-xs hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {confirming ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{confirming ? 'Getting Elev...' : 'Use This Pin'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
