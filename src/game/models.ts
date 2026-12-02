import * as THREE from 'three';
import { VehicleKind } from './types';

export interface VehicleVisualRefs {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  bodyMeshes: THREE.Mesh[];
  sirenRed?: THREE.MeshStandardMaterial;
  sirenBlue?: THREE.MeshStandardMaterial;
  strobeAmber?: THREE.MeshStandardMaterial;
}

export interface PlayerVisualRefs {
  group: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  torso: THREE.Object3D;
}

export interface DroneVisualRefs {
  group: THREE.Group;
  rotors: THREE.Object3D[];
  coreMat: THREE.MeshStandardMaterial;
}

function addContactShadow(
  parent: THREE.Group,
  shadowTex: THREE.Texture,
  w: number,
  l: number,
): void {
  const geo = new THREE.PlaneGeometry(w, l);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  parent.add(mesh);
}

function createWheel(radius: number, width: number, tireMat: THREE.Material, rimMat: THREE.Material): THREE.Group {
  const wg = new THREE.Group();
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wg.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.03, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wg.add(rim);
  return wg;
}

export function createVehicleVisual(
  kind: VehicleKind,
  shadowTex: THREE.Texture,
  paintOverride?: number,
): VehicleVisualRefs {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const bodyMeshes: THREE.Mesh[] = [];

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1b1c20,
    roughness: 0.88,
    metalness: 0.08,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d8de,
    roughness: 0.25,
    metalness: 0.85,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x182530,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.9,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffe484,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 1.3,
    roughness: 0.25,
  });

  let sirenRed: THREE.MeshStandardMaterial | undefined;
  let sirenBlue: THREE.MeshStandardMaterial | undefined;
  let strobeAmber: THREE.MeshStandardMaterial | undefined;

  if (kind === 'bajaj') {
    // Classic Addis Ababa Sky-Blue & Yellow Three-Wheeler Bajaj
    addContactShadow(group, shadowTex, 2.1, 3.0);
    const blueMat = new THREE.MeshPhysicalMaterial({
      color: paintOverride ?? 0x0ea5e9,
      roughness: 0.32,
      metalness: 0.25,
      clearcoat: 0.75,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.78,
      metalness: 0.05,
    });

    // Rear passenger tub
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.75, 1.45), blueMat);
    tub.position.set(0, 0.62, 0.35);
    tub.castShadow = true;
    group.add(tub);
    bodyMeshes.push(tub);

    // Front fairing nose (pointing -Z)
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.78, 0.88), blueMat);
    nose.position.set(0, 0.64, -0.78);
    nose.castShadow = true;
    group.add(nose);
    bodyMeshes.push(nose);

    // Windshield frame
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.58, 0.08), glassMat);
    windshield.position.set(0, 1.24, -0.72);
    windshield.rotation.x = -0.22;
    group.add(windshield);

    // Yellow canvas roof canopy + support pillars
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 2.05), canopyMat);
    roof.position.set(0, 1.62, 0.12);
    roof.castShadow = true;
    group.add(roof);

    const pillarGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.68, 8);
    [
      [-0.62, 1.28, 0.96],
      [0.62, 1.28, 0.96],
      [-0.56, 1.28, -0.58],
      [0.56, 1.28, -0.58],
    ].forEach(([px, py, pz]) => {
      const p = new THREE.Mesh(pillarGeo, chromeMat);
      p.position.set(px, py, pz);
      group.add(p);
    });

    // Single round central headlight
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12), headlightMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.72, -1.23);
    group.add(lamp);

    // 3 Wheels (1 front + 2 rear)
    const fw = createWheel(0.28, 0.18, tireMat, rimMat);
    fw.position.set(0, 0.28, -0.92);
    group.add(fw);
    wheels.push(fw);

    [-0.68, 0.68].forEach((wx) => {
      const rw = createWheel(0.3, 0.2, tireMat, rimMat);
      rw.position.set(wx, 0.3, 0.65);
      group.add(rw);
      wheels.push(rw);
    });
  } else if (kind === 'abay_coupe') {
    // Sleek Crimson-Gold Ethiopian GT Coupe
    addContactShadow(group, shadowTex, 2.6, 4.7);
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: paintOverride ?? 0xb91c1c,
      roughness: 0.22,
      metalness: 0.45,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.25,
      metalness: 0.85,
    });

    // Lower chassis
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.56, 4.15), bodyMat);
    chassis.position.set(0, 0.54, 0);
    chassis.castShadow = true;
    group.add(chassis);
    bodyMeshes.push(chassis);

    // Sloped cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.48, 1.95), glassMat);
    cabin.position.set(0, 1.02, 0.18);
    cabin.castShadow = true;
    group.add(cabin);

    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.1, 1.5), bodyMat);
    roofCap.position.set(0, 1.26, 0.22);
    group.add(roofCap);
    bodyMeshes.push(roofCap);

    // Gold highland racing stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 4.18), goldMat);
    stripe.position.set(0, 0.83, 0);
    group.add(stripe);

    // Rear GT Spoiler
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.07, 0.32), goldMat);
    wing.position.set(0, 1.02, 1.88);
    group.add(wing);
    [-0.65, 0.65].forEach((sx) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.2), chromeMat);
      strut.position.set(sx, 0.9, 1.88);
      group.add(strut);
    });

    // Front splitter & twin headlights
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.12, 0.24), tireMat);
    splitter.position.set(0, 0.3, -2.05);
    group.add(splitter);

    [-0.68, 0.68].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.1), headlightMat);
      hl.position.set(lx, 0.58, -2.08);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.1), taillightMat);
      tl.position.set(lx, 0.62, 2.08);
      group.add(tl);
    });

    // 4 Sports Wheels
    [
      [-0.95, 0.36, -1.28],
      [0.95, 0.36, -1.28],
      [-0.95, 0.36, 1.32],
      [0.95, 0.36, 1.32],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.36, 0.26, tireMat, goldMat);
      w.position.set(wx, wy, wz);
      group.add(w);
      wheels.push(w);
    });
  } else if (kind === 'enforcer_suv') {
    // Heavy Armored Enforcer SUV
    addContactShadow(group, shadowTex, 2.8, 5.0);
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x262930,
      roughness: 0.62,
      metalness: 0.4,
    });
    strobeAmber = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.85, 4.45), armorMat);
    hull.position.set(0, 0.72, 0);
    hull.castShadow = true;
    group.add(hull);
    bodyMeshes.push(hull);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.68, 2.8), glassMat);
    upper.position.set(0, 1.44, 0.35);
    group.add(upper);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 2.7), armorMat);
    roof.position.set(0, 1.8, 0.35);
    group.add(roof);
    bodyMeshes.push(roof);

    // Heavy front bullbar
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.45, 0.28), chromeMat);
    bullbar.position.set(0, 0.62, -2.3);
    group.add(bullbar);

    // Roof amber strobe bar
    const strobe = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 0.26), strobeAmber);
    strobe.position.set(0, 1.94, -0.3);
    group.add(strobe);

    [-0.75, 0.75].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.1), headlightMat);
      hl.position.set(lx, 0.78, -2.23);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.1), taillightMat);
      tl.position.set(lx, 0.82, 2.23);
      group.add(tl);
    });

    [
      [-1.06, 0.44, -1.38],
      [1.06, 0.44, -1.38],
      [-1.06, 0.44, 1.4],
      [1.06, 0.44, 1.4],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.44, 0.32, tireMat, rimMat);
      w.position.set(wx, wy, wz);
      group.add(w);
      wheels.push(w);
    });
  } else if (kind === 'minibus') {
    // Classic Addis Ababa White Minibus / Higer Taxi Van
    addContactShadow(group, shadowTex, 2.6, 5.1);
    const whiteVanMat = new THREE.MeshPhysicalMaterial({
      color: paintOverride ?? 0xf8fafc,
      roughness: 0.34,
      metalness: 0.14,
      clearcoat: 0.7,
    });
    const stripeBlueMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.4,
    });
    const stripeGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.4,
    });

    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.85, 4.65), whiteVanMat);
    lowerHull.position.set(0, 0.72, 0);
    lowerHull.castShadow = true;
    group.add(lowerHull);
    bodyMeshes.push(lowerHull);

    const sideBand = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 4.68), stripeBlueMat);
    sideBand.position.set(0, 0.92, 0);
    group.add(sideBand);

    const trimBand = new THREE.Mesh(new THREE.BoxGeometry(2.01, 0.08, 4.68), stripeGoldMat);
    trimBand.position.set(0, 0.78, 0);
    group.add(trimBand);

    const windowCab = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.66, 4.18), glassMat);
    windowCab.position.set(0, 1.46, -0.04);
    group.add(windowCab);

    const roofShell = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.16, 4.45), whiteVanMat);
    roofShell.position.set(0, 1.84, 0.02);
    roofShell.castShadow = true;
    group.add(roofShell);
    bodyMeshes.push(roofShell);

    // Roof luggage rack
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.12, 2.2), chromeMat);
    rack.position.set(0, 1.98, 0.35);
    group.add(rack);

    [-0.68, 0.68].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headlightMat);
      hl.position.set(lx, 0.62, -2.34);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.08), taillightMat);
      tl.position.set(lx, 0.72, 2.34);
      group.add(tl);
    });

    [
      [-0.98, 0.38, -1.45],
      [0.98, 0.38, -1.45],
      [-0.98, 0.38, 1.45],
      [0.98, 0.38, 1.45],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.38, 0.25, tireMat, rimMat);
      w.position.set(wx, wy, wz);
      group.add(w);
      wheels.push(w);
    });
  } else if (kind === 'electric_suv') {
    // Modern Bole Electric SUV (BYD-inspired sleek EV crossover)
    addContactShadow(group, shadowTex, 2.7, 4.8);
    const evPaintMat = new THREE.MeshPhysicalMaterial({
      color: paintOverride ?? 0x0d9488,
      roughness: 0.18,
      metalness: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const ledBarMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.6,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.72, 4.35), evPaintMat);
    body.position.set(0, 0.66, 0);
    body.castShadow = true;
    group.add(body);
    bodyMeshes.push(body);

    const glassCabin = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.56, 2.55), glassMat);
    glassCabin.position.set(0, 1.28, 0.24);
    group.add(glassCabin);

    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.09, 2.3), evPaintMat);
    roofTrim.position.set(0, 1.58, 0.28);
    roofTrim.castShadow = true;
    group.add(roofTrim);
    bodyMeshes.push(roofTrim);

    // Signature full-width EV LED front & rear lightbars
    const frontLed = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.09, 0.08), ledBarMat);
    frontLed.position.set(0, 0.8, -2.18);
    group.add(frontLed);

    const rearLed = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.1, 0.08), taillightMat);
    rearLed.position.set(0, 0.86, 2.18);
    group.add(rearLed);

    [
      [-1.0, 0.41, -1.35],
      [1.0, 0.41, -1.35],
      [-1.0, 0.41, 1.35],
      [1.0, 0.41, 1.35],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.41, 0.28, tireMat, chromeMat);
      w.position.set(wx, wy, wz);
      group.add(w);
      wheels.push(w);
    });
  } else {
    // Classic Addis Blue & White Lada Taxi OR Federal Police Cruiser
    const isCop = kind === 'police_cruiser';
    addContactShadow(group, shadowTex, 2.5, 4.5);

    const primaryMat = new THREE.MeshPhysicalMaterial({
      color: isCop ? 0x161922 : (paintOverride ?? 0x1d6fa5),
      roughness: 0.34,
      metalness: 0.25,
      clearcoat: 0.8,
    });
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f4f0,
      roughness: 0.35,
      metalness: 0.15,
      clearcoat: 0.65,
    });

    // Lower body
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.62, 4.05), primaryMat);
    lower.position.set(0, 0.58, 0);
    lower.castShadow = true;
    group.add(lower);
    bodyMeshes.push(lower);

    // Classic Addis white hood/doors contrast
    if (isCop) {
      const doors = new THREE.Mesh(new THREE.BoxGeometry(1.89, 0.56, 1.65), whiteMat);
      doors.position.set(0, 0.58, 0.05);
      group.add(doors);
    } else {
      const hoodCap = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 1.15), whiteMat);
      hoodCap.position.set(0, 0.9, -1.35);
      group.add(hoodCap);
    }

    // Cabin & white roof (Addis taxi signature!)
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 2.05), glassMat);
    cabin.position.set(0, 1.12, 0.12);
    group.add(cabin);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.1, 1.98), whiteMat);
    roof.position.set(0, 1.4, 0.12);
    roof.castShadow = true;
    group.add(roof);

    if (isCop) {
      sirenRed = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 2.0,
      });
      sirenBlue = new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x3b82f6,
        emissiveIntensity: 0.4,
      });
      const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.26), sirenRed);
      redBar.position.set(-0.32, 1.52, 0.05);
      group.add(redBar);
      const blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.16, 0.26), sirenBlue);
      blueBar.position.set(0.32, 1.52, 0.05);
      group.add(blueBar);
    } else {
      const taxiSignMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.7,
      });
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.24), taxiSignMat);
      sign.position.set(0, 1.53, -0.15);
      group.add(sign);
    }

    // Chrome bumpers & lights
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.18), chromeMat);
    fBumper.position.set(0, 0.36, -2.06);
    group.add(fBumper);
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.18), chromeMat);
    rBumper.position.set(0, 0.36, 2.06);
    group.add(rBumper);

    [-0.65, 0.65].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headlightMat);
      hl.position.set(lx, 0.66, -2.03);
      group.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), taillightMat);
      tl.position.set(lx, 0.66, 2.03);
      group.add(tl);
    });

    [
      [-0.92, 0.35, -1.24],
      [0.92, 0.35, -1.24],
      [-0.92, 0.35, 1.24],
      [0.92, 0.35, 1.24],
    ].forEach(([wx, wy, wz]) => {
      const w = createWheel(0.35, 0.24, tireMat, rimMat);
      w.position.set(wx, wy, wz);
      group.add(w);
      wheels.push(w);
    });
  }

  return { group, wheels, bodyMeshes, sirenRed, sirenBlue, strobeAmber };
}

