import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AddisAudioEngine } from './audio';
import {
  CONTRACT_MISSIONS,
  createCityBuildings,
  createInitialPickups,
  createStuntRamps,
  GARAGE_ZONES,
  getDistrictAt,
  PLAYABLE_BOUND,
  ROAD_COORDS,
  VEHICLE_SPECS,
  WORLD_HALF_SIZE,
} from './cityLayout';
import {
  createDroneVisual,
  createJebenaPickupVisual,
  createLightRailVisual,
  createMeskelMonument,
  createPedestrianVisual,
  createPlayerCharacterVisual,
  createSpiceCrateVisual,
  createVehicleVisual,
  DroneVisualRefs,
  PlayerVisualRefs,
  VehicleVisualRefs,
} from './models';
import {
  computeDirectionalBearingDeg,
  createHustleZones,
  evaluateGhostRideSwap,
  findNearestAvailableHustleZone,
  getReputationRank,
  HustleSimulationState,
  isHustleVehicle,
  isTransitCamoVehicle,
  MERKATO_DROPOFF,
  MINIBUS_STOPS,
  stepHustleSimulation,
  stepWeyalaSimulation,
  WeyalaRouteState,
} from './hustle';
import {
  checkCircleOverlap,
  computeWantedDecay,
  forwardFromAngle,
  heatToStars,
  LIGHT_RAIL_STATIONS_X,
  LIGHT_RAIL_Z,
  LightRailState,
  normalizeAngle,
  resolveCircleAABBs,
  stepFootPhysics,
  stepLightRailTrain,
  stepPoliceUnit,
  stepVehiclePhysics,
} from './physics';
import { calculateRealDataHustleFare, worldToLatLng } from './geoSim';
import { CityTextures, createCityTextures } from './textures';
import {
  BuildingBox,
  GameOutcome,
  GamePhase,
  HudSnapshot,
  HustleZone,
  MapsSyncedRoute,
  MinimapBlip,
  PickupItem,
  PlayerFootState,
  PoliceArchetype,
  PoliceUnitState,
  RampBox,
  VehicleKind,
  VehicleState,
} from './types';

const PARTICLE_COUNT = 220;
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

interface PedestrianState {
  id: string;
  axis: 'x' | 'z';
  dir: 1 | -1;
  x: number;
  z: number;
  minBound: number;
  maxBound: number;
  speed: number;
  angle: number;
  walkCycle: number;
}

