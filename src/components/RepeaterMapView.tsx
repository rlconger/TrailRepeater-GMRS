import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  CheckCircle2,
  Crosshair,
  Download,
  HelpCircle,
  Layers,
  Maximize2,
  Navigation,
  Pencil,
  Radar,
  Radio,
  Share2,
  Volume2,
  X,
} from 'lucide-react';
import type { GmrsTermId } from '../data/gmrsGlossary';
import type {
  ChannelLabelMode,
  ChannelSetupGroup,
  Repeater,
  RepeaterWithDistance,
  UserCoordinates,
} from '../types/repeater';
import { formatDistance } from '../utils/geo';
import { formatRangeMiles, getEstimatedRangeStatus } from '../utils/los';
import {
  buildSetupGroupKey,
  formatChannelLabel,
  formatToneDisplay,
  normalizeToneFilterKey,
} from '../utils/radioTranslator';
import { LosBadge } from './LosBadge';

const METERS_PER_MILE = 1609.344;

const TILE_CACHE_NAME = 'map-tiles';

type TileStyleId = 'topo' | 'osm';

const TILE_STYLES: Record<
  TileStyleId,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  topo: {
    label: 'Topo Contours',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap · © OpenTopoMap (CC-BY-SA)',
    maxZoom: 15,
  },
  osm: {
    label: 'Street (OSM)',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors',
    maxZoom: 18,
  },
};

function lonToTileX(lon: number, zoom: number): number {
  return Math.floor(((lon + 180) / 360) * Math.pow(2, zoom));
}

function latToTileY(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
      Math.pow(2, zoom)
  );
}

/**
 * Custom Leaflet TileLayer that reads from Cache Storage ('map-tiles') first
 * so cached tiles display instantaneously with zero cell service, and caches
 * newly fetched tiles automatically when online.
 */
class OfflineCachedTileLayer extends L.TileLayer {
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

        // Not in cache yet — try network and store in Cache Storage for offline reuse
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
          // Offline or CORS blocked — try direct img src fallback
        }
        loadFallbackDirect();
      })
      .catch(() => loadFallbackDirect());

    return img;
  }
}

interface RepeaterMapViewProps {
  repeaters: RepeaterWithDistance[];
  groupedSetups: ChannelSetupGroup[];
  userCoords: UserCoordinates;
  channelLabelMode: ChannelLabelMode;
  onOpenOfflineShare: (group: ChannelSetupGroup) => void;
  onEditSiteGps: (site: Repeater) => void;
  onUpdateEstimatedRange: (siteId: string, rangeMiles: number | null) => Promise<void>;
  onExplainTerm: (termId: GmrsTermId) => void;
}