export function createPlayerCharacterVisual(shadowTex: THREE.Texture): PlayerVisualRefs {
  const group = new THREE.Group();
  addContactShadow(group, shadowTex, 1.15, 1.15);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.72 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.4,
    metalness: 0.3,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xebe8e1, roughness: 0.5 });

  const torso = new THREE.Group();
  torso.position.y = 1.05;
  group.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.32), jacketMat);
  chest.castShadow = true;
  torso.add(chest);

  const collarStripe = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.1, 0.34), accentMat);
  collarStripe.position.y = 0.22;
  torso.add(collarStripe);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  head.position.y = 0.54;
  head.castShadow = true;
  torso.add(head);

  const shades = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.08, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.15, metalness: 0.7 }),
  );
  shades.position.set(0, 0.56, -0.17);
  torso.add(shades);

  const armGeo = new THREE.BoxGeometry(0.16, 0.56, 0.16);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.37, 0.22, 0);
  const laMesh = new THREE.Mesh(armGeo, jacketMat);
  laMesh.position.y = -0.22;
  leftArm.add(laMesh);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.37, 0.22, 0);
  const raMesh = new THREE.Mesh(armGeo, jacketMat);
  raMesh.position.y = -0.22;
  rightArm.add(raMesh);
  torso.add(rightArm);

  const legGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.72, 0);
  const llMesh = new THREE.Mesh(legGeo, pantsMat);
  llMesh.position.y = -0.34;
  leftLeg.add(llMesh);
  const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.3), shoeMat);
  lShoe.position.set(0, -0.66, -0.04);
  leftLeg.add(lShoe);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.72, 0);
  const rlMesh = new THREE.Mesh(legGeo, pantsMat);
  rlMesh.position.y = -0.34;
  rightLeg.add(rlMesh);
  const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.3), shoeMat);
  rShoe.position.set(0, -0.66, -0.04);
  rightLeg.add(rShoe);
  group.add(rightLeg);

  return { group, leftArm, rightArm, leftLeg, rightLeg, torso };
}