export class AddisEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: CityTextures;
  private audio = new AddisAudioEngine();
  private isSoftwareGl = false;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudTimer = 0;

  // Game State
  private phase: GamePhase = 'title';
  private outcome: GameOutcome = null;
  private hp = 100;
  private maxHp = 100;
  private cash = 2500;
  private stuntScore = 0;
  private wantedHeat = 0;
  private peakStars = 0;
  private contractsCompleted = 0;
  private missionIndex = 0;
  private missionStep = 0;
  private missionCollected = 0;
  private missionMinibusStops = 0;
  private missionTakedowns = 0;
  private missionTimer = CONTRACT_MISSIONS[0].timeLimit;
  private reputationPoints = 0;
  private lastExitedVehicleKind: VehicleKind | null = null;
  private lastExitedTime = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private damageFlash = 0;
  private garageCooldown = 0;
  private lightRailHitCooldown = 0;
  private lastDistrictName = 'Meskel Square';

  // World Data
  private buildings: BuildingBox[] = createCityBuildings();
  private ramps: RampBox[] = createStuntRamps();
  private pickups: PickupItem[] = createInitialPickups();
  private vehicles: VehicleState[] = [];
  private activeVehicleId: string | null = 'player_abay';
  private foot: PlayerFootState = {
    x: 0,
    y: 0,
    z: 32,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    grounded: true,
    walkCycle: 0,
    attackCooldown: 0,
    attackTimer: 0,
  };
  private police: PoliceUnitState[] = [];
  private policeSpawnTimer = 0;
  private policeIdCounter = 0;
  private pedestrians: PedestrianState[] = [];
  private hustleZones: HustleZone[] = createHustleZones();
  private hustleState: HustleSimulationState = {
    phase: 'idle',
    timeLeft: 0,
    activeReward: 0,
    activeOriginLabel: '',
    passengerName: null,
    hustlesCompleted: 0,
    hintCooldown: 0,
    syncedRoute: null,
  };
  private weyalaState: WeyalaRouteState = {
    stopIndex: 0,
    passengers: 0,
    stopsCompleted: 0,
    cooldownTimer: 0,
  };
  private lightRailState: LightRailState = {
    x: -48,
    z: LIGHT_RAIL_Z,
    dir: 1,
    pauseTimer: 0,
    lastStationIdx: -1,
  };
  private overlayPaused = false;

  // Visual Maps
  private vehicleVisuals = new Map<string, VehicleVisualRefs>();
  private policeVisuals = new Map<string, VehicleVisualRefs | DroneVisualRefs>();
  private policeTelegraphs = new Map<string, THREE.Mesh>();
  private pickupMeshes = new Map<string, THREE.Group>();
  private pedestrianVisuals = new Map<string, PlayerVisualRefs>();
  private hustleZoneVisuals = new Map<
    string,
    { group: THREE.Group; ring: THREE.Mesh; beam: THREE.Mesh; passenger: PlayerVisualRefs }
  >();
  private minibusStopVisuals = new Map<
    string,
    { group: THREE.Group; ring: THREE.Mesh; beam: THREE.Mesh }
  >();
  private lightRailGroup!: THREE.Group;
  private merkatoDropGroup!: THREE.Group;
  private merkatoDropRing!: THREE.Mesh;
  private merkatoDropBeam!: THREE.Mesh;
  private mapsTargetGroup!: THREE.Group;
  private mapsTargetRing!: THREE.Mesh;
  private mapsTargetBeam!: THREE.Mesh;
  private mapsWaypointGroup!: THREE.Group;
  private hustleArrowGroup!: THREE.Group;
  private playerVisual!: PlayerVisualRefs;
  private beaconGroup!: THREE.Group;
  private beaconRing!: THREE.Mesh;
  private beaconBeam!: THREE.Mesh;
  private sunLight!: THREE.DirectionalLight;

  // Particle Pool
  private particleMesh!: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleCursor = 0;

  // Input State
  private keysHeld = new Set<string>();
  private justPressed = new Set<string>();
  private virtualJoyX = 0;
  private virtualJoyY = 0;
  private virtualGas = false;
  private virtualBrake = false;
  private virtualSprint = false;
  private camYaw = Math.PI / 2;
  private camPos = new THREE.Vector3(41, 6, 4);
  private camTarget = new THREE.Vector3(18, 1.8, 0);

  // Listeners for cleanup
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    onHudUpdate: (hud: HudSnapshot) => void,
    autostart: boolean,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.initRendererAndScene();
    this.buildAddisWorld();
    this.initParticlePool();
    this.resetWorldEntities();
    this.attachEvents();

    if (autostart) {
      this.startGame();
    } else {
      this.setPhase('title');
    }

    this.lastTime = performance.now();
    this.emitHud();
    this.loop();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    // Golden highland Addis Ababa dusk-afternoon horizon
    const skyColor = new THREE.Color(0xe6b685);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xe6b685, 0.0046);

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.5, 420);
    this.camera.position.copy(this.camPos);

    // Mandatory studio environment map for clearcoat vehicle paint & chrome
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.textures = createCityTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Warm golden key sun + cool highland sky/ground HemisphereLight
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x8a5a36, 0.72);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 1.85);
    this.sunLight.position.set(65, 95, 55);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 85;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
  }

  private buildAddisWorld(): void {
    // 1. Extended highland terrain base (avoid empty void)
    const groundGeo = new THREE.PlaneGeometry(520, 520);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x7d6b52,
      roughness: 0.94,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.04;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // City urban concrete slab inside playable perimeter
    const citySlabGeo = new THREE.PlaneGeometry(WORLD_HALF_SIZE * 2, WORLD_HALF_SIZE * 2);
    citySlabGeo.rotateX(-Math.PI / 2);
    const citySlabMat = new THREE.MeshStandardMaterial({
      color: 0x9b8e7e,
      roughness: 0.88,
      metalness: 0.04,
    });
    const citySlab = new THREE.Mesh(citySlabGeo, citySlabMat);
    citySlab.position.y = 0;
    citySlab.receiveShadow = true;
    this.scene.add(citySlab);

    // 2. Meskel Square Grand Ethiopian Stone Plaza (Center [-28..28, -28..28])
    const meskelGeo = new THREE.PlaneGeometry(56, 56);
    meskelGeo.rotateX(-Math.PI / 2);
    const meskelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.meskelStone,
      roughness: 0.78,
      metalness: 0.04,
    });
    const meskelPlaza = new THREE.Mesh(meskelGeo, meskelMat);
    meskelPlaza.position.y = 0.02;
    meskelPlaza.receiveShadow = true;
    this.scene.add(meskelPlaza);

    // Meskel Square Central Monument Landmark
    const monument = createMeskelMonument();
    monument.position.set(0, 0.02, 0);
    this.scene.add(monument);

    // 3. Boulevard Asphalt Grid (14m wide avenues along ROAD_COORDS)
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.asphalt,
      roughness: 0.82,
      metalness: 0.05,
    });
    const roadLen = WORLD_HALF_SIZE * 2 - 12;
    ROAD_COORDS.forEach((coord) => {
      // North-South avenue
      const nsTex = this.textures.asphalt.clone();
      nsTex.needsUpdate = true;
      nsTex.repeat.set(1, 18);
      const nsMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: nsTex,
        roughness: 0.82,
      });
      const nsGeo = new THREE.PlaneGeometry(13.5, roadLen);
      nsGeo.rotateX(-Math.PI / 2);
      const nsRoad = new THREE.Mesh(nsGeo, nsMat);
      nsRoad.position.set(coord, 0.04, 0);
      nsRoad.receiveShadow = true;
      this.scene.add(nsRoad);

      // East-West avenue
      const ewGeo = new THREE.PlaneGeometry(13.5, roadLen);
      ewGeo.rotateX(-Math.PI / 2);
      ewGeo.rotateY(Math.PI / 2);
      const ewRoad = new THREE.Mesh(ewGeo, nsMat);
      ewRoad.position.set(0, 0.045, coord);
      ewRoad.receiveShadow = true;
      this.scene.add(ewRoad);
    });
    roadMat.dispose();

    // 4. City Buildings (Bole Towers, Piazza Heritage, Meskel Stands)
    const boleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.boleFacade,
      roughness: 0.35,
      metalness: 0.45,
    });
    const piazzaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.piazzaFacade,
      roughness: 0.78,
      metalness: 0.05,
    });
    const standMat = new THREE.MeshStandardMaterial({
      color: 0xc2956e,
      roughness: 0.82,
      metalness: 0.05,
    });
    const roofTrimMat = new THREE.MeshStandardMaterial({
      color: 0x262930,
      roughness: 0.6,
      metalness: 0.35,
    });

    this.buildings.forEach((b) => {
      const w = b.maxX - b.minX;
      const d = b.maxZ - b.minZ;
      const cx = (b.minX + b.maxX) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      const group = new THREE.Group();
      group.position.set(cx, 0, cz);

      if (b.style === 'meskel_stand') {
        // Stepped Meskel Amphitheater Tiers
        for (let step = 0; step < 4; step++) {
          const sw = w - step * 1.4;
          const sd = d - step * 0.8;
          const sh = b.height * 0.25;
          const tier = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), standMat);
          tier.position.y = step * sh + sh * 0.5;
          tier.castShadow = true;
          tier.receiveShadow = true;
          group.add(tier);
        }
      } else {
        const baseMat = b.style === 'bole_tower' ? boleMat : piazzaMat;
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, b.height, d), baseMat);
        body.position.y = b.height * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        // Roof cornice / penthouse silhouette detail
        const cornice = new THREE.Mesh(
          new THREE.BoxGeometry(w + 0.6, 0.9, d + 0.6),
          roofTrimMat,
        );
        cornice.position.y = b.height + 0.45;
        group.add(cornice);

        if (b.style === 'bole_tower' && b.height >= 26) {
          const crown = new THREE.Mesh(
            new THREE.BoxGeometry(w * 0.55, 3.2, d * 0.55),
            roofTrimMat,
          );
          crown.position.y = b.height + 2.4;
          group.add(crown);
          if (b.height >= 40) {
            // Iconic Bole Gold-Lit Skyscraper Spire
            const spireGlow = new THREE.Mesh(
              new THREE.CylinderGeometry(0.35, 1.4, 9.5, 6),
              new THREE.MeshStandardMaterial({
                color: 0xfacc15,
                emissive: 0xd97706,
                emissiveIntensity: 0.9,
                metalness: 0.6,
                roughness: 0.25,
              }),
            );
            spireGlow.position.y = b.height + 8.6;
            group.add(spireGlow);
          }
        }
      }

      this.scene.add(group);
    });

    // 4b. Entoto Ridge Highland Lookout Deck & Telecom Spire (Act V Summit Landmark)
    const entotoGroup = new THREE.Group();
    entotoGroup.position.set(0, 0, -112);
    const entotoDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 10.2, 0.8, 8),
      standMat,
    );
    entotoDeck.position.y = 0.4;
    entotoDeck.receiveShadow = true;
    entotoGroup.add(entotoDeck);
    const towerLower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.85, 12, 6),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.5 }),
    );
    towerLower.position.y = 6.5;
    entotoGroup.add(towerLower);
    const towerBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.95, 4.5, 6),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }),
    );
    towerBand.position.y = 14.5;
    entotoGroup.add(towerBand);
    const towerBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 10, 8),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xf59e0b,
        emissiveIntensity: 2.2,
      }),
    );
    towerBeacon.position.y = 17.5;
    entotoGroup.add(towerBeacon);
    this.scene.add(entotoGroup);

    // 5. Stunt Ramps
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.45,
      metalness: 0.25,
    });
    const rampStripeMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.7,
    });
    this.ramps.forEach((r) => {
      const rg = new THREE.Group();
      rg.position.set(r.x, 0.05, r.z);
      rg.rotation.y = r.angle;

      // Wedge shape extruded along width
      const shape = new THREE.Shape();
      shape.moveTo(-r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, 0);
      shape.lineTo(r.length * 0.5, r.height);
      shape.closePath();

      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: r.width,
        bevelEnabled: false,
      });
      // Center along width and orient so +Z is entry -> -Z is lip (matching localF = -dx*sin - dz*cos)
      extrudeGeo.translate(0, 0, -r.width * 0.5);
      extrudeGeo.rotateY(Math.PI / 2);
      const wedge = new THREE.Mesh(extrudeGeo, rampMat);
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      rg.add(wedge);

      const chevron = new THREE.Mesh(
        new THREE.BoxGeometry(r.width * 0.7, 0.08, 0.9),
        rampStripeMat,
      );
      chevron.position.set(0, r.height * 0.7, -r.length * 0.25);
      chevron.rotation.x = Math.atan2(r.height, r.length);
      rg.add(chevron);

      this.scene.add(rg);
    });

    // 6. Entoto Ridge Perimeter Hills (Organic Highland Ridges)
    const hillGeo = new THREE.DodecahedronGeometry(34, 1);
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0x4f6842,
      roughness: 0.92,
      metalness: 0.02,
      flatShading: true,
    });
    const hillCount = 34;
    const hills = new THREE.InstancedMesh(hillGeo, hillMat, hillCount);
    for (let i = 0; i < hillCount; i++) {
      const a = (i / hillCount) * Math.PI * 2;
      const dist = 175 + (i % 3) * 18;
      _pos.set(Math.cos(a) * dist, 6 + (i % 3) * 2.5, Math.sin(a) * dist);
      _quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a * 2.1);
      _scale.set(1.6 + (i % 3) * 0.35, 0.58 + (i % 4) * 0.14, 1.35);
      _mat4.compose(_pos, _quat, _scale);
      hills.setMatrixAt(i, _mat4);
      _color.setHex(i % 2 === 0 ? 0x4b6b43 : 0x5d7448);
      hills.setColorAt(i, _color);
    }
    hills.instanceMatrix.needsUpdate = true;
    if (hills.instanceColor) hills.instanceColor.needsUpdate = true;
    hills.computeBoundingSphere();
    this.scene.add(hills);

    // 7. Instanced Addis Jacaranda (Purple Blossom) & Eucalyptus Trees (strictly off avenues & buildings)
    const isBlockedForTree = (tx: number, tz: number): boolean => {
      for (let i = 0; i < ROAD_COORDS.length; i++) {
        const rc = ROAD_COORDS[i];
        if (Math.abs(tx - rc) < 9.2 || Math.abs(tz - rc) < 9.2) return true;
      }
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (tx > b.minX - 2.5 && tx < b.maxX + 2.5 && tz > b.minZ - 2.5 && tz < b.maxZ + 2.5) {
          return true;
        }
      }
      return false;
    };

    const treePositions: Array<[number, number, boolean]> = [];
    const blockOffsets = [-92, -68, -52, -28, -12, 12, 28, 52, 68, 92];
    blockOffsets.forEach((tx, xi) => {
      blockOffsets.forEach((tz, zi) => {
        if (Math.abs(tx) < 16 && Math.abs(tz) < 16) return;
        if ((xi + zi) % 2 !== 0) return;
        if (!isBlockedForTree(tx, tz)) {
          treePositions.push([tx, tz, (xi + zi) % 4 === 0]);
        }
      });
    });
    // Signature Jacaranda trees framing Meskel Square corners
    [
      [-23, 21],
      [23, 21],
      [-23, -12],
      [23, -12],
      [-13, 23],
      [13, 23],
    ].forEach(([tx, tz]) => {
      if (!isBlockedForTree(tx, tz)) {
        treePositions.push([tx, tz, true]);
      }
    });

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 3.2, 7);
    trunkGeo.translate(0, 1.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
    const canopyGeo = new THREE.DodecahedronGeometry(2.1, 1);
    canopyGeo.translate(0, 4.1, 0);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      flatShading: true,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);
    canopies.castShadow = !this.isSoftwareGl;

    treePositions.forEach(([tx, tz, isJacaranda], i) => {
      const s = 0.85 + ((i * 37) % 30) / 100;
      _pos.set(tx, 0, tz);
      _quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.1);
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      trunks.setMatrixAt(i, _mat4);
      canopies.setMatrixAt(i, _mat4);
      // Signature Addis Ababa purple Jacaranda blossoms & green eucalyptus
      _color.setHex(isJacaranda ? (i % 2 === 0 ? 0x8b5cf6 : 0x7c3aed) : 0x3f7d44);
      canopies.setColorAt(i, _color);
    });
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    this.scene.add(trunks);
    this.scene.add(canopies);

    // 8. Instanced Streetlamps along Avenues
    const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 6.2, 6);
    poleGeo.translate(0, 3.1, 0);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x2a2f3a,
      roughness: 0.4,
      metalness: 0.7,
    });
    const bulbGeo = new THREE.SphereGeometry(0.32, 8, 6);
    bulbGeo.translate(0, 6.2, 0);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.4,
    });

    const lampSpots: Array<[number, number]> = [];
    [-40, 0, 40].forEach((rx) => {
      for (let z = -96; z <= 96; z += 32) {
        if (Math.abs(rx) === 0 && Math.abs(z) < 28) continue;
        if (ROAD_COORDS.some((rc) => Math.abs(z - rc) < 9.5)) continue;
        lampSpots.push([rx + 8.5, z]);
        lampSpots.push([rx - 8.5, z]);
      }
    });
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampSpots.length);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampSpots.length);
    lampSpots.forEach(([lx, lz], i) => {
      _pos.set(lx, 0, lz);
      _quat.identity();
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      poles.setMatrixAt(i, _mat4);
      bulbs.setMatrixAt(i, _mat4);
    });
    poles.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    this.scene.add(poles);
    this.scene.add(bulbs);

    // 9. Mission Beacon Pillar (always visible objective guide)
    this.beaconGroup = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(2.4, 3.4, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.beaconRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    this.beaconRing.position.y = 0.12;
    this.beaconGroup.add(this.beaconRing);

    this.beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.4, 36, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.beaconBeam.position.y = 18;
    this.beaconGroup.add(this.beaconBeam);
    this.scene.add(this.beaconGroup);

    // 10. Expanded Vibrant Merkato Marketplace, Shiro Meda Stalls, Light Rail Corridor & Garages
    const railBedMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
    const railSteelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.85 });
    const railBed = new THREE.Mesh(new THREE.BoxGeometry(230, 0.08, 3.0), railBedMat);
    railBed.position.set(0, 0.06, LIGHT_RAIL_Z);
    railBed.receiveShadow = true;
    this.scene.add(railBed);
    [-0.7, 0.7].forEach((rz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(230, 0.08, 0.14), railSteelMat);
      rail.position.set(0, 0.12, LIGHT_RAIL_Z + rz);
      this.scene.add(rail);
    });
    // Light Rail Stations & Moving Tram
    const stationGreen = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45 });
    const stationTrim = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    LIGHT_RAIL_STATIONS_X.forEach((sx) => {
      const sg = new THREE.Group();
      sg.position.set(sx, 0, LIGHT_RAIL_Z - 2.4);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.25, 2.2), stationGreen);
      canopy.position.y = 3.2;
      sg.add(canopy);
      const band = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.12, 2.25), stationTrim);
      band.position.y = 3.0;
      sg.add(band);
      [-4.2, 4.2].forEach((px) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.1, 0.24), railSteelMat);
        post.position.set(px, 1.55, 0);
        sg.add(post);
      });
      this.scene.add(sg);
    });
    this.lightRailGroup = createLightRailVisual();
    this.lightRailGroup.position.set(this.lightRailState.x, 0.06, LIGHT_RAIL_Z);
    this.scene.add(this.lightRailGroup);

    // Rich Merkato Spice, Coffee & Textile Market Stalls
    const merkatoStalls = [
      { x: MERKATO_DROPOFF.x - 12, z: -10.5, canopy: 0x15803d },
      { x: MERKATO_DROPOFF.x - 4, z: -10.5, canopy: 0xd97706 },
      { x: MERKATO_DROPOFF.x + 4, z: -10.5, canopy: 0xdc2626 },
      { x: MERKATO_DROPOFF.x + 12, z: -10.5, canopy: 0x0284c7 },
      { x: MERKATO_DROPOFF.x - 12, z: 10.5, canopy: 0x9333ea },
      { x: MERKATO_DROPOFF.x - 4, z: 10.5, canopy: 0xdc2626 },
      { x: MERKATO_DROPOFF.x + 4, z: 10.5, canopy: 0x0284c7 },
      { x: MERKATO_DROPOFF.x + 12, z: 10.5, canopy: 0xf59e0b },
      { x: MERKATO_DROPOFF.x - 16, z: -15.8, canopy: 0x059669 },
      { x: MERKATO_DROPOFF.x + 10, z: 15.8, canopy: 0xe11d48 },
    ];
    const marketWoodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    const marketPostMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
    const sackGoldMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.88 });
    const sackRedMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.88 });
    merkatoStalls.forEach((st, idx) => {
      const sg = new THREE.Group();
      sg.position.set(st.x, 0, st.z);
      const table = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.0, 2.2), marketWoodMat);
      table.position.y = 0.5;
      sg.add(table);
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.28, 2.8),
        new THREE.MeshStandardMaterial({ color: st.canopy, roughness: 0.7 }),
      );
      awning.position.y = 2.65;
      sg.add(awning);
      [-2.0, 2.0].forEach((px) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.65, 0.14), marketPostMat);
        post.position.set(px, 1.32, 0.9);
        sg.add(post);
      });
      const sack = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.45, 0),
        idx % 2 === 0 ? sackRedMat : sackGoldMat,
      );
      sack.position.set(-0.9, 1.32, 0);
      sg.add(sack);
      this.scene.add(sg);
    });

    // Shiro Meda Woven Textile Stalls framing Northern Entoto Climb
    const shemmaMat = new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.68 });
    [-14, 14].forEach((sx) => {
      const sg = new THREE.Group();
      sg.position.set(sx, 0, -86);
      const base = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.95, 2.2), marketWoodMat);
      base.position.y = 0.48;
      sg.add(base);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.24, 2.6), shemmaMat);
      roof.position.y = 2.6;
      sg.add(roof);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.04, 0.1, 2.64), stationTrim);
      stripe.position.y = 2.48;
      sg.add(stripe);
      this.scene.add(sg);
    });

    // Roadside Auto Repair Garages (Bole & Piazza)
    const garageRingGeo = new THREE.RingGeometry(2.8, 3.8, 28);
    garageRingGeo.rotateX(-Math.PI / 2);
    GARAGE_ZONES.forEach((gz) => {
      const gg = new THREE.Group();
      gg.position.set(gz.x, 0, gz.z);
      const ring = new THREE.Mesh(
        garageRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        }),
      );
      ring.position.y = 0.12;
      gg.add(ring);
      const arch = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 0.55, 0.6),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xb45309,
          emissiveIntensity: 0.7,
        }),
      );
      arch.position.set(0, 3.6, 0);
      gg.add(arch);
      [-2.4, 2.4].forEach((px) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.32), railSteelMat);
        leg.position.set(px, 1.8, 0);
        gg.add(leg);
      });
      this.scene.add(gg);
    });

    this.merkatoDropGroup = new THREE.Group();
    this.merkatoDropGroup.position.set(MERKATO_DROPOFF.x, 0, MERKATO_DROPOFF.z);
    const mRingGeo = new THREE.RingGeometry(3.4, 4.8, 32);
    mRingGeo.rotateX(-Math.PI / 2);
    this.merkatoDropRing = new THREE.Mesh(
      mRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    this.merkatoDropRing.position.y = 0.14;
    this.merkatoDropGroup.add(this.merkatoDropRing);

    this.merkatoDropBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 2.2, 28, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.merkatoDropBeam.position.y = 14;
    this.merkatoDropGroup.add(this.merkatoDropBeam);
    this.scene.add(this.merkatoDropGroup);

    // Real-Data Google Maps Dispatch Target Beacon + GPS Breadcrumbs
    this.mapsTargetGroup = new THREE.Group();
    const mapRingGeo = new THREE.RingGeometry(3.5, 5.0, 32);
    mapRingGeo.rotateX(-Math.PI / 2);
    this.mapsTargetRing = new THREE.Mesh(
      mapRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      }),
    );
    this.mapsTargetRing.position.y = 0.16;
    this.mapsTargetGroup.add(this.mapsTargetRing);
    this.mapsTargetBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 2.1, 30, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.mapsTargetBeam.position.y = 15;
    this.mapsTargetGroup.add(this.mapsTargetBeam);
    this.mapsTargetGroup.visible = false;
    this.scene.add(this.mapsTargetGroup);

    this.mapsWaypointGroup = new THREE.Group();
    this.scene.add(this.mapsWaypointGroup);

    // 3D Floating Green Directional Arrow (points along -Z in local space toward pickup or Merkato)
    this.hustleArrowGroup = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.65), arrowMat);
    shaft.position.set(0, 0, 0.26);
    this.hustleArrowGroup.add(shaft);
    const tipGeo = new THREE.ConeGeometry(0.42, 0.72, 4);
    tipGeo.rotateX(-Math.PI / 2);
    tipGeo.rotateZ(Math.PI / 4);
    const tip = new THREE.Mesh(tipGeo, arrowMat);
    tip.position.set(0, 0, -0.36);
    this.hustleArrowGroup.add(tip);
    this.hustleArrowGroup.scale.set(0.75, 0.75, 0.75);
    this.hustleArrowGroup.visible = false;
    this.scene.add(this.hustleArrowGroup);

    // 11. Player Foot Mesh
    this.playerVisual = createPlayerCharacterVisual(this.textures.contactShadow);
    this.scene.add(this.playerVisual.group);
  }

  private initParticlePool(): void {
    const geo = new THREE.BoxGeometry(0.36, 0.36, 0.36);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, PARTICLE_COUNT);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 1,
        color: 0xffffff,
      });
      _pos.set(0, -50, 0);
      _quat.identity();
      _scale.set(0, 0, 0);
      _mat4.compose(_pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed: number,
    size = 1,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      const theta = Math.random() * Math.PI * 2;
      const up = 0.4 + Math.random() * 0.9;
      p.vx = Math.cos(theta) * speed * (0.4 + Math.random() * 0.7);
      p.vy = up * speed;
      p.vz = Math.sin(theta) * speed * (0.4 + Math.random() * 0.7);
      p.life = 0;
      p.maxLife = 0.32 + Math.random() * 0.35;
      p.size = size * (0.7 + Math.random() * 0.6);
      p.color = colorHex;
    }
  }

  private clearDynamicMeshes(): void {
    this.vehicleVisuals.forEach((v) => this.scene.remove(v.group));
    this.vehicleVisuals.clear();
    this.policeVisuals.forEach((v) => this.scene.remove(v.group));
    this.policeVisuals.clear();
    this.policeTelegraphs.forEach((m) => this.scene.remove(m));
    this.policeTelegraphs.clear();
    this.pickupMeshes.forEach((m) => this.scene.remove(m));
    this.pickupMeshes.clear();
    this.pedestrianVisuals.forEach((v) => this.scene.remove(v.group));
    this.pedestrianVisuals.clear();
    this.hustleZoneVisuals.forEach((hz) => this.scene.remove(hz.group));
    this.hustleZoneVisuals.clear();
    this.minibusStopVisuals.forEach((ms) => this.scene.remove(ms.group));
    this.minibusStopVisuals.clear();
  }

  private resetWorldEntities(): void {
    this.clearDynamicMeshes();

    this.hp = 100;
    this.cash = 2500;
    this.stuntScore = 0;
    this.wantedHeat = 0;
    this.peakStars = 0;
    this.contractsCompleted = 0;
    this.missionIndex = 0;
    this.missionStep = 0;
    this.missionCollected = 0;
    this.missionMinibusStops = 0;
    this.missionTakedowns = 0;
    this.missionTimer = CONTRACT_MISSIONS[0].timeLimit;
    this.reputationPoints = 0;
    this.lastExitedVehicleKind = null;
    this.lastExitedTime = 0;
    this.garageCooldown = 0;
    this.lightRailHitCooldown = 0;
    this.lastDistrictName = 'Meskel Square';
    this.bannerText = `${CONTRACT_MISSIONS[0].actLabel}: ${CONTRACT_MISSIONS[0].title}`;
    this.bannerTimer = 3.5;
    this.outcome = null;
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.damageFlash = 0;

    this.hustleZones = createHustleZones();
    this.hustleState = {
      phase: 'idle',
      timeLeft: 0,
      activeReward: 0,
      activeOriginLabel: '',
      passengerName: null,
      hustlesCompleted: 0,
      hintCooldown: 0,
      syncedRoute: null,
    };
    this.weyalaState = {
      stopIndex: 0,
      passengers: 0,
      stopsCompleted: 0,
      cooldownTimer: 0,
    };
    this.lightRailState = {
      x: -48,
      z: LIGHT_RAIL_Z,
      dir: 1,
      pauseTimer: 0,
      lastStationIdx: -1,
    };
    this.rebuildMapsWaypoints([]);

    const hzRingGeo = new THREE.RingGeometry(2.6, 3.6, 28);
    hzRingGeo.rotateX(-Math.PI / 2);
    const hzBeamGeo = new THREE.CylinderGeometry(1.15, 1.45, 14, 14, 1, true);
    const passengerColors: Array<[number, number]> = [
      [0x22c55e, 0x1e293b],
      [0xf59e0b, 0x1f2937],
      [0x38bdf8, 0x334155],
      [0xec4899, 0x1e293b],
    ];
    this.hustleZones.forEach((hz, idx) => {
      const group = new THREE.Group();
      group.position.set(hz.x, 0, hz.z);
      const ring = new THREE.Mesh(
        hzRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0x22c55e,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        }),
      );
      ring.position.y = 0.14;
      group.add(ring);

      const beam = new THREE.Mesh(
        hzBeamGeo,
        new THREE.MeshBasicMaterial({
          color: 0x4ade80,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      beam.position.y = 7;
      group.add(beam);

      const [shirt, pants] = passengerColors[idx % passengerColors.length];
      const pax = createPedestrianVisual(this.textures.contactShadow, shirt, pants);
      pax.group.position.set(0, 0, hz.z >= 0 ? 2.4 : -2.4);
      pax.group.rotation.y = hz.z >= 0 ? 0 : Math.PI;
      group.add(pax.group);

      this.scene.add(group);
      this.hustleZoneVisuals.set(hz.id, { group, ring, beam, passenger: pax });
    });

    // Blue/Gold Weyala Minibus Stop Markers
    MINIBUS_STOPS.forEach((ms) => {
      const group = new THREE.Group();
      group.position.set(ms.x, 0, ms.z);
      const ring = new THREE.Mesh(
        hzRingGeo,
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        }),
      );
      ring.position.y = 0.15;
      group.add(ring);

      const beam = new THREE.Mesh(
        hzBeamGeo,
        new THREE.MeshBasicMaterial({
          color: 0x0284c7,
          transparent: true,
          opacity: 0.26,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      beam.position.y = 7;
      group.add(beam);
      group.visible = false;
      this.scene.add(group);
      this.minibusStopVisuals.set(ms.id, { group, ring, beam });
    });

    this.police = [];
    this.policeSpawnTimer = 0;

    // Spawn vehicles: Hero Abay GT Coupe on wide avenue facing Meskel Monument
    this.vehicles = [];
    const spawnVehicle = (
      id: string,
      kind: VehicleKind,
      x: number,
      z: number,
      angle: number,
      isCivilian: boolean,
      laneAxis?: 'x' | 'z',
      laneDir?: 1 | -1,
      laneCoord?: number,
      paint?: number,
    ) => {
      const spec = VEHICLE_SPECS[kind];
      const v: VehicleState = {
        id,
        kind,
        x,
        y: 0,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        angle,
        speed: 0,
        steerAngle: 0,
        hull: spec.hullMax,
        hullMax: spec.hullMax,
        nitro: 100,
        airborne: false,
        airTime: 0,
        isCivilian,
        isPolice: false,
        wrecked: false,
        hitFlash: 0,
        laneAxis,
        laneDir,
        laneCoord,
      };
      this.vehicles.push(v);
      const vis = createVehicleVisual(kind, this.textures.contactShadow, paint);
      vis.group.position.set(x, 0, z);
      vis.group.rotation.y = angle;
      this.scene.add(vis.group);
      this.vehicleVisuals.set(id, vis);
    };

    // Iconic Blue-and-White Addis Lada Taxi, Abay GT, Bole Bajaj & White Minibus ready to drive
    spawnVehicle('parked_taxi', 'lada_taxi', 28.2, -0.8, Math.PI / 2, false);
    spawnVehicle('player_abay', 'abay_coupe', 12, 24, 0.2, false);
    spawnVehicle('parked_bajaj', 'bajaj', 12, -22, -0.35, false);
    spawnVehicle('parked_minibus', 'minibus', 18, -32, Math.PI / 2, false);
    this.activeVehicleId = null;

    // Cruising Civilian Addis Traffic in right-hand road lanes (Bajaj 3W, White Minibuses, Electric SUVs & Lada Taxis)
    const trafficDefs: Array<[VehicleKind, number, number, 'x' | 'z', 1 | -1, number, number?]> = [
      // Bole Road West/East lanes (z = -3.3 Westbound, z = +3.3 Eastbound)
      ['minibus', 16, -3.3, 'x', -1, -3.3],
      ['bajaj', 20, 3.4, 'x', 1, 3.4],
      ['electric_suv', 46, -3.3, 'x', -1, -3.3, 0x0d9488],
      ['lada_taxi', 64, 3.4, 'x', 1, 3.4],
      ['minibus', 84, -3.3, 'x', -1, -3.3],
      // Cross Avenues
      ['bajaj', -36.7, 22, 'z', -1, -36.7],
      ['minibus', 43.3, -24, 'z', -1, 43.3],
      ['electric_suv', 36.7, -56, 'z', 1, 36.7, 0x3b82f6],
      ['lada_taxi', 26, 43.3, 'x', -1, 43.3],
      ['minibus', -26, -36.7, 'x', 1, -36.7],
      ['bajaj', 76.7, 32, 'z', 1, 76.7],
      ['electric_suv', -76.7, -30, 'z', -1, -76.7, 0x64748b],
      ['minibus', 16, -76.7, 'x', 1, -76.7],
      ['bajaj', -16, 76.7, 'x', -1, 76.7],
    ];
    trafficDefs.forEach(([kind, x, z, axis, dir, coord, paint], idx) => {
      let angle = 0;
      if (axis === 'z') angle = dir === -1 ? 0 : Math.PI;
      else angle = dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      spawnVehicle(`civ_${idx}`, kind, x, z, angle, true, axis, dir, coord, paint);
    });

    // Walking Sidewalk & Merkato Marketplace Shopper NPCs
    this.pedestrians = [];
    const pedDefs: Array<['x' | 'z', 1 | -1, number, number, number, number, number, number]> = [
      ['x', -1, 46, -9.2, 12, 86, 0xf8fafc, 0x1e293b],
      ['x', 1, 22, 9.2, 12, 86, 0xd97706, 0x334155],
      ['x', -1, 64, 9.2, 12, 86, 0x15803d, 0x1e293b],
      ['x', 1, 16, -9.2, 12, 86, 0xb91c1c, 0x27272a],
      ['x', -1, -14, 15.5, -26, 26, 0x0284c7, 0x1f2937],
      ['x', 1, 6, -15.5, -26, 26, 0xf8fafc, 0x3f3f46],
      ['z', 1, 49.2, -32, -72, 72, 0x7c3aed, 0x1e293b],
      ['z', -1, 30.8, 28, -72, 72, 0xeab308, 0x27272a],
      ['z', 1, -30.8, -28, -72, 72, 0xf8fafc, 0x334155],
      ['z', -1, -49.2, 24, -72, 72, 0x059669, 0x1e293b],
      ['x', 1, -24, 49.2, -72, 72, 0xc2410c, 0x27272a],
      ['x', -1, 24, -49.2, -72, 72, 0x2563eb, 0x1e293b],
      // Merkato Marketplace Shoppers browsing Spice & Coffee stalls
      ['x', 1, -80, -8.0, -88, -56, 0xfacc15, 0x1e293b],
      ['x', -1, -64, 8.0, -88, -56, 0xdc2626, 0x27272a],
      ['z', 1, -59, 0, -14, 14, 0xf8fafc, 0x334155],
      ['z', -1, -86, 0, -14, 14, 0x16a34a, 0x1f2937],
    ];
    pedDefs.forEach(([axis, dir, x, z, minB, maxB, shirt, pants], idx) => {
      const id = `ped_${idx}`;
      const angle = axis === 'x' ? (dir === 1 ? -Math.PI / 2 : Math.PI / 2) : (dir === -1 ? 0 : Math.PI);
      const ped: PedestrianState = {
        id,
        axis,
        dir,
        x,
        z,
        minBound: minB,
        maxBound: maxB,
        speed: 2.1 + (idx % 3) * 0.45,
        angle,
        walkCycle: idx * 0.9,
      };
      this.pedestrians.push(ped);
      const pVis = createPedestrianVisual(this.textures.contactShadow, shirt, pants);
      pVis.group.position.set(x, 0, z);
      pVis.group.rotation.y = angle;
      this.scene.add(pVis.group);
      this.pedestrianVisuals.set(id, pVis);
    });

    // Pickups (Birr Cash, Buna Jebena Coffee, Vault Cases, Merkato Spice Crates)
    this.pickups = createInitialPickups();
    this.pickups.forEach((p) => {
      let pg = new THREE.Group();
      if (p.type === 'cash') {
        const stack = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.45, 0.65),
          new THREE.MeshStandardMaterial({
            color: 0x10b981,
            emissive: 0x065f46,
            emissiveIntensity: 0.7,
            roughness: 0.3,
          }),
        );
        stack.position.y = 1.1;
        pg.add(stack);
      } else if (p.type === 'coffee') {
        pg = createJebenaPickupVisual();
      } else if (p.type === 'spice') {
        pg = createSpiceCrateVisual();
      } else {
        const vault = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.95, 1.0),
          new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            emissive: 0xca8a04,
            emissiveIntensity: 0.95,
            metalness: 0.8,
            roughness: 0.2,
          }),
        );
        vault.position.y = 1.25;
        pg.add(vault);
      }
      pg.position.set(p.x, 0, p.z);
      this.scene.add(pg);
      this.pickupMeshes.set(p.id, pg);
    });

    // Third-person protagonist starts on Bole Road looking West into Meskel Square
    this.foot.x = 32;
    this.foot.y = 0;
    this.foot.z = 2.2;
    this.foot.angle = Math.PI / 2;
    this.playerVisual.group.visible = true;
    this.camYaw = Math.PI / 2;
    this.camPos.set(39.5, 3.8, 2.2);
    this.camTarget.set(22, 1.5, 0.2);
    this.updateBeaconVisual();
  }

  public setVirtualJoystick(x: number, y: number): void {
    this.audio.unlock();
    this.virtualJoyX = Math.max(-1, Math.min(1, x));
    this.virtualJoyY = Math.max(-1, Math.min(1, y));
  }

  public setVirtualButton(
    action: 'gas' | 'brake' | 'sprint' | 'enterExit' | 'pulse' | 'horn' | 'jump',
    pressed: boolean,
  ): void {
    this.audio.unlock();
    if (action === 'gas') this.virtualGas = pressed;
    else if (action === 'brake') this.virtualBrake = pressed;
    else if (action === 'sprint') this.virtualSprint = pressed;
    else if (action === 'enterExit' && pressed) this.justPressed.add('KeyF');
    else if (action === 'horn' && pressed) this.justPressed.add('KeyH');
    else if (action === 'jump' && pressed) this.justPressed.add('Space');
    else if (action === 'pulse' && pressed) {
      if (this.activeVehicleId) this.justPressed.add('Space');
      else this.justPressed.add('KeyE');
    }
  }

  public startGame(): void {
    this.audio.unlock();
    this.audio.setPaused(false);
    if (this.phase === 'gameover') {
      this.resetWorldEntities();
    }
    this.setPhase('playing');
    this.keysHeld.clear();
    this.justPressed.clear();
    this.emitHud();
  }

  public restartGame(): void {
    this.audio.unlock();
    this.resetWorldEntities();
    this.audio.setPaused(false);
    this.setPhase('playing');
    this.keysHeld.clear();
    this.justPressed.clear();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
      this.audio.setPaused(true);
    } else if (this.phase === 'paused') {
      this.audio.unlock();
      this.audio.setPaused(false);
      this.setPhase('playing');
    }
    this.emitHud();
  }

  public returnToTitle(): void {
    this.resetWorldEntities();
    this.audio.setPaused(true);
    this.setPhase('title');
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    this.emitHud();
  }

  public toggleRadio(): void {
    this.audio.unlock();
    const label = this.audio.cycleRadio();
    this.showBanner(`Radio: ${label}`);
    this.emitHud();
  }

  public setPausedForOverlay(paused: boolean): void {
    this.overlayPaused = paused;
    this.audio.setPaused(paused || this.phase !== 'playing');
  }

  public selectMission(index: number): void {
    if (index < 0 || index >= CONTRACT_MISSIONS.length) return;
    const m = CONTRACT_MISSIONS[index];
    this.missionIndex = index;
    this.missionStep = 0;
    this.missionCollected = 0;
    this.missionMinibusStops = 0;
    this.missionTakedowns = 0;
    this.missionTimer = m.timeLimit;
    this.pickups.forEach((p) => {
      if (p.missionIndex === index) {
        p.collected = false;
      }
    });

    // Stage the player right at the Act's Addis neighborhood starting corridor
    if (index === 0) {
      this.activeVehicleId = null;
      this.foot.x = 32;
      this.foot.z = 2.2;
      this.foot.angle = Math.PI / 2;
      this.camYaw = Math.PI / 2;
    } else if (index === 1) {
      // Stage beside Meskel-Legehar Light Rail corridor
      this.activeVehicleId = null;
      this.foot.x = -24;
      this.foot.z = -31;
      this.foot.angle = Math.PI / 2;
      this.camYaw = Math.PI / 2;
    } else if (index === 2) {
      // Place player into the Addis White Minibus ready for Weyala stops!
      const mb = this.vehicles.find((v) => v.id === 'parked_minibus') ?? this.vehicles.find((v) => v.kind === 'minibus');
      if (mb && !mb.wrecked) {
        mb.isCivilian = false;
        mb.x = 22;
        mb.z = -4.5;
        mb.vx = 0;
        mb.vz = 0;
        mb.angle = -Math.PI / 2;
        this.activeVehicleId = mb.id;
        this.camYaw = mb.angle;
      }
    } else if (index === 3) {
      // Stage on foot right at Merkato Spice Alleys entrance
      this.activeVehicleId = null;
      this.foot.x = -54;
      this.foot.z = 0;
      this.foot.angle = Math.PI / 2;
      this.camYaw = Math.PI / 2;
    } else if (index === 4) {
      // Stage at Meskel North facing Shiro Meda -> Entoto Ridge with a Coupe & Minibus nearby
      this.activeVehicleId = null;
      this.foot.x = 0;
      this.foot.z = -54;
      this.foot.angle = 0;
      this.camYaw = 0;
      this.wantedHeat = Math.max(this.wantedHeat, 38);
      const abay = this.vehicles.find((v) => v.id === 'player_abay');
      if (abay && !abay.wrecked) {
        abay.isCivilian = false;
        abay.x = -7.5;
        abay.z = -50;
        abay.vx = 0;
        abay.vz = 0;
        abay.angle = 0;
      }
      const mb = this.vehicles.find((v) => v.id === 'parked_minibus');
      if (mb && !mb.wrecked) {
        mb.isCivilian = false;
        mb.x = 12;
        mb.z = -48;
        mb.vx = 0;
        mb.vz = 0;
        mb.angle = 0;
      }
    }

    if (this.phase === 'title' || this.phase === 'gameover') {
      this.audio.unlock();
      this.audio.setPaused(false);
      this.setPhase('playing');
    }

    const stagePos = this.getPlayerPosition();
    this.lastDistrictName = getDistrictAt(stagePos.x, stagePos.z).name;
    this.updateBeaconVisual();
    this.showBanner(`${m.actLabel}: ${m.title}`);
    this.emitHud();
  }

  public dispatchMapsRoute(route: MapsSyncedRoute): void {
    const fare = calculateRealDataHustleFare(route.realDistanceMeters, route.realDurationMillis);
    const resolvedRoute: MapsSyncedRoute = {
      ...route,
      rewardEtb: route.rewardEtb || fare.rewardEtb,
    };
    this.hustleState.phase = 'maps_route';
    this.hustleState.timeLeft = fare.timeLimitSec;
    this.hustleState.activeReward = resolvedRoute.rewardEtb;
    this.hustleState.activeOriginLabel = resolvedRoute.label;
    this.hustleState.passengerName = `Live Dispatch: ${resolvedRoute.label}`;
    this.hustleState.syncedRoute = resolvedRoute;
    this.rebuildMapsWaypoints(resolvedRoute.waypoints);
    this.mapsTargetGroup.position.set(resolvedRoute.targetX, 0, resolvedRoute.targetZ);
    this.mapsTargetGroup.visible = true;
    this.showBanner(`GPS Dispatch: ${resolvedRoute.label} (+ETB ${resolvedRoute.rewardEtb.toLocaleString()})`);
    this.emitHud();
  }

  private rebuildMapsWaypoints(waypoints: Array<{ x: number; z: number }>): void {
    while (this.mapsWaypointGroup.children.length > 0) {
      const child = this.mapsWaypointGroup.children[0] as THREE.Mesh;
      this.mapsWaypointGroup.remove(child);
    }
    if (waypoints.length === 0) {
      if (this.mapsTargetGroup) this.mapsTargetGroup.visible = false;
      return;
    }
    const p = this.getPlayerPosition();
    const target = this.hustleState.syncedRoute;
    const orbGeo = new THREE.OctahedronGeometry(0.32, 0);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      if (Math.hypot(wp.x - p.x, wp.z - p.z) < 4.5) continue;
      if (target && Math.hypot(wp.x - target.targetX, wp.z - target.targetZ) < 4.5) continue;
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(wp.x, 0.72, wp.z);
      this.mapsWaypointGroup.add(orb);
    }
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    document.body.dataset.state = next;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (code === 'KeyQ') {
      this.toggleRadio();
      return;
    }
    if (code === 'KeyR' && (this.phase === 'playing' || this.phase === 'gameover')) {
      this.restartGame();
      return;
    }

    if (!this.keysHeld.has(code)) {
      this.justPressed.add(code);
    }
    this.keysHeld.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keysHeld.clear();
    this.justPressed.clear();
  };

  private handleCanvasPointerDown = (): void => {
    this.audio.unlock();
    if (this.phase === 'playing' && !this.activeVehicleId) {
      this.justPressed.add('KeyE');
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private attachEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('pointerdown', this.handleCanvasPointerDown);
    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this.container);
  }

  private loop = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
      }
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.5);
    }
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
    }

    if (this.phase === 'title') {
      // Live world camera flyover framing Meskel Square & Bole Avenue
      this.stepLightRail(dt);
      this.stepCivilianTraffic(dt);
      this.stepPedestrians(dt);
      this.updateVisuals(dt);
      const orbitA = 0.55 + this.elapsed * 0.14;
      this.camPos.set(Math.sin(orbitA) * 56, 22 + Math.sin(orbitA * 1.4) * 3, Math.cos(orbitA) * 56);
      this.camTarget.set(12, 6, -6);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      this.justPressed.clear();
      return;
    }

    if (this.phase !== 'playing' || this.overlayPaused) {
      this.justPressed.clear();
      return;
    }

    // Sim-level hitstop for heavy vehicle slams & takedowns
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateParticles(dt);
      this.updateCamera(dt);
      this.justPressed.clear();
      return;
    }

    this.handlePlayerVehicleSwap();
    this.stepPlayerControl(dt);
    this.stepLightRail(dt);
    this.stepCivilianTraffic(dt);
    this.stepPedestrians(dt);
    this.stepPickups(dt);
    this.stepHustle(dt);
    this.stepWeyala(dt);
    this.stepWantedAndPolice(dt);
    this.stepMissionLogic(dt);
    const curDistrict = getDistrictAt(this.getPlayerPosition().x, this.getPlayerPosition().z).name;
    if (curDistrict !== this.lastDistrictName) {
      this.lastDistrictName = curDistrict;
      if (this.bannerTimer <= 0) {
        this.showBanner(`Entering ${curDistrict}`);
      }
    }
    this.updateParticles(dt);
    this.updateVisuals(dt);
    this.updateCamera(dt);

    const activeVeh = this.activeVehicleId
      ? this.vehicles.find((v) => v.id === this.activeVehicleId)
      : null;
    this.audio.updateLoops(
      Boolean(activeVeh),
      activeVeh ? activeVeh.speed : 0,
      heatToStars(this.wantedHeat),
      this.elapsed,
    );

    this.justPressed.clear();

    this.hudTimer += dt;
    if (this.hudTimer >= 0.09) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private getPlayerPosition(): { x: number; y: number; z: number; vx: number; vz: number; angle: number } {
    const v = this.activeVehicleId
      ? this.vehicles.find((veh) => veh.id === this.activeVehicleId)
      : null;
    if (v) {
      return { x: v.x, y: v.y, z: v.z, vx: v.vx, vz: v.vz, angle: v.angle };
    }
    return {
      x: this.foot.x,
      y: this.foot.y,
      z: this.foot.z,
      vx: this.foot.vx,
      vz: this.foot.vz,
      angle: this.foot.angle,
    };
  }

  private findNearestVehicle(px: number, pz: number, maxDist: number): VehicleState | null {
    let best: VehicleState | null = null;
    let bestDistSq = maxDist * maxDist;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.wrecked) continue;
      const dx = v.x - px;
      const dz = v.z - pz;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = v;
      }
    }
    return best;
  }

  private handlePlayerVehicleSwap(): void {
    if (!this.justPressed.has('KeyF')) return;

    if (this.activeVehicleId) {
      const v = this.vehicles.find((veh) => veh.id === this.activeVehicleId);
      if (v) {
        const rx = Math.cos(v.angle);
        const rz = -Math.sin(v.angle);
        const exitCol = resolveCircleAABBs(
          v.x - rx * 2.3,
          v.z - rz * 2.3,
          0.6,
          this.buildings,
        );
        this.lastExitedVehicleKind = v.kind;
        this.lastExitedTime = this.elapsed;
        this.foot.x = exitCol.x;
        this.foot.z = exitCol.z;
        this.foot.y = 0;
        this.foot.angle = v.angle;
        this.activeVehicleId = null;
        this.audio.playDoorHijack();
      }
    } else {
      const near = this.findNearestVehicle(this.foot.x, this.foot.z, 6.0);
      if (near) {
        const ghostWindow = this.elapsed - this.lastExitedTime <= 15 ? this.lastExitedVehicleKind : null;
        const ghost = evaluateGhostRideSwap(ghostWindow, near.kind, this.wantedHeat);
        if (ghost.triggered) {
          this.wantedHeat = Math.max(0, this.wantedHeat - ghost.heatDrop);
          this.reputationPoints += 40;
          this.showBanner(`Ghost Ride! Transit Cover -${Math.round(ghost.heatDrop)} Heat`);
        } else if (near.isCivilian) {
          near.isCivilian = false;
          this.addWantedHeat(10);
          this.showBanner(`Hijacked ${VEHICLE_SPECS[near.kind].name}!`);
        }
        this.activeVehicleId = near.id;
        this.audio.playDoorHijack();
      }
    }
    this.emitHud();
  }

  private stepPlayerControl(dt: number): void {
    const forward = this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp');
    const back = this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown');
    const left = this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft');
    const right = this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight');
    const spaceHeld = this.keysHeld.has('Space');
    const boostHeld =
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight') ||
      this.virtualSprint;

    const activeVeh = this.activeVehicleId
      ? this.vehicles.find((v) => v.id === this.activeVehicleId)
      : null;

    if (activeVeh) {
      const stickThrottle =
        Math.abs(this.virtualJoyY) > 0.25 && !this.virtualGas && !this.virtualBrake
          ? -this.virtualJoyY
          : 0;
      const throttle = Math.max(
        -1,
        Math.min(
          1,
          (forward || this.virtualGas ? 1 : 0) -
            (back || this.virtualBrake ? 1 : 0) +
            stickThrottle,
        ),
      );
      const steer = Math.max(
        -1,
        Math.min(1, (left ? 1 : 0) - (right ? 1 : 0) - this.virtualJoyX),
      );
      const res = stepVehiclePhysics(
        activeVeh,
        {
          throttle,
          steer,
          handbrake: spaceHeld,
          boost: boostHeld,
        },
        dt,
        this.ramps,
      );

      if (res.drifting) {
        this.spawnParticles(activeVeh.x, 0.25, activeVeh.z, 2, 0xd6d3d1, 3.2, 0.9);
      }
      if (boostHeld && activeVeh.nitro > 3 && throttle > 0) {
        const { fx, fz } = forwardFromAngle(activeVeh.angle);
        this.spawnParticles(
          activeVeh.x - fx * 2.1,
          0.45,
          activeVeh.z - fz * 2.1,
          2,
          0xf59e0b,
          4.5,
          0.75,
        );
      }
      if (this.justPressed.has('KeyH')) {
        this.audio.playHorn();
        for (let i = 0; i < this.pedestrians.length; i++) {
          const ped = this.pedestrians[i];
          const dx = ped.x - activeVeh.x;
          const dz = ped.z - activeVeh.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.1 && d < 9) {
            ped.x += (dx / d) * 1.4;
            ped.z += (dz / d) * 1.4;
          }
        }
      }
      if (res.landedBigAir) {
        const bonus = Math.round(res.airTimeLanded * 600);
        this.cash += bonus;
        this.stuntScore += bonus;
        this.showBanner(`BIG AIR STUNT +ETB ${bonus}`);
        this.audio.playPickup('cash');
        this.trauma = Math.min(1, this.trauma + 0.35);
      }

      // Building collisions
      const spec = VEHICLE_SPECS[activeVeh.kind];
      const col = resolveCircleAABBs(activeVeh.x, activeVeh.z, spec.radius, this.buildings);
      activeVeh.x = col.x;
      activeVeh.z = col.z;
      if (col.hitImpact) {
        const dot = activeVeh.vx * col.nx + activeVeh.vz * col.nz;
        if (dot < -5) {
          const impactMag = Math.min(1, Math.abs(dot) / 28);
          activeVeh.vx -= 1.35 * dot * col.nx;
          activeVeh.vz -= 1.35 * dot * col.nz;
          activeVeh.hull = Math.max(0, activeVeh.hull - impactMag * 12);
          this.trauma = Math.min(1, this.trauma + impactMag * 0.45);
          this.audio.playImpact(impactMag);
          this.spawnParticles(activeVeh.x, 0.7, activeVeh.z, 10, 0xfbbf24, 9, 0.8);
        } else {
          activeVeh.vx *= 0.82;
          activeVeh.vz *= 0.82;
        }
      }

      // Vehicle-to-vehicle collisions (ramming traffic!)
      for (let i = 0; i < this.vehicles.length; i++) {
        const other = this.vehicles[i];
        if (other.id === activeVeh.id) continue;
        const oSpec = VEHICLE_SPECS[other.kind];
        if (checkCircleOverlap(activeVeh.x, activeVeh.z, spec.radius, other.x, other.z, oSpec.radius)) {
          const dx = other.x - activeVeh.x;
          const dz = other.z - activeVeh.z;
          const d = Math.hypot(dx, dz) || 0.01;
          const nx = dx / d;
          const nz = dz / d;
          const overlap = spec.radius + oSpec.radius - d;
          other.x += nx * overlap * 0.6;
          other.z += nz * overlap * 0.6;
          activeVeh.x -= nx * overlap * 0.4;
          activeVeh.z -= nz * overlap * 0.4;

          const relSpeed = Math.hypot(activeVeh.vx - other.vx, activeVeh.vz - other.vz);
          if (relSpeed > 3.5) {
            const force = Math.min(28, Math.max(9, relSpeed * 0.9));
            other.vx += nx * force;
            other.vz += nz * force;
            activeVeh.vx *= 0.72;
            activeVeh.vz *= 0.72;
            other.hitFlash = 0.1;
            this.hitstopTimer = 0.035;
            this.trauma = Math.min(1, this.trauma + 0.4);
            this.audio.playImpact(Math.min(1, Math.max(0.4, relSpeed / 25)));
            this.spawnParticles(
              (activeVeh.x + other.x) * 0.5,
              0.8,
              (activeVeh.z + other.z) * 0.5,
              14,
              0xf97316,
              11,
              0.9,
            );
            this.addWantedHeat(22);
            if (this.police.length === 0) {
              this.policeSpawnTimer = Math.min(this.policeSpawnTimer, 0.35);
            }
          }
        }
      }

      if (activeVeh.hull <= 0 && !activeVeh.wrecked) {
        activeVeh.wrecked = true;
        this.audio.playImpact(1);
        this.hitstopTimer = 0.06;
        this.trauma = 0.9;
        this.spawnParticles(activeVeh.x, 1.0, activeVeh.z, 26, 0xef4444, 15, 1.5);
        // Eject player with minor damage
        this.foot.x = activeVeh.x + 2.5;
        this.foot.z = activeVeh.z;
        this.foot.y = 0;
        this.activeVehicleId = null;
        this.applyPlayerDamage(25);
        this.showBanner('Vehicle Wrecked!');
      }

      this.camYaw = activeVeh.angle;
    } else {
      // On-foot movement & Kinetic Pulse attack
      const moveX = Math.max(-1, Math.min(1, (right ? 1 : 0) - (left ? 1 : 0) + this.virtualJoyX));
      const moveZ = Math.max(-1, Math.min(1, (back ? 1 : 0) - (forward ? 1 : 0) + this.virtualJoyY));
      stepFootPhysics(
        this.foot,
        {
          moveX,
          moveZ,
          sprint: boostHeld,
          jumpJustPressed: this.justPressed.has('Space'),
          cameraYaw: this.camYaw,
        },
        dt,
      );

      const col = resolveCircleAABBs(this.foot.x, this.foot.z, 0.55, this.buildings);
      this.foot.x = col.x;
      this.foot.z = col.z;

      if (this.justPressed.has('KeyE') && this.foot.attackCooldown <= 0) {
        this.foot.attackCooldown = 0.45;
        this.foot.attackTimer = 0.22;
        this.audio.playPulseBlast();
        const { fx, fz } = forwardFromAngle(this.foot.angle);
        const hitX = this.foot.x + fx * 2.2;
        const hitZ = this.foot.z + fz * 2.2;
        this.spawnParticles(hitX, 1.0, hitZ, 12, 0x38bdf8, 9, 0.85);
        this.addWantedHeat(6);

        // Damage nearby police/drones
        for (let i = 0; i < this.police.length; i++) {
          const pu = this.police[i];
          if (pu.koTimer > 0) continue;
          if (checkCircleOverlap(hitX, hitZ, 3.2, pu.x, pu.z, 2.2)) {
            this.damagePoliceUnit(pu, 35, fx * 14, fz * 14);
          }
        }
      }
    }
  }

  private stepCivilianTraffic(dt: number): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.id === this.activeVehicleId) continue;
      if (v.hitFlash > 0) v.hitFlash = Math.max(0, v.hitFlash - dt);

      if (v.isCivilian && !v.wrecked && v.laneAxis && v.laneDir) {
        const cruise = v.kind === 'bajaj' ? 10.5 : v.kind === 'minibus' ? 12.5 : 15.0;
        const laneTarget = v.laneCoord ?? 0;
        const laneCorrection =
          v.laneAxis === 'x' ? (laneTarget - v.z) * 1.4 : (laneTarget - v.x) * 1.4;

        let targetVx = v.laneAxis === 'x' ? v.laneDir * cruise : laneCorrection;
        let targetVz = v.laneAxis === 'z' ? v.laneDir * cruise : laneCorrection;

        // Smoothly orbit around Meskel Monument roundabout (0, 0, plinth radius 8.8)
        const distToMon = Math.hypot(v.x, v.z);
        if (distToMon < 14.0 && distToMon > 0.05) {
          const rx = v.x / distToMon;
          const rz = v.z / distToMon;
          if (distToMon < 10.6) {
            v.x = rx * 10.6;
            v.z = rz * 10.6;
          }
          const push = (14.0 - distToMon) * 4.2;
          targetVx += rx * push - rz * cruise * 0.45;
          targetVz += rz * push + rx * cruise * 0.45;
        }

        v.vx += (targetVx - v.vx) * Math.min(1, 2.8 * dt);
        v.vz += (targetVz - v.vz) * Math.min(1, 2.8 * dt);
        v.x += v.vx * dt;
        v.z += v.vz * dt;
        v.speed = Math.hypot(v.vx, v.vz);
        if (v.speed > 1.2) {
          v.angle = Math.atan2(-v.vx, -v.vz);
        }

        // Wrap around outer avenue loop smoothly
        if (v.laneAxis === 'z') {
          if (v.z > 110) v.z = -110;
          if (v.z < -110) v.z = 110;
        } else {
          if (v.x > 110) v.x = -110;
          if (v.x < -110) v.x = 110;
        }
      } else {
        v.vx *= Math.exp(-3.5 * dt);
        v.vz *= Math.exp(-3.5 * dt);
        v.x += v.vx * dt;
        v.z += v.vz * dt;
        v.speed = Math.hypot(v.vx, v.vz);
        const col = resolveCircleAABBs(
          v.x,
          v.z,
          VEHICLE_SPECS[v.kind].radius,
          this.buildings,
        );
        v.x = col.x;
        v.z = col.z;
      }
    }
  }

  private stepPedestrians(dt: number): void {
    const p = this.getPlayerPosition();
    const playerRad = this.activeVehicleId ? 2.1 : 0.7;

    for (let i = 0; i < this.pedestrians.length; i++) {
      const ped = this.pedestrians[i];
      if (ped.axis === 'x') {
        ped.x += ped.dir * ped.speed * dt;
        if (ped.x > ped.maxBound) {
          ped.x = ped.maxBound;
          ped.dir = -1;
        } else if (ped.x < ped.minBound) {
          ped.x = ped.minBound;
          ped.dir = 1;
        }
        ped.angle = ped.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      } else {
        ped.z += ped.dir * ped.speed * dt;
        if (ped.z > ped.maxBound) {
          ped.z = ped.maxBound;
          ped.dir = -1;
        } else if (ped.z < ped.minBound) {
          ped.z = ped.minBound;
          ped.dir = 1;
        }
        ped.angle = ped.dir === -1 ? 0 : Math.PI;
      }
      ped.walkCycle += ped.speed * dt * 2.2;

      // Sidewalk collision pushback if player runs into pedestrian
      if (this.phase === 'playing' && checkCircleOverlap(ped.x, ped.z, 0.55, p.x, p.z, playerRad)) {
        const dx = ped.x - p.x;
        const dz = ped.z - p.z;
        const d = Math.hypot(dx, dz) || 0.01;
        ped.x += (dx / d) * 1.4;
        ped.z += (dz / d) * 1.4;
        if (this.activeVehicleId && Math.hypot(p.vx, p.vz) > 5) {
          this.addWantedHeat(15);
          if (this.police.length === 0) {
            this.policeSpawnTimer = Math.min(this.policeSpawnTimer, 0.45);
          }
        }
      }
    }
  }

  private stepPickups(dt: number): void {
    const p = this.getPlayerPosition();
    const grabRadius = this.activeVehicleId ? 2.8 : 1.9;
    for (let i = 0; i < this.pickups.length; i++) {
      const item = this.pickups[i];
      if (item.collected) {
        if (item.type !== 'vault' && item.type !== 'spice') {
          item.respawnTimer -= dt;
          if (item.respawnTimer <= 0) {
            item.collected = false;
          }
        }
        continue;
      }

      if (item.missionIndex !== undefined && this.missionIndex !== item.missionIndex) {
        continue;
      }

      if (checkCircleOverlap(p.x, p.z, grabRadius, item.x, item.z, 1.25)) {
        item.collected = true;
        item.respawnTimer = 25;
        this.audio.playPickup(item.type === 'spice' ? 'vault' : item.type);

        if (item.type === 'cash') {
          this.cash += item.value;
          this.reputationPoints += 15;
          this.spawnParticles(item.x, 1.2, item.z, 10, 0x10b981, 7, 0.8);
        } else if (item.type === 'coffee') {
          this.hp = Math.min(this.maxHp, this.hp + item.value);
          const v = this.activeVehicleId
            ? this.vehicles.find((veh) => veh.id === this.activeVehicleId)
            : null;
          if (v) {
            v.hull = Math.min(v.hullMax, v.hull + 45);
            v.nitro = Math.min(100, v.nitro + 50);
          }
          this.showBanner('Jebena Buna Boost! +HP & Nitro');
          this.spawnParticles(item.x, 1.2, item.z, 12, 0xf59e0b, 7, 0.85);
        } else if (item.type === 'spice') {
          this.cash += item.value;
          this.missionCollected++;
          this.reputationPoints += 55;
          this.showBanner(`Red Gold Crate ${this.missionCollected}/4 Secured!`);
          this.spawnParticles(item.x, 1.2, item.z, 16, 0xdc2626, 10, 1.0);
        } else if (item.type === 'vault') {
          this.cash += item.value;
          this.reputationPoints += 45;
          this.addWantedHeat(12);
          this.showBanner(`Syndicate Case Secured! +ETB ${item.value.toLocaleString()}`);
          this.spawnParticles(item.x, 1.2, item.z, 16, 0xfacc15, 10, 1.0);
        }
        this.emitHud();
      }
    }

    // Roadside Auto Repair Garages (Hull Repair + Pay 'n' Spray Wanted Heat Scrub)
    if (this.garageCooldown > 0) this.garageCooldown = Math.max(0, this.garageCooldown - dt);
    const activeVeh = this.activeVehicleId
      ? this.vehicles.find((veh) => veh.id === this.activeVehicleId)
      : null;
    const needsRepair = Boolean(activeVeh && activeVeh.hull < activeVeh.hullMax);
    const needsRespray = Boolean(activeVeh && this.wantedHeat >= 5);
    if (activeVeh && (needsRepair || needsRespray) && this.garageCooldown <= 0) {
      for (let i = 0; i < GARAGE_ZONES.length; i++) {
        const gz = GARAGE_ZONES[i];
        if (checkCircleOverlap(p.x, p.z, 3.8, gz.x, gz.z, 2.6) && this.cash >= gz.cost) {
          this.cash -= gz.cost;
          activeVeh.hull = activeVeh.hullMax;
          activeVeh.nitro = 100;
          if (needsRespray) {
            this.wantedHeat = this.missionIndex === 4 && this.missionTakedowns < 3 ? 35 : 0;
            this.reputationPoints += 30;
          }
          this.garageCooldown = 8.0;
          this.audio.playPickup('coffee');
          this.spawnParticles(gz.x, 1.0, gz.z, 20, 0xf59e0b, 10, 1.05);
          this.showBanner(
            needsRespray
              ? `${gz.label}: Resprayed & Heat Cleared (-ETB ${gz.cost})`
              : `${gz.label}: Hull Repaired (-ETB ${gz.cost})`,
          );
          this.emitHud();
          break;
        }
      }
    }
  }

  private stepLightRail(dt: number): void {
    stepLightRailTrain(this.lightRailState, dt);
    if (this.lightRailHitCooldown > 0) {
      this.lightRailHitCooldown = Math.max(0, this.lightRailHitCooldown - dt);
    }

    if (this.phase !== 'playing' || this.lightRailHitCooldown > 0) return;

    const p = this.getPlayerPosition();
    const hitX = Math.abs(p.x - this.lightRailState.x) < 9.2;
    const hitZ = Math.abs(p.z - LIGHT_RAIL_Z) < 2.2;
    if (hitX && hitZ) {
      this.lightRailHitCooldown = 1.2;
      const pushZ = p.z >= LIGHT_RAIL_Z ? 1 : -1;
      const activeVeh = this.activeVehicleId
        ? this.vehicles.find((v) => v.id === this.activeVehicleId)
        : null;
      if (activeVeh) {
        activeVeh.vz = pushZ * 14;
        activeVeh.z = LIGHT_RAIL_Z + pushZ * 2.8;
        activeVeh.hull = Math.max(0, activeVeh.hull - 14);
      } else {
        this.foot.vz = pushZ * 10;
        this.foot.z = LIGHT_RAIL_Z + pushZ * 2.5;
        this.applyPlayerDamage(14);
      }
      this.trauma = Math.min(1, this.trauma + 0.5);
      this.audio.playImpact(0.8);
      this.spawnParticles(p.x, 1.1, LIGHT_RAIL_Z, 16, 0x22c55e, 10, 1.0);
      this.showBanner('Watch the Addis Light Rail Crossing!');
    }
  }

  private stepWeyala(dt: number): void {
    const p = this.getPlayerPosition();
    const activeVeh = this.activeVehicleId
      ? this.vehicles.find((v) => v.id === this.activeVehicleId)
      : null;

    const ev = stepWeyalaSimulation(
      this.weyalaState,
      p.x,
      p.z,
      activeVeh ? activeVeh.kind : null,
      dt,
    );
    if (ev.boarded) {
      this.cash += ev.boarded.fareEarned;
      this.reputationPoints += 65;
      if (this.missionIndex === 2) {
        this.missionMinibusStops += 1;
        this.updateBeaconVisual();
      }
      this.audio.playPickup('cash');
      this.spawnParticles(ev.boarded.stop.x, 1.1, ev.boarded.stop.z, 16, 0x38bdf8, 9, 0.95);
      this.showBanner(
        `Weyala +${ev.boarded.boardedCount} Pax (+ETB ${ev.boarded.fareEarned}) -> ${ev.boarded.nextStop.label}`,
      );
      this.emitHud();
    }
  }

  private addWantedHeat(amount: number): void {
    this.wantedHeat = Math.min(100, this.wantedHeat + amount);
    const stars = heatToStars(this.wantedHeat);
    if (stars > this.peakStars) this.peakStars = stars;
  }

  private stepWantedAndPolice(dt: number): void {
    const p = this.getPlayerPosition();
    const activeVeh = this.activeVehicleId
      ? this.vehicles.find((v) => v.id === this.activeVehicleId)
      : null;
    const camouflaged = isTransitCamoVehicle(activeVeh?.kind);
    const sightRange = camouflaged ? 24 : 42;

    const activePoliceCount = this.police.filter((u) => u.koTimer <= 0).length;
    const inSight = this.police.some(
      (u) => u.koTimer <= 0 && Math.hypot(u.x - p.x, u.z - p.z) < sightRange,
    );

    // Keep minimum pursuit pressure during Act V (Entoto Extraction)
    if (this.missionIndex === 4 && this.missionTakedowns < 3 && this.wantedHeat < 35) {
      this.wantedHeat = 35;
    } else {
      this.wantedHeat = computeWantedDecay(this.wantedHeat, inSight, dt, camouflaged);
    }

    const stars = heatToStars(this.wantedHeat);
    const desiredUnits = stars === 0 ? 0 : Math.min(5, stars + 1);

    this.policeSpawnTimer -= dt;
    if (activePoliceCount < desiredUnits && this.policeSpawnTimer <= 0) {
      this.policeSpawnTimer = 2.6;
      const spawnAngle = Math.random() * Math.PI * 2;
      const sx = THREE.MathUtils.clamp(
        p.x + Math.cos(spawnAngle) * 48,
        -PLAYABLE_BOUND + 5,
        PLAYABLE_BOUND - 5,
      );
      const sz = THREE.MathUtils.clamp(
        p.z + Math.sin(spawnAngle) * 48,
        -PLAYABLE_BOUND + 5,
        PLAYABLE_BOUND - 5,
      );
      const resolved = resolveCircleAABBs(sx, sz, 2.0, this.buildings);

      let archetype: PoliceArchetype = 'cruiser';
      if (stars >= 2 && this.policeIdCounter % 3 === 1) archetype = 'enforcer';
      if (stars >= 3 && this.policeIdCounter % 3 === 2) archetype = 'drone';

      this.spawnPoliceUnit(archetype, resolved.x, resolved.z);
    }

    // Step each police unit
    for (let i = this.police.length - 1; i >= 0; i--) {
      const u = this.police[i];
      const wasKo = u.koTimer > 0;
      const stepOut = stepPoliceUnit(u, p.x, p.z, p.vx, p.vz, dt, this.buildings);

      // Drone strike check
      if (stepOut.firedAttack) {
        this.audio.playImpact(0.75);
        this.spawnParticles(stepOut.attackX, 0.6, stepOut.attackZ, 18, 0xef4444, 12, 1.1);
        if (
          checkCircleOverlap(
            p.x,
            p.z,
            activeVeh ? VEHICLE_SPECS[activeVeh.kind].radius : 0.7,
            stepOut.attackX,
            stepOut.attackZ,
            stepOut.attackRadius,
          )
        ) {
          this.applyPlayerDamage(stepOut.attackDamage);
        }
      }

      // Ground police ramming collision with player
      if (!wasKo && u.archetype !== 'drone') {
        const uRad = u.archetype === 'enforcer' ? 1.85 : 1.6;
        const pRad = activeVeh ? VEHICLE_SPECS[activeVeh.kind].radius : 0.65;
        if (checkCircleOverlap(u.x, u.z, uRad, p.x, p.z, pRad)) {
          const dx = p.x - u.x;
          const dz = p.z - u.z;
          const d = Math.hypot(dx, dz) || 0.01;
          const nx = dx / d;
          const nz = dz / d;
          const overlap = uRad + pRad - d;
          u.x -= nx * overlap * 0.6;
          u.z -= nz * overlap * 0.6;

          const playerSpeed = Math.hypot(p.vx, p.vz);
          const unitSpeed = Math.hypot(u.vx, u.vz);

          if (activeVeh && playerSpeed > unitSpeed + 4) {
            // Player slammed the police unit!
            this.damagePoliceUnit(u, playerSpeed * 1.9, nx * 16, nz * 16);
            activeVeh.hull = Math.max(0, activeVeh.hull - 8);
          } else {
            // Police hit player
            if (activeVeh) {
              activeVeh.vx += nx * 10;
              activeVeh.vz += nz * 10;
              activeVeh.hull = Math.max(0, activeVeh.hull - (u.archetype === 'enforcer' ? 18 : 10));
            } else {
              this.applyPlayerDamage(u.archetype === 'enforcer' ? 18 : 12);
            }
            u.vx = -nx * 7;
            u.vz = -nz * 7;
            this.trauma = Math.min(1, this.trauma + 0.45);
            this.audio.playImpact(0.8);
          }
        }
      }

      if (wasKo && u.koTimer <= 0) {
        // Remove finished KO unit
        const vis = this.policeVisuals.get(u.id);
        if (vis) this.scene.remove(vis.group);
        this.policeVisuals.delete(u.id);
        const tel = this.policeTelegraphs.get(u.id);
        if (tel) this.scene.remove(tel);
        this.policeTelegraphs.delete(u.id);
        this.police.splice(i, 1);
      }
    }
  }

  private spawnPoliceUnit(archetype: PoliceArchetype, x: number, z: number): void {
    const id = `pol_${++this.policeIdCounter}`;
    const maxHp = archetype === 'enforcer' ? 95 : archetype === 'drone' ? 40 : 60;
    const unit: PoliceUnitState = {
      id,
      archetype,
      x,
      y: archetype === 'drone' ? 8.5 : 0,
      z,
      vx: 0,
      vz: 0,
      angle: 0,
      hp: maxHp,
      maxHp,
      hitFlash: 0,
      windupTimer: 0,
      cooldownTimer: 1.2,
      telegraphX: x,
      telegraphZ: z,
      telegraphActive: false,
      koTimer: 0,
      orbitPhase: Math.random() * Math.PI * 2,
    };
    this.police.push(unit);

    if (archetype === 'drone') {
      const vis = createDroneVisual();
      vis.group.position.set(x, 8.5, z);
      this.scene.add(vis.group);
      this.policeVisuals.set(id, vis);

      const ringGeo = new THREE.RingGeometry(3.6, 4.6, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
        }),
      );
      ring.visible = false;
      this.scene.add(ring);
      this.policeTelegraphs.set(id, ring);
    } else {
      const vis = createVehicleVisual(
        archetype === 'enforcer' ? 'enforcer_suv' : 'police_cruiser',
        this.textures.contactShadow,
      );
      vis.group.position.set(x, 0, z);
      this.scene.add(vis.group);
      this.policeVisuals.set(id, vis);
    }
  }

  private damagePoliceUnit(
    u: PoliceUnitState,
    dmg: number,
    knockX: number,
    knockZ: number,
  ): void {
    u.hp -= dmg;
    u.hitFlash = 0.08;
    u.vx += knockX;
    u.vz += knockZ;
    this.hitstopTimer = 0.045;
    this.trauma = Math.min(1, this.trauma + 0.5);
    this.audio.playImpact(0.9);
    this.spawnParticles(u.x, u.y + 1, u.z, 16, 0xf59e0b, 11, 1.0);

    if (u.hp <= 0) {
      u.koTimer = 0.45; // 0.45s KO topple before despawn
      this.cash += 800;
      this.stuntScore += 500;
      this.reputationPoints += 50;
      if (this.missionIndex === 4) {
        this.missionTakedowns++;
      }
      this.showBanner('Unit Disabled! +ETB 800');
      this.spawnParticles(u.x, u.y + 1, u.z, 24, 0xef4444, 15, 1.4);
    }
  }

  private applyPlayerDamage(amount: number): void {
    if (this.phase !== 'playing') return;
    this.hp = Math.max(0, this.hp - amount);
    this.damageFlash = 1.0;
    this.trauma = Math.min(1, this.trauma + 0.55);
    this.audio.playImpact(0.7);
    if (this.hp <= 0) {
      this.outcome = 'busted';
      this.audio.setPaused(true);
      this.audio.playBustedSting();
      this.setPhase('gameover');
      this.emitHud();
    }
  }

  private stepMissionLogic(dt: number): void {
    if (this.contractsCompleted >= CONTRACT_MISSIONS.length) return;
    const mission = CONTRACT_MISSIONS[this.missionIndex];
    this.missionTimer = Math.max(0, this.missionTimer - dt);
    if (this.missionTimer <= 0) {
      // Reset current contract attempt gracefully with a fresh timer
      this.missionTimer = mission.timeLimit;
      this.missionStep = 0;
      this.missionCollected = 0;
      this.missionMinibusStops = 0;
      this.missionTakedowns = 0;
      this.showBanner(`Contract Timeout — Retrying ${mission.title}`);
      this.updateBeaconVisual();
      return;
    }

    const p = this.getPlayerPosition();
    const readyForFinalBeacon =
      (!mission.requiredCollectibles ||
        this.missionCollected >= mission.requiredCollectibles) &&
      (!mission.requiredMinibusStops ||
        this.missionMinibusStops >= mission.requiredMinibusStops) &&
      (!mission.requiredTakedowns || this.missionTakedowns >= mission.requiredTakedowns);

    if (readyForFinalBeacon) {
      const target = mission.checkpoints[this.missionStep];
      if (target && checkCircleOverlap(p.x, p.z, 4.5, target.x, target.z, 2.5)) {
        this.missionStep++;
        this.audio.playPickup('vault');
        if (this.missionStep >= mission.checkpoints.length) {
          // Contract Completed!
          this.cash += mission.reward;
          this.reputationPoints += 250;
          this.contractsCompleted++;
          this.audio.playMissionFanfare();
          this.spawnParticles(p.x, 1.5, p.z, 26, 0xfacc15, 14, 1.2);

          if (this.contractsCompleted >= CONTRACT_MISSIONS.length) {
            this.outcome = 'victory';
            this.audio.setPaused(true);
            this.setPhase('gameover');
            this.emitHud();
            return;
          } else {
            this.missionIndex++;
            this.missionStep = 0;
            this.missionCollected = 0;
            this.missionMinibusStops = 0;
            this.missionTakedowns = 0;
            const nextM = CONTRACT_MISSIONS[this.missionIndex];
            this.missionTimer = nextM.timeLimit;
            this.showBanner(`${mission.title} Clear! +ETB ${mission.reward.toLocaleString()}`);
          }
        } else {
          this.showBanner(`Checkpoint Clear! Next: ${mission.checkpoints[this.missionStep].label}`);
        }
        this.updateBeaconVisual();
      }
    }
  }

  private stepHustle(dt: number): void {
    const p = this.getPlayerPosition();
    const activeVeh = this.activeVehicleId
      ? this.vehicles.find((v) => v.id === this.activeVehicleId)
      : null;

    const ev = stepHustleSimulation(
      this.hustleState,
      this.hustleZones,
      p.x,
      p.z,
      activeVeh ? activeVeh.kind : null,
      dt,
    );

    if (ev.pickedUp) {
      this.audio.playPickup('cash');
      this.spawnParticles(ev.pickedUp.zone.x, 1.0, ev.pickedUp.zone.z, 18, 0x22c55e, 10, 1.0);
      this.showBanner(`Hustle Fare: ${ev.pickedUp.passengerName} → Merkato!`);
      this.emitHud();
    } else if (ev.delivered) {
      this.cash += ev.delivered.totalReward;
      this.reputationPoints += 80;
      this.audio.playMissionFanfare();
      this.rebuildMapsWaypoints([]);
      this.spawnParticles(p.x, 1.4, p.z, 28, 0x22c55e, 14, 1.25);
      const dropTitle = ev.delivered.label ? `${ev.delivered.label} Reached!` : 'Merkato Drop-Off!';
      this.showBanner(`${dropTitle} +ETB ${ev.delivered.totalReward.toLocaleString()}`);
      this.emitHud();
    } else if (ev.timedOut) {
      this.audio.playImpact(0.45);
      this.rebuildMapsWaypoints([]);
      this.showBanner('Hustle Timed Out — Pick up a new fare!');
      this.emitHud();
    } else if (ev.needsTaxiHint) {
      this.showBanner('Drive a Lada Taxi or Bajaj to pick up Hustle fares!');
      this.emitHud();
    }
  }

  private updateBeaconVisual(): void {
    const m = CONTRACT_MISSIONS[this.missionIndex];
    if (!m) {
      this.beaconGroup.visible = false;
      return;
    }
    const readyForCp =
      (!m.requiredCollectibles || this.missionCollected >= m.requiredCollectibles) &&
      (!m.requiredMinibusStops || this.missionMinibusStops >= m.requiredMinibusStops) &&
      (!m.requiredTakedowns || this.missionTakedowns >= m.requiredTakedowns);
    if (!readyForCp) {
      this.beaconGroup.visible = false;
      return;
    }
    const cp = m.checkpoints[this.missionStep] ?? m.checkpoints[0];
    this.beaconGroup.visible = true;
    this.beaconGroup.position.set(cp.x, 0, cp.z);
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _pos.set(0, -50, 0);
        _scale.set(0, 0, 0);
        _mat4.compose(_pos, _quat, _scale);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.1, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      const s = p.size * t;
      _pos.set(p.x, p.y, p.z);
      _quat.identity();
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(p.color));
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateVisuals(dt: number): void {
    // Vehicles
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const vis = this.vehicleVisuals.get(v.id);
      if (!vis) continue;
      vis.group.position.set(v.x, v.y, v.z);
      vis.group.rotation.y = v.angle;
      // Pitch slightly when airborne
      vis.group.rotation.x = v.airborne ? THREE.MathUtils.clamp(v.vy * 0.03, -0.3, 0.3) : 0;

      // Spin wheels proportionally to speed
      for (let w = 0; w < vis.wheels.length; w++) {
        vis.wheels[w].rotation.x -= v.speed * dt * 1.4;
      }
    }

    // Addis Light Rail Tram Shuttle
    if (this.lightRailGroup) {
      this.lightRailGroup.position.set(this.lightRailState.x, 0.25, LIGHT_RAIL_Z);
    }

    // Player character on foot
    if (this.activeVehicleId) {
      this.playerVisual.group.visible = false;
    } else {
      this.playerVisual.group.visible = true;
      this.playerVisual.group.position.set(this.foot.x, this.foot.y, this.foot.z);
      this.playerVisual.group.rotation.y = this.foot.angle;
      const swing = Math.sin(this.foot.walkCycle) * 0.65;
      const moving = Math.hypot(this.foot.vx, this.foot.vz) > 0.6;
      this.playerVisual.leftLeg.rotation.x = moving ? swing : 0;
      this.playerVisual.rightLeg.rotation.x = moving ? -swing : 0;
      this.playerVisual.leftArm.rotation.x = moving ? -swing * 0.7 : 0;
      this.playerVisual.rightArm.rotation.x =
        this.foot.attackTimer > 0 ? -1.4 : moving ? swing * 0.7 : 0;
    }

    // Sidewalk Pedestrian NPCs
    for (let i = 0; i < this.pedestrians.length; i++) {
      const ped = this.pedestrians[i];
      const vis = this.pedestrianVisuals.get(ped.id);
      if (!vis) continue;
      vis.group.position.set(ped.x, 0, ped.z);
      vis.group.rotation.y = ped.angle;
      const swing = Math.sin(ped.walkCycle) * 0.55;
      vis.leftLeg.rotation.x = swing;
      vis.rightLeg.rotation.x = -swing;
      vis.leftArm.rotation.x = -swing * 0.65;
      vis.rightArm.rotation.x = swing * 0.65;
    }

    // Police & Drone visuals + flashing sirens
    const flashOn = Math.floor(this.elapsed * 8) % 2 === 0;
    for (let i = 0; i < this.police.length; i++) {
      const u = this.police[i];
      const vis = this.policeVisuals.get(u.id);
      if (!vis) continue;

      if (u.archetype === 'drone') {
        const dv = vis as DroneVisualRefs;
        dv.group.position.set(u.x, u.y, u.z);
        dv.group.rotation.y = u.angle;
        if (u.koTimer > 0) {
          dv.group.rotation.z += dt * 10;
          dv.group.position.y = Math.max(0.5, u.y - (0.45 - u.koTimer) * 14);
        }
        dv.rotors.forEach((r) => {
          r.rotation.y += dt * 24;
        });
        dv.coreMat.emissiveIntensity = u.telegraphActive ? 3.5 : 1.5;

        const tel = this.policeTelegraphs.get(u.id);
        if (tel) {
          tel.visible = u.telegraphActive && u.koTimer <= 0;
          if (tel.visible) {
            tel.position.set(u.telegraphX, 0.14, u.telegraphZ);
            const pulse = 0.85 + Math.sin(this.elapsed * 22) * 0.15;
            tel.scale.set(pulse, 1, pulse);
          }
        }
      } else {
        const vv = vis as VehicleVisualRefs;
        vv.group.position.set(u.x, u.koTimer > 0 ? (0.45 - u.koTimer) * 2.5 : 0, u.z);
        vv.group.rotation.y = u.angle;
        vv.group.rotation.z = u.koTimer > 0 ? (0.45 - u.koTimer) * 2.2 : 0;
        vv.wheels.forEach((w) => {
          w.rotation.x -= Math.hypot(u.vx, u.vz) * dt * 1.4;
        });
        if (vv.sirenRed && vv.sirenBlue) {
          vv.sirenRed.emissiveIntensity = flashOn ? 2.8 : 0.2;
          vv.sirenBlue.emissiveIntensity = flashOn ? 0.2 : 2.8;
        }
        if (vv.strobeAmber) {
          vv.strobeAmber.emissiveIntensity = u.windupTimer > 0 ? 4.2 : 1.2;
        }
      }
    }

    // Pickups gentle bob & spin
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i];
      const mesh = this.pickupMeshes.get(p.id);
      if (!mesh) continue;
      const shouldShow =
        !p.collected && (p.missionIndex === undefined || this.missionIndex === p.missionIndex);
      mesh.visible = shouldShow;
      if (shouldShow) {
        mesh.rotation.y = this.elapsed * 2.1 + i;
        mesh.position.y = Math.sin(this.elapsed * 3.0 + i) * 0.18;
      }
    }

    // Beacon animation
    if (this.beaconGroup.visible) {
      const s = 1 + Math.sin(this.elapsed * 4.5) * 0.1;
      this.beaconRing.scale.set(s, 1, s);
      this.beaconBeam.rotation.y = this.elapsed * 1.2;
    }

    // Hustle Green Pickup Zones, Waiting Passengers, Merkato Drop-off & 3D Arrow
    const isDelivering = this.hustleState.phase === 'delivering';
    const isMapsRoute = this.hustleState.phase === 'maps_route' && Boolean(this.hustleState.syncedRoute);
    this.hustleZones.forEach((hz, idx) => {
      const vis = this.hustleZoneVisuals.get(hz.id);
      if (!vis) return;
      const visible = !isDelivering && !isMapsRoute && hz.cooldownTimer <= 0;
      vis.group.visible = visible;
      if (visible) {
        const pulse = 1 + Math.sin(this.elapsed * 5 + idx) * 0.12;
        vis.ring.scale.set(pulse, 1, pulse);
        vis.beam.rotation.y = this.elapsed * 1.4;
        vis.passenger.rightArm.rotation.x = -2.2 + Math.sin(this.elapsed * 8 + idx) * 0.45;
      }
    });

    const p = this.getPlayerPosition();
    const activeVeh = this.activeVehicleId
      ? this.vehicles.find((v) => v.id === this.activeVehicleId)
      : null;

    // Minibus Weyala Stops animation
    const drivingMinibus = activeVeh?.kind === 'minibus';
    const showMinibusStops = drivingMinibus || this.missionIndex === 2;
    const activeStop = MINIBUS_STOPS[this.weyalaState.stopIndex] ?? MINIBUS_STOPS[0];
    this.minibusStopVisuals.forEach((vis, stopId) => {
      vis.group.visible = showMinibusStops;
      if (showMinibusStops) {
        const isCurrent = stopId === activeStop.id;
        const pulse = isCurrent ? 1 + Math.sin(this.elapsed * 5.5) * 0.14 : 0.72;
        vis.ring.scale.set(pulse, 1, pulse);
        vis.beam.visible = isCurrent;
        if (isCurrent) {
          vis.beam.rotation.y = this.elapsed * 1.5;
        }
      }
    });

    const merkatoScale = isDelivering ? 1 + Math.sin(this.elapsed * 6) * 0.14 : 0.85;
    this.merkatoDropRing.scale.set(merkatoScale, 1, merkatoScale);
    (this.merkatoDropRing.material as THREE.MeshBasicMaterial).opacity = isDelivering ? 0.95 : 0.32;
    this.merkatoDropBeam.visible = isDelivering;
    if (isDelivering) {
      this.merkatoDropBeam.rotation.y = this.elapsed * 1.6;
    }

    if (isMapsRoute && this.hustleState.syncedRoute) {
      this.mapsTargetGroup.visible = true;
      const mScale = 1 + Math.sin(this.elapsed * 6) * 0.14;
      this.mapsTargetRing.scale.set(mScale, 1, mScale);
      this.mapsTargetBeam.rotation.y = this.elapsed * 1.6;
      this.mapsWaypointGroup.children.forEach((child, idx) => {
        child.position.y = 0.72 + Math.sin(this.elapsed * 4 + idx * 0.6) * 0.16;
        child.rotation.y = this.elapsed * 2.2 + idx;
      });
    } else {
      this.mapsTargetGroup.visible = false;
    }

    const nearestPickup =
      isDelivering || isMapsRoute
        ? null
        : findNearestAvailableHustleZone(p.x, p.z, this.hustleZones);
    const arrowTarget = isMapsRoute && this.hustleState.syncedRoute
      ? { x: this.hustleState.syncedRoute.targetX, z: this.hustleState.syncedRoute.targetZ }
      : isDelivering
        ? MERKATO_DROPOFF
        : drivingMinibus
          ? activeStop
          : nearestPickup;
    if (this.phase === 'playing' && arrowTarget) {
      this.hustleArrowGroup.visible = true;
      const bob = Math.sin(this.elapsed * 5.2) * 0.1;
      this.hustleArrowGroup.position.set(p.x, p.y + (activeVeh ? 2.45 : 2.35) + bob, p.z);
      this.hustleArrowGroup.rotation.y = Math.atan2(-(arrowTarget.x - p.x), -(arrowTarget.z - p.z));
    } else {
      this.hustleArrowGroup.visible = false;
    }

    // Keep shadow frustum centered near player
    if (!this.isSoftwareGl) {
      this.sunLight.position.set(p.x + 55, 85, p.z + 45);
      this.sunLight.target.position.set(p.x, 0, p.z);
    }
  }

  private updateCamera(dt: number): void {
    const p = this.getPlayerPosition();
    const activeVeh = this.activeVehicleId
      ? this.vehicles.find((v) => v.id === this.activeVehicleId)
      : null;

    const distBack = activeVeh ? 10.6 + Math.min(3.5, activeVeh.speed * 0.08) : 7.5;
    const heightUp = activeVeh ? 5.1 : 3.8;
    const lookAhead = activeVeh ? 7.5 : 3.2;

    const { fx, fz } = forwardFromAngle(this.camYaw);
    _camDesired.set(p.x - fx * distBack, p.y + heightUp, p.z - fz * distBack);
    _camLook.set(p.x + fx * lookAhead, p.y + 1.5, p.z + fz * lookAhead);

    const smoothPos = 1 - Math.exp(-8.5 * dt);
    const smoothLook = 1 - Math.exp(-12 * dt);
    this.camPos.lerp(_camDesired, smoothPos);
    this.camTarget.lerp(_camLook, smoothLook);

    // Trauma shake
    const shake = this.trauma * this.trauma * 0.55;
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake,
      this.camPos.y + (Math.random() - 0.5) * shake,
      this.camPos.z + (Math.random() - 0.5) * shake,
    );
    this.camera.lookAt(this.camTarget);

    // Dynamic FOV kick with vehicle speed + portrait framing boost for mobile (Pixel 9a)
    const portraitBoost = this.camera.aspect < 0.85 ? 16 : 0;
    const targetFov =
      (activeVeh ? 60 + Math.min(14, activeVeh.speed * 0.34) : 58) + portraitBoost;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    }
  }

  private showBanner(msg: string): void {
    this.bannerText = msg;
    this.bannerTimer = 3.2;
  }

  private emitHud(): void {
    const p = this.getPlayerPosition();
    const activeVeh = this.activeVehicleId
      ? this.vehicles.find((v) => v.id === this.activeVehicleId)
      : null;
    const district = getDistrictAt(p.x, p.z);
    const mission = CONTRACT_MISSIONS[this.missionIndex];

    let missionObjective = 'Explore Addis Ababa in Free Roam';
    if (mission) {
      if (mission.requiredCollectibles && this.missionCollected < mission.requiredCollectibles) {
        missionObjective = `Recover Red Gold Crates (${this.missionCollected}/${mission.requiredCollectibles})`;
      } else if (
        mission.requiredMinibusStops &&
        this.missionMinibusStops < mission.requiredMinibusStops
      ) {
        missionObjective = `Board Weyala Stops (${this.missionMinibusStops}/${mission.requiredMinibusStops})`;
      } else if (mission.requiredTakedowns && this.missionTakedowns < mission.requiredTakedowns) {
        missionObjective = `Disable Pursuit Units (${this.missionTakedowns}/${mission.requiredTakedowns})`;
      } else {
        const cp = mission.checkpoints[this.missionStep] ?? mission.checkpoints[0];
        missionObjective = `Reach ${cp.label}`;
      }
    }

    let nearbyVehiclePrompt: string | null = null;
    if (!activeVeh) {
      const near = this.findNearestVehicle(p.x, p.z, 6.0);
      if (near) {
        nearbyVehiclePrompt = `Tap Enter Car (or F) · ${VEHICLE_SPECS[near.kind].name}`;
      }
    }

    const blips: MinimapBlip[] = [];
    this.police.forEach((u) => {
      if (u.koTimer <= 0) blips.push({ x: u.x, z: u.z, kind: 'police' });
    });
    GARAGE_ZONES.forEach((gz) => {
      blips.push({ x: gz.x, z: gz.z, kind: 'garage' });
    });
    blips.push({ x: this.lightRailState.x, z: LIGHT_RAIL_Z, kind: 'light_rail' });

    const drivingMinibus = activeVeh?.kind === 'minibus';
    if (drivingMinibus || this.missionIndex === 2) {
      MINIBUS_STOPS.forEach((ms) => {
        blips.push({ x: ms.x, z: ms.z, kind: 'minibus_stop' });
      });
    }

    if (mission) {
      const ready =
        (!mission.requiredCollectibles ||
          this.missionCollected >= mission.requiredCollectibles) &&
        (!mission.requiredMinibusStops ||
          this.missionMinibusStops >= mission.requiredMinibusStops) &&
        (!mission.requiredTakedowns || this.missionTakedowns >= mission.requiredTakedowns);
      if (ready) {
        const cp = mission.checkpoints[this.missionStep] ?? mission.checkpoints[0];
        blips.push({ x: cp.x, z: cp.z, kind: 'mission' });
      }
    }
    this.pickups.forEach((item) => {
      if (
        !item.collected &&
        (item.missionIndex === undefined || this.missionIndex === item.missionIndex)
      ) {
        blips.push({ x: item.x, z: item.z, kind: 'pickup' });
      }
    });
    const isDelivering = this.hustleState.phase === 'delivering';
    const isMapsRoute = this.hustleState.phase === 'maps_route' && Boolean(this.hustleState.syncedRoute);
    if (isMapsRoute && this.hustleState.syncedRoute) {
      blips.push({
        x: this.hustleState.syncedRoute.targetX,
        z: this.hustleState.syncedRoute.targetZ,
        kind: 'maps_target',
      });
    } else if (isDelivering) {
      blips.push({ x: MERKATO_DROPOFF.x, z: MERKATO_DROPOFF.z, kind: 'hustle_dropoff' });
    } else {
      this.hustleZones.forEach((hz) => {
        if (hz.cooldownTimer <= 0) {
          blips.push({ x: hz.x, z: hz.z, kind: 'hustle_pickup' });
        }
      });
    }

    const nearestZone =
      isDelivering || isMapsRoute
        ? null
        : findNearestAvailableHustleZone(p.x, p.z, this.hustleZones);
    const hustleTarget = isMapsRoute && this.hustleState.syncedRoute
      ? { x: this.hustleState.syncedRoute.targetX, z: this.hustleState.syncedRoute.targetZ }
      : isDelivering
        ? MERKATO_DROPOFF
        : nearestZone;
    const hTx = hustleTarget ? hustleTarget.x : MERKATO_DROPOFF.x;
    const hTz = hustleTarget ? hustleTarget.z : MERKATO_DROPOFF.z;
    const hDist = Math.round(Math.hypot(hTx - p.x, hTz - p.z));
    const hArrowDeg = computeDirectionalBearingDeg(p.x, p.z, this.camYaw, hTx, hTz);

    const nextStop = MINIBUS_STOPS[this.weyalaState.stopIndex] ?? MINIBUS_STOPS[0];
    const weyalaDistance = Math.round(Math.hypot(nextStop.x - p.x, nextStop.z - p.z));
    const weyalaArrowDeg = computeDirectionalBearingDeg(
      p.x,
      p.z,
      this.camYaw,
      nextStop.x,
      nextStop.z,
    );
    const gps = worldToLatLng(p.x, p.z);

    this.onHudUpdate({
      phase: this.phase,
      outcome: this.outcome,
      districtName: district.name,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      vehicleHull: activeVeh ? Math.round(activeVeh.hull) : 0,
      vehicleHullMax: activeVeh ? activeVeh.hullMax : 100,
      inVehicle: Boolean(activeVeh),
      vehicleName: activeVeh ? VEHICLE_SPECS[activeVeh.kind].name : 'On Foot',
      camouflageActive: isTransitCamoVehicle(activeVeh?.kind),
      speedKmh: activeVeh ? Math.round(activeVeh.speed * 3.6) : 0,
      nitro: activeVeh ? Math.round(activeVeh.nitro) : 0,
      cash: Math.round(this.cash),
      stuntScore: Math.round(this.stuntScore),
      reputationPoints: this.reputationPoints,
      reputationTitle: getReputationRank(this.reputationPoints),
      wantedStars: heatToStars(this.wantedHeat),
      wantedHeat: Math.round(this.wantedHeat),
      missionIndex: this.missionIndex,
      missionTitle: mission ? mission.title : 'Addis Free Roam',
      missionTag: mission ? mission.pillarLabel : 'Free Roam',
      missionObjective,
      missionTimer: mission ? Math.ceil(this.missionTimer) : null,
      missionProgress: mission ? this.missionStep : 0,
      missionTotal: mission ? mission.checkpoints.length : 0,
      contractsCompleted: this.contractsCompleted,
      totalContracts: CONTRACT_MISSIONS.length,
      peakStars: this.peakStars,
      nearbyVehiclePrompt,
      bannerText: this.bannerText,
      radioName: this.audio.getStationName(),
      radioEnabled: this.audio.radioEnabled,
      muted: this.audio.muted,
      playerX: p.x,
      playerZ: p.z,
      playerAngle: p.angle,
      gpsLat: gps.lat,
      gpsLng: gps.lng,
      blips,
      mapsRoutePath:
        isMapsRoute && this.hustleState.syncedRoute
          ? this.hustleState.syncedRoute.waypoints
          : [],
      lightRailX: this.lightRailState.x,
      weyalaActive: drivingMinibus,
      weyalaPassengers: this.weyalaState.passengers,
      weyalaStopsDone: this.weyalaState.stopsCompleted,
      weyalaNextStop: nextStop.label,
      weyalaDistance,
      weyalaArrowDeg,
      damageFlash: this.damageFlash,
      hustle: {
        active: isDelivering || isMapsRoute,
        eligibleVehicle: isHustleVehicle(activeVeh ? activeVeh.kind : null),
        phase: this.hustleState.phase,
        targetLabel: isMapsRoute && this.hustleState.syncedRoute
          ? this.hustleState.syncedRoute.label
          : isDelivering
            ? MERKATO_DROPOFF.label
            : nearestZone
              ? nearestZone.label
              : 'Green Pickup Zone',
        distanceMeters: hDist,
        arrowDeg: hArrowDeg,
        timeLeft: isDelivering || isMapsRoute ? Math.ceil(this.hustleState.timeLeft) : null,
        reward: isMapsRoute && this.hustleState.syncedRoute
          ? this.hustleState.syncedRoute.rewardEtb
          : isDelivering
            ? this.hustleState.activeReward
            : nearestZone
              ? nearestZone.reward
              : 1400,
        hustlesCompleted: this.hustleState.hustlesCompleted,
        passengerName: this.hustleState.passengerName,
        isMapsSynced: isMapsRoute,
        realDistanceMeters:
          isMapsRoute && this.hustleState.syncedRoute
            ? this.hustleState.syncedRoute.realDistanceMeters
            : null,
        realDurationMinutes:
          isMapsRoute && this.hustleState.syncedRoute
            ? Math.max(1, Math.round(this.hustleState.syncedRoute.realDurationMillis / 60000))
            : null,
      },
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    this.resizeObserver?.disconnect();
    this.audio.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
