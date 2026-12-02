/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { X, Navigation, Search, MapPin, Clock, Route as RouteIcon, Sparkles } from 'lucide-react';
import {
  calculateRealDataHustleFare,
  formatLatLngShort,
  latLngToWorld,
  MESKEL_SQUARE_LATLNG,
  projectPolylineToWorld,
  worldToLatLng,
} from '../game/geoSim';
import { MapsSyncedRoute } from '../game/types';

export interface DiscoveredAddisPlace {
  id: string;
  name: string;
  address: string;
  category: string;
  rating: number | null;
  lat: number;
  lng: number;
  googleMapsUri: string | null;
}

interface ComputedRouteTelemetry {
  place: DiscoveredAddisPlace;
  distanceMeters: number;
  durationMillis: number;
  rewardEtb: number;
  waypoints: Array<{ x: number; z: number }>;
}

interface MapsDispatchModalProps {
  open: boolean;
  hasApiKey: boolean;
  playerX: number;
  playerZ: number;
  vehicleName: string;
  onClose: () => void;
  onDispatchRoute: (route: MapsSyncedRoute) => void;
}

type DiscoveryMode = 'hotspots' | 'cafe' | 'transit' | 'market';

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QuotaExceeded|429|quota/i.test(msg);
}

const PlaceMarkerWithWindow: React.FC<{
  place: DiscoveredAddisPlace;
  selected: boolean;
  onSelect: (place: DiscoveredAddisPlace) => void;
  onComputeRoute: (place: DiscoveredAddisPlace) => void;
}> = ({ place, selected, onSelect, onComputeRoute }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: place.lat, lng: place.lng }}
        title={place.name}
        onClick={() => onSelect(place)}
      >
        <Pin
          background={selected ? '#06b6d4' : '#f59e0b'}
          borderColor="#0e0c10"
          glyphColor="#0e0c10"
          scale={selected ? 1.25 : 0.95}
        />
      </AdvancedMarker>
      {selected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={220}
          onCloseClick={() => onSelect(place)}
        >
          <div className="text-stone-900 text-xs leading-snug p-0.5">
            <div className="font-bold text-stone-950">{place.name}</div>
            {place.category && (
              <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
                {place.category}
                {place.rating ? ` · ★ ${place.rating.toFixed(1)}` : ''}
              </div>
            )}
            {place.address && (
              <div className="text-[11px] text-stone-600 mt-0.5 line-clamp-2">{place.address}</div>
            )}
            <button
              type="button"
              onClick={() => onComputeRoute(place)}
              className="mt-2 w-full px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer"
            >
              Compute Live Route
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const MapsDispatchContent: React.FC<{
  playerLatLng: { lat: number; lng: number };
  vehicleName: string;
  onClose: () => void;
  onDispatchRoute: (route: MapsSyncedRoute) => void;
}> = ({ playerLatLng, vehicleName, onClose, onDispatchRoute }) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const apiStatus = useApiLoadingStatus();

  const [mode, setMode] = useState<DiscoveryMode>('hotspots');
  const [searchQuery, setSearchQuery] = useState('');
  const [places, setPlaces] = useState<DiscoveredAddisPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<DiscoveredAddisPlace | null>(null);
  const [infoOpenPlaceId, setInfoOpenPlaceId] = useState<string | null>(null);
  const [routeTelemetry, setRouteTelemetry] = useState<ComputedRouteTelemetry | null>(null);
  const [loadingPlaces, setLoadingPlaces] = useState(false);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  const clearRoutePolylines = useCallback(() => {
    polylinesRef.current.forEach((line) => line.setMap(null));
    polylinesRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearRoutePolylines();
    };
  }, [clearRoutePolylines]);

  useEffect(() => {
    if (apiStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [apiStatus]);

  const mapPlacesResult = useCallback(
    (rawPlaces: google.maps.places.Place[] | undefined): DiscoveredAddisPlace[] => {
      if (!rawPlaces || rawPlaces.length === 0) return [];
      const list: DiscoveredAddisPlace[] = [];
      for (let i = 0; i < rawPlaces.length; i++) {
        const p = rawPlaces[i];
        const loc = p.location;
        if (!loc) continue;
        list.push({
          id: p.id || `place_${i}`,
          name: p.displayName || 'Addis Ababa Place',
          address: p.formattedAddress || 'Addis Ababa, Ethiopia',
          category: p.primaryTypeDisplayName || 'Landmark',
          rating: typeof p.rating === 'number' ? p.rating : null,
          lat: loc.lat(),
          lng: loc.lng(),
          googleMapsUri: p.googleMapsURI || null,
        });
      }
      return list;
    },
    [],
  );

  const fetchNearbyCategory = useCallback(
    async (nextMode: DiscoveryMode) => {
      if (!placesLib) return;
      setMode(nextMode);
      setLoadingPlaces(true);
      setErrorMsg(null);
      try {
        const includedPrimaryTypes =
          nextMode === 'cafe'
            ? ['cafe', 'coffee_shop']
            : nextMode === 'transit'
              ? ['transit_station', 'bus_station', 'airport']
              : nextMode === 'market'
                ? ['shopping_mall', 'market', 'department_store']
                : ['tourist_attraction', 'cultural_landmark', 'cafe', 'shopping_mall'];

        const { places: found } = await placesLib.Place.searchNearby({
          fields: [
            'id',
            'displayName',
            'location',
            'primaryTypeDisplayName',
            'formattedAddress',
            'rating',
            'googleMapsURI',
          ],
          locationRestriction: {
            center: MESKEL_SQUARE_LATLNG,
            radius: 3600,
          },
          includedPrimaryTypes,
          maxResultCount: 8,
          language: 'en',
          region: 'ET',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        });

        const parsed = mapPlacesResult(found);
        setPlaces(parsed);
        setInfoOpenPlaceId(null);
        if (parsed.length > 0) {
          setSelectedPlace(parsed[0]);
        } else {
          setSelectedPlace(null);
        }
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setErrorMsg('Unable to load Addis Places right now.');
      } finally {
        setLoadingPlaces(false);
      }
    },
    [mapPlacesResult, placesLib],
  );

  const handleTextSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placesLib || !searchQuery.trim()) return;
    setLoadingPlaces(true);
    setErrorMsg(null);
    try {
      const { places: found } = await placesLib.Place.searchByText({
        textQuery: `${searchQuery.trim()} Addis Ababa`,
        fields: [
          'id',
          'displayName',
          'location',
          'primaryTypeDisplayName',
          'formattedAddress',
          'rating',
          'googleMapsURI',
        ],
        locationBias: {
          center: MESKEL_SQUARE_LATLNG,
          radius: 5000,
        },
        maxResultCount: 8,
        language: 'en',
        region: 'ET',
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });
      const parsed = mapPlacesResult(found);
      setPlaces(parsed);
      setInfoOpenPlaceId(null);
      if (parsed.length > 0) {
        setSelectedPlace(parsed[0]);
        map?.panTo({ lat: parsed[0].lat, lng: parsed[0].lng });
      } else {
        setSelectedPlace(null);
      }
    } catch (err) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setErrorMsg('Places search failed. Please check connection or quota.');
    } finally {
      setLoadingPlaces(false);
    }
  };

  useEffect(() => {
    if (placesLib) {
      void fetchNearbyCategory('hotspots');
    }
  }, [placesLib, fetchNearbyCategory]);

  const handleComputeRoute = useCallback(
    async (destPlace: DiscoveredAddisPlace) => {
      if (!routesLib || !map) return;
      setSelectedPlace(destPlace);
      setInfoOpenPlaceId(null);
      setLoadingRoute(true);
      setErrorMsg(null);
      clearRoutePolylines();

      try {
        const response = await routesLib.Route.computeRoutes({
          origin: playerLatLng,
          destination: { lat: destPlace.lat, lng: destPlace.lng },
          travelMode: 'DRIVING',
          routingPreference: 'TRAFFIC_AWARE',
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
          language: 'en',
          region: 'ET',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        });

        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) {
          setErrorMsg('No driving route returned for this Addis destination.');
          setRouteTelemetry(null);
          return;
        }

        const lines = primaryRoute.createPolylines();
        lines.forEach((line) => {
          line.setOptions({
            strokeColor: '#10b981',
            strokeOpacity: 0.95,
            strokeWeight: 5,
          });
          line.setMap(map);
        });
        polylinesRef.current = lines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        const rawPath = (primaryRoute.path || []).map((pt) => ({
          lat: pt.lat,
          lng: pt.lng,
        }));
        const distanceMeters = primaryRoute.distanceMeters ?? 600;
        const durationMillis = primaryRoute.durationMillis ?? 90000;
        const fare = calculateRealDataHustleFare(distanceMeters, durationMillis);

        setRouteTelemetry({
          place: destPlace,
          distanceMeters,
          durationMillis,
          rewardEtb: fare.rewardEtb,
          waypoints: projectPolylineToWorld(
            rawPath.length > 0 ? rawPath : [playerLatLng, { lat: destPlace.lat, lng: destPlace.lng }],
            16,
          ),
        });
      } catch (err) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setErrorMsg('Unable to compute live route right now.');
      } finally {
        setLoadingRoute(false);
      }
    },
    [clearRoutePolylines, map, playerLatLng, routesLib],
  );

  const handleSyncTo3D = () => {
    if (!routeTelemetry) return;
    const { place, distanceMeters, durationMillis, rewardEtb, waypoints } = routeTelemetry;
    const worldTarget = latLngToWorld(place.lat, place.lng);
    onDispatchRoute({
      placeId: place.id,
      label: place.name,
      address: place.address,
      targetX: worldTarget.x,
      targetZ: worldTarget.z,
      lat: place.lat,
      lng: place.lng,
      realDistanceMeters: distanceMeters,
      realDurationMillis: durationMillis,
      rewardEtb,
      waypoints,
    });
  };

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3">
      {/* Live Player GPS & Search Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] sm:text-xs text-stone-300">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-semibold">
            <Navigation className="w-3 h-3" />
            {vehicleName}
          </span>
          <span className="font-mono-num text-amber-300">
            {formatLatLngShort(playerLatLng.lat, playerLatLng.lng)}
          </span>
        </div>

        <form onSubmit={handleTextSearch} className="flex items-center gap-1.5 flex-1 sm:max-w-xs">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Addis Places (Bole, Merkato...)"
            data-testid="maps-search-input"
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded bg-stone-900 border border-white/15 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            aria-label="Search Addis Places"
            className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {(
          [
            ['hotspots', 'Addis Hotspots'],
            ['cafe', 'Buna Cafes'],
            ['transit', 'Transit Hubs'],
            ['market', 'Merkato & Malls'],
          ] as Array<[DiscoveryMode, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => void fetchNearbyCategory(key)}
            className={`px-2.5 py-1 rounded text-[11px] font-bold tracking-wide border transition-colors cursor-pointer whitespace-nowrap ${
              mode === key
                ? 'bg-amber-500 text-stone-950 border-amber-400'
                : 'bg-stone-900/90 text-stone-300 border-white/10 hover:border-amber-500/40'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Interactive Google Map Container (Explicit Height per CF2 + DEMO_MAP_ID per CF9) */}
      <div
        data-testid="google-map-container"
        className="relative w-full h-[34dvh] min-h-[220px] sm:h-[320px] rounded-lg overflow-hidden border border-amber-500/35 bg-stone-950"
      >
        {apiStatus === APILoadingStatus.FAILED || apiStatus === APILoadingStatus.AUTH_FAILURE ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-stone-300 text-xs">
            <p className="font-semibold text-amber-300">Google Maps SDK Unavailable</p>
            <p className="mt-1 text-stone-400">
              Check API key quota or network settings to load the live Addis Ababa map.
            </p>
          </div>
        ) : (
          <Map
            mapId="DEMO_MAP_ID"
            defaultCenter={playerLatLng}
            defaultZoom={14}
            gestureHandling="greedy"
            disableDefaultUI
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
            onClick={() => setInfoOpenPlaceId(null)}
          >
            {/* Player Live GPS Marker */}
            <AdvancedMarker position={playerLatLng} title="Your ADDIS VI Position">
              <div className="w-5 h-5 rounded-full bg-emerald-400 border-2 border-stone-950 shadow-[0_0_12px_rgba(16,185,129,0.95)] flex items-center justify-center">
                <div className="w-2 h-2 rounded-full bg-stone-950" />
              </div>
            </AdvancedMarker>

            {/* Discovered Real Addis Ababa Places */}
            {places.map((pl) => (
              <PlaceMarkerWithWindow
                key={pl.id}
                place={pl}
                selected={infoOpenPlaceId === pl.id}
                onSelect={(chosen) => {
                  setSelectedPlace(chosen);
                  setInfoOpenPlaceId((prev) => (prev === chosen.id ? null : chosen.id));
                }}
                onComputeRoute={(chosen) => void handleComputeRoute(chosen)}
              />
            ))}
          </Map>
        )}

        {(loadingPlaces || loadingRoute) && (
          <div className="absolute top-2 left-2 px-2.5 py-1 rounded bg-stone-950/90 border border-amber-400/40 text-[11px] font-semibold text-amber-300">
            {loadingRoute ? 'Computing Traffic-Aware Route...' : 'Loading Addis Places...'}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="px-3 py-1.5 rounded bg-red-950/70 border border-red-500/40 text-red-200 text-xs">
          {errorMsg}
        </div>
      )}

      {/* Selected Route Telemetry & Sync CTA */}
      {routeTelemetry && (
        <div
          data-testid="maps-route-telemetry"
          className="p-2.5 sm:p-3 rounded-lg bg-emerald-950/55 border border-emerald-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
        >
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300 truncate">
              <RouteIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Route → {routeTelemetry.place.name}</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-stone-200 font-mono-num">
              <span>{(routeTelemetry.distanceMeters / 1000).toFixed(2)} km</span>
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-emerald-400" />
                {Math.max(1, Math.round(routeTelemetry.durationMillis / 60000))} min live traffic
              </span>
              <span className="text-amber-300 font-bold">
                +ETB {routeTelemetry.rewardEtb.toLocaleString()}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="btn-sync-route-3d"
            onClick={handleSyncTo3D}
            className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-extrabold text-xs uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Sync Route to 3D City
          </button>
        </div>
      )}

      {/* Places List Strip */}
      <div className="max-h-[140px] sm:max-h-[155px] overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-0.5">
        {places.length === 0 && !loadingPlaces ? (
          <div className="col-span-full text-center py-3 text-xs text-stone-400">
            No matching Addis Ababa places found for this query.
          </div>
        ) : (
          places.map((pl) => {
            const isSel = selectedPlace?.id === pl.id;
            return (
              <div
                key={pl.id}
                className={`p-2 rounded border text-left flex items-center justify-between gap-2 transition-colors ${
                  isSel
                    ? 'bg-amber-500/15 border-amber-400/70'
                    : 'bg-stone-900/80 border-white/10 hover:border-white/25'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlace(pl);
                    map?.panTo({ lat: pl.lat, lng: pl.lng });
                  }}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-1 text-xs font-bold text-stone-100 truncate">
                    <MapPin className="w-3 h-3 text-amber-400 shrink-0" />
                    <span className="truncate">{pl.name}</span>
                  </div>
                  <div className="text-[10px] text-stone-400 truncate mt-0.5">
                    {pl.category}
                    {pl.rating ? ` · ★ ${pl.rating.toFixed(1)}` : ''}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleComputeRoute(pl)}
                  className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-300 font-bold text-[10px] uppercase tracking-wide shrink-0 cursor-pointer"
                >
                  Route
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Attribution / Close */}
      <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[10px] text-stone-400">
        <span>Real-time coordinates projected onto Addis Ababa 3D Grid</span>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1 rounded bg-stone-800 hover:bg-stone-700 text-stone-200 font-semibold text-xs cursor-pointer"
        >
          Back to Game
        </button>
      </div>
    </div>
  );
};

export const MapsDispatchModal: React.FC<MapsDispatchModalProps> = ({
  open,
  hasApiKey,
  playerX,
  playerZ,
  vehicleName,
  onClose,
  onDispatchRoute,
}) => {
  if (!open) return null;

  const playerLatLng = worldToLatLng(playerX, playerZ);

  return (
    <div
      data-testid="maps-dispatch-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Addis Live GPS Dispatch"
      className="fixed inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 touch-auto select-auto"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto rounded-xl bg-[#0e0c10] border border-amber-500/45 shadow-[0_24px_60px_rgba(0,0,0,0.85)] p-3 sm:p-4 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold tracking-wide uppercase text-amber-400">
              Addis Live GPS &amp; Real-Data Dispatch
            </h2>
            <p className="text-[11px] text-stone-400">
              Powered by Google Maps Places &amp; Traffic-Aware Routes in Addis Ababa
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Live GPS Dispatch"
            data-testid="btn-close-maps"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!hasApiKey ? (
          <div className="p-4 rounded-lg bg-stone-900 border border-amber-500/30 text-xs text-stone-300 space-y-2">
            <p className="font-bold text-amber-300">Google Maps API Key Not Configured</p>
            <p>
              Provide <code className="text-amber-200">VITE_GOOGLE_MAPS_API_KEY</code> in your
              environment to explore live Addis Ababa landmarks and compute real-time taxi routes.
            </p>
          </div>
        ) : (
          <MapsDispatchContent
            playerLatLng={playerLatLng}
            vehicleName={vehicleName}
            onClose={onClose}
            onDispatchRoute={onDispatchRoute}
          />
        )}
      </div>
    </div>
  );
};