export function createPedestrianVisual(
  shadowTex: THREE.Texture,
  shirtHex: number,
  pantsHex: number,
): PlayerVisualRefs {
  const group = new THREE.Group();
  addContactShadow(group, shadowTex, 0.95, 0.95);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0x72472b, roughness: 0.75 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.82 });

  const torso = new THREE.Group();
  torso.position.y = 0.98;
  group.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.28), shirtMat);
  chest.castShadow = true;
  torso.add(chest);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skinMat);
  head.position.y = 0.48;
  torso.add(head);

  const armGeo = new THREE.BoxGeometry(0.14, 0.5, 0.14);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.32, 0.2, 0);
  const laMesh = new THREE.Mesh(armGeo, shirtMat);
  laMesh.position.y = -0.2;
  leftArm.add(laMesh);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.32, 0.2, 0);
  const raMesh = new THREE.Mesh(armGeo, shirtMat);
  raMesh.position.y = -0.2;
  rightArm.add(raMesh);
  torso.add(rightArm);

  const legGeo = new THREE.BoxGeometry(0.17, 0.62, 0.18);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.13, 0.66, 0);
  const llMesh = new THREE.Mesh(legGeo, pantsMat);
  llMesh.position.y = -0.31;
  leftLeg.add(llMesh);
  group.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.13, 0.66, 0);
  const rlMesh = new THREE.Mesh(legGeo, pantsMat);
  rlMesh.position.y = -0.31;
  rightLeg.add(rlMesh);
  group.add(rightLeg);

  return { group, leftArm, rightArm, leftLeg, rightLeg, torso };
}