export const RepeaterMapView: React.FC<RepeaterMapViewProps> = ({
  repeaters,
  groupedSetups,
  userCoords,
  channelLabelMode,
  onOpenOfflineShare,
  onEditSiteGps,
  onUpdateEstimatedRange,
  onExplainTerm,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const rangeCirclesLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const sightlineRef = useRef<L.Polyline | null>(null);

  const [tileStyle, setTileStyle] = useState<TileStyleId>('topo');
  const [showRangeCircles, setShowRangeCircles] = useState<boolean>(true);
  const [selectedRepeaterId, setSelectedRepeaterId] = useState<string | null>(null);
  const [popupRangeEnabled, setPopupRangeEnabled] = useState<boolean>(false);
  const [popupRangeInput, setPopupRangeInput] = useState<string>('');

  // Offline tile pre-fetching progress state
  const [isCachingTiles, setIsCachingTiles] = useState(false);
  const [cacheProgress, setCacheProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [cacheNotice, setCacheNotice] = useState<string | null>(null);
  const [cachedTileCount, setCachedTileCount] = useState<number>(0);

  const mappableRepeaters = useMemo(
    () =>
      repeaters.filter(
        (r) => r.hasCoordinates && r.latitude !== null && r.longitude !== null
      ),
    [repeaters]
  );

  const rangeCircleCount = useMemo(
    () =>
      mappableRepeaters.filter(
        (r) =>
          typeof r.estimatedRangeMiles === 'number' &&
          Number.isFinite(r.estimatedRangeMiles) &&
          r.estimatedRangeMiles > 0
      ).length,
    [mappableRepeaters]
  );

  const selectedRepeater = useMemo(
    () => mappableRepeaters.find((r) => r.id === selectedRepeaterId) ?? null,
    [mappableRepeaters, selectedRepeaterId]
  );

  useEffect(() => {
    const saved =
      selectedRepeater &&
      typeof selectedRepeater.estimatedRangeMiles === 'number' &&
      selectedRepeater.estimatedRangeMiles > 0
        ? selectedRepeater.estimatedRangeMiles
        : null;
    setPopupRangeEnabled(saved !== null);
    setPopupRangeInput(saved !== null ? formatRangeMiles(saved) : '');
  }, [selectedRepeater?.id, selectedRepeater?.estimatedRangeMiles]);

  const selectedGroup = useMemo(() => {
    if (!selectedRepeater) return null;
    const key = buildSetupGroupKey(selectedRepeater);
    return groupedSetups.find((g) => g.groupKey === key) ?? null;
  }, [selectedRepeater, groupedSetups]);

  // Count currently cached map tiles on mount
  const refreshCachedTileCount = async () => {
    if (typeof caches === 'undefined') return;
    try {
      const cache = await caches.open(TILE_CACHE_NAME);
      const keys = await cache.keys();
      setCachedTileCount(keys.length);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshCachedTileCount();
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [userCoords.latitude, userCoords.longitude],
      zoom: 9,
      zoomControl: true,
    });

    const rangeCirclesGroup = L.layerGroup().addTo(map);
    const markersGroup = L.layerGroup().addTo(map);
    rangeCirclesLayerRef.current = rangeCirclesGroup;
    markersLayerRef.current = markersGroup;
    mapRef.current = map;

    map.on('click', () => {
      setSelectedRepeaterId(null);
    });

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      userMarkerRef.current = null;
      rangeCirclesLayerRef.current = null;
      markersLayerRef.current = null;
      sightlineRef.current = null;
    };
  }, []);

  // Update tile layer when user switches Topo / OSM
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const cfg = TILE_STYLES[tileStyle];
    const layer = new OfflineCachedTileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
      subdomains: ['a', 'b', 'c'],
    });
    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [tileStyle]);

  // Update pulsing blue user GPS marker & pan gently when user position changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const userIcon = L.divIcon({
      className: 'custom-gps-user-icon',
      html: `
        <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
          <span class="gps-user-pulse" style="position:absolute;inset:0;border-radius:9999px;background:rgba(37,99,235,0.45);"></span>
          <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#2563EB;border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.45);"></span>
        </div>
      `,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([userCoords.latitude, userCoords.longitude]);
      userMarkerRef.current.setTooltipContent(`Your Position (${userCoords.label})`);
    } else {
      userMarkerRef.current = L.marker([userCoords.latitude, userCoords.longitude], {
        icon: userIcon,
        zIndexOffset: 1000,
      })
        .bindTooltip(`Your Position (${userCoords.label})`, {
          direction: 'top',
          offset: [0, -14],
        })
        .addTo(map);
    }

    map.setView([userCoords.latitude, userCoords.longitude], map.getZoom(), {
      animate: true,
    });
  }, [userCoords.latitude, userCoords.longitude, userCoords.label]);

  // Plot estimated range circles beneath repeater pins
  useEffect(() => {
    const circleLayer = rangeCirclesLayerRef.current;
    if (!circleLayer) return;
    circleLayer.clearLayers();

    if (!showRangeCircles) return;

    for (const r of mappableRepeaters) {
      if (r.latitude === null || r.longitude === null) continue;
      const estRange = r.estimatedRangeMiles;
      if (typeof estRange !== 'number' || !Number.isFinite(estRange) || estRange <= 0) {
        continue;
      }

      const isSelected = r.id === selectedRepeaterId;
      const rangeStatus =
        r.distanceMiles !== null ? getEstimatedRangeStatus(r.distanceMiles, estRange) : 'inside';

      const strokeColor =
        rangeStatus === 'outside'
          ? '#DC2626'
          : rangeStatus === 'edge'
            ? '#D97706'
            : '#059669';

      const fillColor =
        rangeStatus === 'outside'
          ? '#EF4444'
          : rangeStatus === 'edge'
            ? '#F59E0B'
            : '#10B981';

      const circle = L.circle([r.latitude, r.longitude], {
        radius: estRange * METERS_PER_MILE,
        color: strokeColor,
        weight: isSelected ? 2.5 : 1.75,
        opacity: isSelected ? 0.95 : 0.72,
        dashArray: rangeStatus === 'outside' ? '6, 6' : undefined,
        fillColor,
        fillOpacity:
          rangeStatus === 'outside'
            ? isSelected
              ? 0.14
              : 0.05
            : isSelected
              ? 0.2
              : 0.09,
      });

      const statusNote =
        r.distanceMiles !== null
          ? rangeStatus === 'outside'
            ? ` · Out of range (${(r.distanceMiles - estRange).toFixed(1)} mi past)`
            : ` · Inside coverage`
          : '';

      circle.bindTooltip(
        `${r.siteName} · ~${formatRangeMiles(estRange)} mi range${statusNote}`,
        { sticky: true, direction: 'top' }
      );

      circle.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setSelectedRepeaterId(r.id);
      });

      circle.addTo(circleLayer);
    }
  }, [mappableRepeaters, selectedRepeaterId, showRangeCircles]);

  // Plot repeater pins colored by estimated range / LOS viability
  useEffect(() => {
    const layerGroup = markersLayerRef.current;
    if (!layerGroup) return;
    layerGroup.clearLayers();

    for (const r of mappableRepeaters) {
      if (r.latitude === null || r.longitude === null) continue;

      const isSelected = r.id === selectedRepeaterId;
      const hasEstRange =
        typeof r.estimatedRangeMiles === 'number' &&
        Number.isFinite(r.estimatedRangeMiles) &&
        r.estimatedRangeMiles > 0;
      const estStatus =
        hasEstRange && r.distanceMiles !== null
          ? getEstimatedRangeStatus(r.distanceMiles, r.estimatedRangeMiles!)
          : null;
      const losStatus = r.los?.status ?? 'strong';

      const bgColor =
        estStatus === 'outside'
          ? '#DC2626' // red-600
          : estStatus === 'edge'
            ? '#D97706' // amber-600
            : estStatus === 'inside'
              ? '#059669' // emerald-600
              : losStatus === 'strong'
                ? '#059669' // emerald-600
                : losStatus === 'fringe'
                  ? '#D97706' // amber-600
                  : '#DC2626'; // red-600

      const pinLabel =
        channelLabelMode === 'ch-23-30'
          ? r.bankChannelNumber
            ? `${r.bankChannelNumber}`
            : 'R'
          : r.standardChannelNumber
            ? `${r.standardChannelNumber}`
            : 'R';

      const scale = isSelected ? 'scale(1.18)' : 'scale(1)';
      const ring = isSelected
        ? 'box-shadow:0 0 0 3px #F59E0B, 0 4px 12px rgba(0,0,0,0.45);'
        : 'box-shadow:0 3px 8px rgba(0,0,0,0.38);';

      const icon = L.divIcon({
        className: 'custom-repeater-pin',
        html: `
          <div style="transform:${scale};transition:transform 140ms ease;display:flex;flex-direction:column;align-items:center;">
            <div style="min-width:34px;height:34px;padding:0 6px;border-radius:10px;background:${bgColor};color:#FFFFFF;border:2px solid #FFFFFF;display:flex;align-items:center;justify-content:center;font-family:'JetBrains Mono',monospace;font-weight:700;font-size:13px;${ring}">
              ${pinLabel}
            </div>
            <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:7px solid ${bgColor};margin-top:-1px;"></div>
          </div>
        `,
        iconSize: [38, 42],
        iconAnchor: [19, 41],
      });

      const marker = L.marker([r.latitude, r.longitude], {
        icon,
        zIndexOffset: isSelected ? 900 : 300,
      });

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        setSelectedRepeaterId(r.id);
      });

      marker.addTo(layerGroup);
    }
  }, [mappableRepeaters, selectedRepeaterId, channelLabelMode]);

  // Draw dashed sightline between user and selected repeater
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (sightlineRef.current) {
      map.removeLayer(sightlineRef.current);
      sightlineRef.current = null;
    }

    if (
      selectedRepeater &&
      selectedRepeater.latitude !== null &&
      selectedRepeater.longitude !== null
    ) {
      const color =
        selectedRepeater.los?.status === 'strong'
          ? '#10B981'
          : selectedRepeater.los?.status === 'fringe'
            ? '#F59E0B'
            : '#EF4444';

      sightlineRef.current = L.polyline(
        [
          [userCoords.latitude, userCoords.longitude],
          [selectedRepeater.latitude, selectedRepeater.longitude],
        ],
        {
          color,
          weight: 2.5,
          dashArray: '6, 8',
          opacity: 0.9,
        }
      ).addTo(map);
    }
  }, [selectedRepeater, userCoords.latitude, userCoords.longitude]);

  const handleCenterOnMe = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setView([userCoords.latitude, userCoords.longitude], Math.max(map.getZoom(), 10), {
      animate: true,
    });
  };

  const handleFitCorridor = () => {
    const map = mapRef.current;
    if (!map) return;
    const points: [number, number][] = [[userCoords.latitude, userCoords.longitude]];
    for (const r of mappableRepeaters) {
      if (r.latitude !== null && r.longitude !== null) {
        points.push([r.latitude, r.longitude]);
      }
    }
    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 11 });
    }
  };

  const handleCacheCurrentView = async () => {
    const map = mapRef.current;
    if (!map || isCachingTiles) return;

    if (typeof caches === 'undefined') {
      setCacheNotice('Browser Cache Storage is unavailable in this environment.');
      return;
    }

    const bounds = map.getBounds();
    const currentZoom = Math.round(map.getZoom());
    const cfg = TILE_STYLES[tileStyle];
    const zooms = [currentZoom];
    if (currentZoom + 1 <= cfg.maxZoom) {
      zooms.push(currentZoom + 1);
    }

    const tileUrls: string[] = [];
    const subdomains = ['a', 'b', 'c'];

    for (const z of zooms) {
      const minX = lonToTileX(bounds.getWest(), z);
      const maxX = lonToTileX(bounds.getEast(), z);
      const minY = latToTileY(bounds.getNorth(), z);
      const maxY = latToTileY(bounds.getSouth(), z);

      for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
          if (tileUrls.length >= 120) break;
          const s = subdomains[Math.abs(x + y) % subdomains.length];
          const url = cfg.url
            .replace('{s}', s)
            .replace('{z}', String(z))
            .replace('{x}', String(x))
            .replace('{y}', String(y));
          tileUrls.push(url);
        }
        if (tileUrls.length >= 120) break;
      }
    }

    setIsCachingTiles(true);
    setCacheNotice(null);
    setCacheProgress({ done: 0, total: tileUrls.length });

    let saved = 0;
    let done = 0;

    try {
      const cache = await caches.open(TILE_CACHE_NAME);
      const batchSize = 6;
      for (let i = 0; i < tileUrls.length; i += batchSize) {
        const batch = tileUrls.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (url) => {
            try {
              const existing = await cache.match(url);
              if (existing) {
                saved++;
              } else {
                const res = await fetch(url, { mode: 'cors' });
                if (res.ok) {
                  await cache.put(url, res);
                  saved++;
                }
              }
            } catch {
              // ignore individual tile failures
            } finally {
              done++;
              setCacheProgress({ done, total: tileUrls.length });
            }
          })
        );
      }

      await refreshCachedTileCount();
      setCacheNotice(
        `Cached ${saved} of ${tileUrls.length} ${cfg.label} tiles offline for zero-cell trail use.`
      );
    } finally {
      setIsCachingTiles(false);
    }
  };

  return (
    <section
      aria-label="Interactive offline repeater map"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#14181F]"
    >
      {/* Map Controls Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        {/* Layer Switcher + Center Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="radiogroup"
            aria-label="Map tile layer"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-[#1B212C]"
          >
            {(['topo', 'osm'] as TileStyleId[]).map((id) => {
              const active = tileStyle === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setTileStyle(id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-amber-500 dark:text-slate-950'
                      : 'text-slate-600 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{TILE_STYLES[id].label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCenterOnMe}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-100 dark:hover:bg-[#222936] whitespace-nowrap cursor-pointer"
          >
            <Crosshair className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Center on Me</span>
          </button>

          <button
            type="button"
            onClick={handleFitCorridor}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] whitespace-nowrap cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Fit All Pins</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={showRangeCircles}
            onClick={() => setShowRangeCircles((prev) => !prev)}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              showRangeCircles
                ? 'border-sky-500 bg-sky-50 text-sky-900 dark:border-sky-400/70 dark:bg-sky-500/20 dark:text-sky-200'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-400 dark:hover:bg-[#222936]'
            }`}
          >
            <Radar className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Range Circles{rangeCircleCount > 0 ? ` (${rangeCircleCount})` : ''}
            </span>
          </button>
        </div>

        {/* Offline Tile Cache Action */}
        <div className="flex flex-wrap items-center gap-2">
          {cachedTileCount > 0 && (
            <span className="font-mono text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
              {cachedTileCount} tiles cached
            </span>
          )}
          <button
            type="button"
            onClick={handleCacheCurrentView}
            disabled={isCachingTiles}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {isCachingTiles && cacheProgress
                ? `Caching ${Math.round((cacheProgress.done / Math.max(cacheProgress.total, 1)) * 100)}%...`
                : 'Cache Current Map View Offline'}
            </span>
          </button>
        </div>
      </div>

      {/* Tile Caching Progress / Confirmation Strip */}
      {(isCachingTiles || cacheNotice) && (
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs dark:border-slate-800 dark:bg-[#0E1116]">
          {isCachingTiles && cacheProgress ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <span>Saving map tiles to offline Cache Storage...</span>
                <span>
                  {cacheProgress.done} / {cacheProgress.total}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full bg-amber-600 transition-transform dark:bg-amber-500"
                  style={{
                    width: `${Math.round(
                      (cacheProgress.done / Math.max(cacheProgress.total, 1)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          ) : (
            cacheNotice && (
              <div className="flex items-center justify-between gap-2 text-emerald-800 dark:text-emerald-300 font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{cacheNotice}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setCacheNotice(null)}
                  aria-label="Dismiss cache notice"
                  className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )
          )}
        </div>
      )}

      {/* Map Canvas + Floating Selected Repeater Card */}
      <div className="relative h-[520px] sm:h-[600px] w-full">
        <div ref={mapContainerRef} className="h-full w-full z-0" />

        {/* LOS Color Legend (Top Right floating, unobtrusive) */}
        <div className="pointer-events-none absolute right-3 top-3 z-[400] hidden sm:flex items-center gap-3 rounded-xl border border-slate-200/90 bg-white/92 px-3 py-1.5 text-[11px] font-semibold text-slate-800 shadow-sm backdrop-blur-xs dark:border-slate-700 dark:bg-[#14181F]/92 dark:text-slate-200">
          <span>Pin LOS:</span>
          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />
            Strong
          </span>
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-600" />
            Fringe
          </span>
          <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-400">
            <span className="h-2.5 w-2.5 rounded-xs bg-red-600" />
            Blocked
          </span>
        </div>

        {/* Selected Repeater Popup Card */}
        {selectedRepeater && (
          <div className="absolute bottom-3 left-3 right-3 z-[450] mx-auto max-w-xl rounded-2xl border border-slate-300 bg-white/98 p-4 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-[#14181F]/98">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base sm:text-lg font-bold text-slate-950 dark:text-slate-50">
                    {selectedRepeater.siteName}
                  </h3>
                  {selectedRepeater.callsign && (
                    <span className="font-mono text-xs font-bold text-slate-600 dark:text-slate-400">
                      {selectedRepeater.callsign}
                    </span>
                  )}
                  {selectedRepeater.isRxOnly ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onExplainTerm('rx-only');
                      }}
                      title="What does RX Only mean? Tap to explain"
                      className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-bold text-amber-950 transition-colors hover:border-amber-500 hover:bg-amber-200/80 dark:border-amber-500/50 dark:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                    >
                      <Volume2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>RX Only</span>
                      <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onExplainTerm('tx-rx');
                      }}
                      title="What does TX / RX mean? Tap to explain"
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 transition-colors hover:border-emerald-400 hover:bg-emerald-100/80 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 cursor-pointer"
                    >
                      <span>TX / RX</span>
                      <HelpCircle className="h-2.5 w-2.5 shrink-0 opacity-70" aria-hidden="true" />
                    </button>
                  )}
                  {typeof selectedRepeater.memoryChannel === 'number' && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-900 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300">
                      <Radio className="h-3 w-3" aria-hidden="true" />
                      My Radio: CH {selectedRepeater.memoryChannel}
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-display text-2xl font-bold leading-none text-slate-950 dark:text-amber-400">
                    {formatChannelLabel(selectedRepeater.outputFreq, channelLabelMode).primary}
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums text-slate-700 dark:text-slate-200">
                    {selectedRepeater.outputFreq.toFixed(4)} MHz
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onExplainTerm('tx-rx-tone');
                    }}
                    title="What is a TX / RX Tone? Tap to explain"
                    className="inline-flex items-center gap-1 font-mono text-sm font-bold tabular-nums text-slate-950 underline decoration-dotted decoration-slate-400 underline-offset-2 transition-colors hover:text-amber-700 hover:decoration-amber-600 dark:text-slate-50 dark:decoration-slate-500 dark:hover:text-amber-300 cursor-pointer"
                  >
                    <span>
                      {normalizeToneFilterKey(selectedRepeater.txTone, selectedRepeater.txToneType) ===
                      normalizeToneFilterKey(selectedRepeater.rxTone, selectedRepeater.rxToneType)
                        ? `Tone ${formatToneDisplay(
                            selectedRepeater.txTone,
                            selectedRepeater.txToneType,
                            selectedRepeater.dtcsPolarity
                          )}`
                        : `TX ${formatToneDisplay(
                            selectedRepeater.txTone,
                            selectedRepeater.txToneType,
                            selectedRepeater.dtcsPolarity
                          )} / RX ${formatToneDisplay(
                            selectedRepeater.rxTone,
                            selectedRepeater.rxToneType,
                            selectedRepeater.dtcsPolarity
                          )}`}
                    </span>
                    <HelpCircle className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedRepeaterId(null)}
                aria-label="Close repeater map card"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Distance, Bearing & Elevation */}
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
              {selectedRepeater.distanceMiles !== null && selectedRepeater.bearingDeg !== null && (
                <>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums font-bold text-slate-950 dark:text-amber-300">
                    <Navigation
                      className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                      style={{ transform: `rotate(${selectedRepeater.bearingDeg}deg)` }}
                      aria-hidden="true"
                    />
                    {formatDistance(selectedRepeater.distanceMiles)}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="font-mono tabular-nums">
                    {selectedRepeater.cardinal} ({selectedRepeater.bearingDeg}°)
                  </span>
                </>
              )}
              {selectedRepeater.elevationFt !== null && (
                <>
                  <span aria-hidden="true" className="text-slate-400">
                    ·
                  </span>
                  <span className="font-mono tabular-nums">
                    Elev: {selectedRepeater.elevationFt.toLocaleString()} ft
                  </span>
                </>
              )}
            </div>

            {/* LOS Viability Badge */}
            {selectedRepeater.los && (
              <div className="mt-2">
                <LosBadge
                  los={selectedRepeater.los}
                  compact
                  onExplainTerm={onExplainTerm}
                />
              </div>
            )}

            {/* Inline Estimated Range (~ Range) Circle Control inside Map Popup */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2 dark:border-slate-800 dark:bg-[#0F1319]">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={popupRangeEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setPopupRangeEnabled(checked);
                    if (!checked) {
                      setPopupRangeInput('');
                      void onUpdateEstimatedRange(selectedRepeater.id, null);
                    }
                  }}
                  className="h-4 w-4 rounded border-slate-300 accent-sky-600 dark:accent-amber-500 cursor-pointer"
                />
                <Radar className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
                <span>~ Range Circle</span>
              </label>

              {popupRangeEnabled ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-2 py-0.5 dark:border-slate-700 dark:bg-[#14181F]">
                    <span className="font-mono text-xs font-bold text-slate-400 mr-0.5">~</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min="0.5"
                      max="250"
                      value={popupRangeInput}
                      onChange={(e) => setPopupRangeInput(e.target.value)}
                      onBlur={() => {
                        const num = Number.parseFloat(popupRangeInput.trim());
                        if (!Number.isNaN(num) && num > 0 && num <= 250) {
                          const rounded = Math.round(num * 10) / 10;
                          setPopupRangeInput(formatRangeMiles(rounded));
                          void onUpdateEstimatedRange(selectedRepeater.id, rounded);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                      }}
                      placeholder="34.8"
                      aria-label={`Estimated range in miles for ${selectedRepeater.siteName}`}
                      className="w-16 bg-transparent font-mono text-xs font-bold tabular-nums text-slate-950 focus:outline-none dark:text-slate-50"
                    />
                    <span className="ml-0.5 font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                      mi
                    </span>
                  </div>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      const num = Number.parseFloat(popupRangeInput.trim());
                      if (!Number.isNaN(num) && num > 0 && num <= 250) {
                        const rounded = Math.round(num * 10) / 10;
                        setPopupRangeInput(formatRangeMiles(rounded));
                        setShowRangeCircles(true);
                        void onUpdateEstimatedRange(selectedRepeater.id, rounded);
                      }
                    }}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white hover:bg-emerald-700 dark:bg-amber-500 dark:text-slate-950 cursor-pointer"
                  >
                    <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Apply</span>
                  </button>
                  {typeof selectedRepeater.estimatedRangeMiles === 'number' &&
                    selectedRepeater.estimatedRangeMiles > 0 &&
                    selectedRepeater.distanceMiles !== null && (
                      <span
                        className={`text-[11px] font-semibold ${
                          selectedRepeater.distanceMiles > selectedRepeater.estimatedRangeMiles
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {selectedRepeater.distanceMiles > selectedRepeater.estimatedRangeMiles
                          ? `Outside by ${(
                              selectedRepeater.distanceMiles - selectedRepeater.estimatedRangeMiles
                            ).toFixed(1)} mi`
                          : 'You are inside coverage'}
                      </span>
                    )}
                </div>
              ) : (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Check to draw coverage circle on map
                </span>
              )}
            </div>

            {/* Actions */}
            <div className="mt-3 flex items-center gap-2">
              {selectedGroup && (
                <button
                  type="button"
                  onClick={() => onOpenOfflineShare(selectedGroup)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-slate-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400 cursor-pointer"
                >
                  <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Offline Share</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onEditSiteGps(selectedRepeater)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-[#1B212C] dark:text-slate-200 dark:hover:bg-[#222936] cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Edit GPS</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Footer count strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <span>
          Plotting <strong className="font-mono text-slate-800 dark:text-slate-200">{mappableRepeaters.length}</strong> repeaters with valid GPS coordinates
        </span>
        <span>Tap any pin to inspect sightline, LOS &amp; offline share</span>
      </div>
    </section>
  );
};
