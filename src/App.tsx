import { useEffect, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { GameHud } from './components/GameHud';
import { MapsDispatchModal } from './components/MapsDispatchModal';
import { MissionsModal } from './components/MissionsModal';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TouchControls } from './components/TouchControls';
import { AddisEngine } from './game/AddisEngine';
import { CONTRACT_MISSIONS } from './game/cityLayout';
import { MESKEL_SQUARE_LATLNG } from './game/geoSim';
import { HudSnapshot, MapsSyncedRoute } from './game/types';

const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  outcome: null,
  districtName: 'Meskel Square',
  hp: 100,
  maxHp: 100,
  vehicleHull: 120,
  vehicleHullMax: 120,
  inVehicle: false,
  vehicleName: 'On Foot',
  camouflageActive: false,
  speedKmh: 0,
  nitro: 100,
  cash: 2500,
  stuntScore: 0,
  reputationPoints: 0,
  reputationTitle: 'Meskel Rookie',
  wantedStars: 0,
  wantedHeat: 0,
  missionIndex: 0,
  missionTitle: CONTRACT_MISSIONS[0].title,
  missionTag: CONTRACT_MISSIONS[0].pillarLabel,
  missionObjective: `Reach ${CONTRACT_MISSIONS[0].checkpoints[0].label}`,
  missionTimer: CONTRACT_MISSIONS[0].timeLimit,
  missionProgress: 0,
  missionTotal: CONTRACT_MISSIONS[0].checkpoints.length,
  contractsCompleted: 0,
  totalContracts: CONTRACT_MISSIONS.length,
  peakStars: 0,
  nearbyVehiclePrompt: null,
  bannerText: null,
  radioName: 'Ethio-Jazz FM',
  radioEnabled: true,
  muted: false,
  playerX: 32,
  playerZ: 2.2,
  playerAngle: Math.PI / 2,
  gpsLat: MESKEL_SQUARE_LATLNG.lat,
  gpsLng: MESKEL_SQUARE_LATLNG.lng,
  blips: [],
  mapsRoutePath: [],
  lightRailX: -48,
  weyalaActive: false,
  weyalaPassengers: 0,
  weyalaStopsDone: 0,
  weyalaNextStop: 'Bole Medhanialem Stop',
  weyalaDistance: 40,
  weyalaArrowDeg: 0,
  damageFlash: 0,
  hustle: {
    active: false,
    eligibleVehicle: false,
    phase: 'idle',
    targetLabel: 'Meskel Square Curb',
    distanceMeters: 18,
    arrowDeg: -10,
    timeLeft: null,
    reward: 1400,
    hustlesCompleted: 0,
    passengerName: null,
    isMapsSynced: false,
    realDistanceMeters: null,
    realDurationMinutes: null,
  },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AddisEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [mapsOpen, setMapsOpen] = useState(false);
  const [missionsOpen, setMissionsOpen] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new AddisEngine(
      container,
      (snapshot) => setHud(snapshot),
      autostart,
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleOpenMaps = () => {
    setMissionsOpen(false);
    engineRef.current?.setPausedForOverlay(true);
    setMapsOpen(true);
  };

  const handleCloseMaps = () => {
    setMapsOpen(false);
    engineRef.current?.setPausedForOverlay(false);
  };

  const handleOpenMissions = () => {
    setMapsOpen(false);
    engineRef.current?.setPausedForOverlay(true);
    setMissionsOpen(true);
  };

  const handleCloseMissions = () => {
    setMissionsOpen(false);
    engineRef.current?.setPausedForOverlay(false);
  };

  const handleSelectMission = (index: number) => {
    engineRef.current?.selectMission(index);
    setMissionsOpen(false);
    engineRef.current?.setPausedForOverlay(false);
  };

  const handleDispatchMapsRoute = (route: MapsSyncedRoute) => {
    engineRef.current?.dispatchMapsRoute(route);
    setMapsOpen(false);
    engineRef.current?.setPausedForOverlay(false);
  };

  const content = (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#0e0c10] select-none touch-none">
      {/* Demo Key Tier 1 & Tier 2 In-App Quota Warning Banner */}
      {quotaExceeded && (
        <div
          data-testid="maps-quota-banner"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm pointer-events-auto"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Isolated WebGL mount container */}
      <div
        ref={mountRef}
        data-testid="addis-viewport"
        className="w-full h-full"
      />

      {hud.phase === 'title' && (
        <TitleOverlay
          onStart={() => engineRef.current?.startGame()}
          onOpenCampaign={handleOpenMissions}
        />
      )}

      {hud.phase === 'playing' && (
        <>
          <GameHud
            hud={hud}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onToggleRadio={() => engineRef.current?.toggleRadio()}
            onTogglePause={() => engineRef.current?.togglePause()}
            onRestart={() => engineRef.current?.restartGame()}
            onOpenMaps={handleOpenMaps}
            onOpenMissions={handleOpenMissions}
          />
          {!mapsOpen && !missionsOpen && (
            <TouchControls
              inVehicle={hud.inVehicle}
              canEnterVehicle={Boolean(hud.nearbyVehiclePrompt)}
              onJoystickMove={(x, y) => engineRef.current?.setVirtualJoystick(x, y)}
              onButtonChange={(action, pressed) =>
                engineRef.current?.setVirtualButton(action, pressed)
              }
            />
          )}
        </>
      )}

      <StatusModal
        hud={hud}
        onResume={() => engineRef.current?.togglePause()}
        onRestart={() => engineRef.current?.restartGame()}
        onTitle={() => engineRef.current?.returnToTitle()}
      />

      <MissionsModal
        open={missionsOpen}
        hud={hud}
        onClose={handleCloseMissions}
        onSelectMission={handleSelectMission}
      />

      <MapsDispatchModal
        open={mapsOpen}
        hasApiKey={Boolean(GOOGLE_MAPS_API_KEY)}
        playerX={hud.playerX}
        playerZ={hud.playerZ}
        vehicleName={hud.vehicleName}
        onClose={handleCloseMaps}
        onDispatchRoute={handleDispatchMapsRoute}
      />
    </main>
  );

  if (GOOGLE_MAPS_API_KEY) {
    return (
      <APIProvider
        apiKey={GOOGLE_MAPS_API_KEY}
        language="en"
        region="ET"
        libraries={['places', 'routes', 'marker']}
      >
        {content}
      </APIProvider>
    );
  }

  return content;
}