export function createDroneVisual(): DroneVisualRefs {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.75,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.3,
    metalness: 0.6,
    transparent: true,
    opacity: 0.75,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.5, 0.45, 12), hullMat);
  group.add(body);

  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), coreMat);
  eye.position.y = -0.18;
  group.add(eye);

  const rotors: THREE.Object3D[] = [];
  const angles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
  angles.forEach((a) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.1, 0.14), hullMat);
    arm.rotation.y = a;
    arm.position.set(Math.cos(a) * 0.6, 0.1, -Math.sin(a) * 0.6);
    group.add(arm);

    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 12), rotorMat);
    rotor.position.set(Math.cos(a) * 1.15, 0.2, -Math.sin(a) * 1.15);
    group.add(rotor);
    rotors.push(rotor);
  });

  return { group, rotors, coreMat };
}

export function createMeskelMonument(): THREE.Group {
  const monument = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd6b58c,
    roughness: 0.78,
    metalness: 0.05,
  });
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: 0x5c4a3c,
    roughness: 0.85,
    metalness: 0.05,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.25,
    metalness: 0.85,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
  });
  const greenBandMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 });
  const redBandMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });

  // Central roundabout plinth
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.8, 0.55, 24), darkStoneMat);
  base1.position.y = 0.275;
  base1.receiveShadow = true;
  monument.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 0.65, 24), stoneMat);
  base2.position.y = 0.85;
  base2.receiveShadow = true;
  monument.add(base2);

  // Twin Addis ceremonial obelisk pillars forming a grand portal arch
  [-2.6, 2.6].forEach((px) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 12.5, 1.4), stoneMat);
    col.position.set(px, 7.2, 0);
    col.castShadow = true;
    monument.add(col);
  });

  // Tricolor ceremonial lintel beam
  const beamGreen = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.55, 1.65), greenBandMat);
  beamGreen.position.set(0, 13.7, 0);
  monument.add(beamGreen);

  const beamGold = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.55, 1.65), goldMat);
  beamGold.position.set(0, 13.15, 0);
  monument.add(beamGold);

  const beamRed = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.55, 1.65), redBandMat);
  beamRed.position.set(0, 12.6, 0);
  monument.add(beamRed);

  // Sunburst Star Crown on top
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), goldMat);
  crown.position.set(0, 15.6, 0);
  crown.castShadow = true;
  monument.add(crown);

  return monument;
}

export function createLightRailVisual(): THREE.Group {
  const train = new THREE.Group();

  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.28,
    metalness: 0.15,
    clearcoat: 0.85,
  });
  const greenMat = new THREE.MeshPhysicalMaterial({
    color: 0x15803d,
    roughness: 0.3,
    metalness: 0.25,
    clearcoat: 0.75,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.35,
    metalness: 0.4,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.6,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfde047,
    emissiveIntensity: 1.8,
  });

  // Two articulated cars oriented along X axis (-X .. +X)
  [-4.4, 4.4].forEach((cx) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.85, 2.35), whiteMat);
    body.position.set(cx, 1.38, 0);
    body.castShadow = true;
    train.add(body);

    const greenBand = new THREE.Mesh(new THREE.BoxGeometry(7.84, 0.52, 2.38), greenMat);
    greenBand.position.set(cx, 0.76, 0);
    train.add(greenBand);

    const goldStripe = new THREE.Mesh(new THREE.BoxGeometry(7.86, 0.14, 2.4), goldMat);
    goldStripe.position.set(cx, 1.06, 0);
    train.add(goldStripe);

    const windowStrip = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.65, 2.38), glassMat);
    windowStrip.position.set(cx, 1.62, 0);
    train.add(windowStrip);

    const roofPod = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 1.5), darkMetal);
    roofPod.position.set(cx, 2.42, 0);
    train.add(roofPod);

    // Bogies & steel wheels
    [-2.4, 2.4].forEach((bx) => {
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.32, 1.9), darkMetal);
      bogie.position.set(cx + bx, 0.34, 0);
      train.add(bogie);
    });
  });

  // Central articulated accordion bellows + pantograph mast
  const bellows = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.65, 2.05), darkMetal);
  bellows.position.set(0, 1.32, 0);
  train.add(bellows);

  const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), darkMetal);
  pantoBase.position.set(-4.4, 2.85, 0);
  train.add(pantoBase);

  // Front & rear tram headlights
  [-8.34, 8.34].forEach((hx) => {
    [-0.68, 0.68].forEach((hz) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.28), lampMat);
      lamp.position.set(hx, 0.92, hz);
      train.add(lamp);
    });
  });

  return train;
}

export function createJebenaPickupVisual(): THREE.Group {
  const g = new THREE.Group();
  const clayMat = new THREE.MeshStandardMaterial({
    color: 0x3b2316,
    roughness: 0.72,
    metalness: 0.1,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 12), goldMat);
  tray.position.y = 0.88;
  g.add(tray);

  const potBulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), clayMat);
  potBulb.position.y = 1.22;
  g.add(potBulb);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.45, 8), clayMat);
  neck.position.y = 1.6;
  g.add(neck);

  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.14, 0.22, 8),
    goldMat,
  );
  halo.position.set(0.36, 1.04, 0);
  g.add(halo);
  return g;
}

export function createSpiceCrateVisual(): THREE.Group {
  const g = new THREE.Group();
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.85,
  });
  const berbereMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.85,
    roughness: 0.55,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xca8a04,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });

  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 1.0), crateMat);
  crate.position.y = 1.05;
  g.add(crate);

  const mound1 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.42, 8), berbereMat);
  mound1.position.set(-0.28, 1.62, 0);
  g.add(mound1);

  const mound2 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.42, 8), goldMat);
  mound2.position.set(0.28, 1.62, 0);
  g.add(mound2);

  return g;
}
