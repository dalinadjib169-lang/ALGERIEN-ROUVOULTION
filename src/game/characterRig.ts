import * as THREE from 'three';
import { EnemyArchetype, PlayerAnimState, WeaponId } from './types';

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  leftForearm: THREE.Group;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  leftShin: THREE.Group;
  rightLeg: THREE.Group;
  rightShin: THREE.Group;
  scarfTailA: THREE.Mesh;
  scarfTailB: THREE.Mesh;
  weaponMount: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  flashLight: THREE.PointLight | null;
  weapons: Record<WeaponId, THREE.Group>;
  visorMat?: THREE.MeshStandardMaterial;
  coreMat?: THREE.MeshStandardMaterial;
  telegraphRing?: THREE.Mesh;
  isBoss: boolean;
  setWeapon: (id: WeaponId) => void;
  setHitFlash: (amount: number) => void;
  dispose: () => void;
}

function buildWeaponMesh(id: WeaponId, matGun: THREE.MeshStandardMaterial, matAccent: THREE.MeshStandardMaterial): THREE.Group {
  const g = new THREE.Group();
  if (id === 'carbine') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.52), matGun);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 8), matAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.025, -0.38);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.2, 0.08), matAccent);
    mag.position.set(0, -0.11, -0.1);
    mag.rotation.x = 0.18;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.11, 0.24), matAccent);
    stock.position.set(0, -0.01, 0.34);
    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.14), matAccent);
    optic.position.set(0, 0.1, -0.02);
    g.add(body, barrel, mag, stock, optic);
  } else if (id === 'smg') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.13, 0.36), matGun);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.22, 8), matAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.26);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.22, 0.06), matAccent);
    mag.position.set(0, -0.12, -0.06);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.045), matAccent);
    grip.position.set(0, -0.1, -0.14);
    g.add(body, barrel, mag, grip);
  } else if (id === 'shotgun') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.56), matGun);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.55, 8), matAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, -0.44);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.22), matAccent);
    pump.position.set(0, -0.04, -0.34);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.3), matGun);
    stock.position.set(0, -0.03, 0.38);
    g.add(body, barrel, pump, stock);
  } else if (id === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.065, 0.22), matGun);
    slide.position.set(0, 0.02, -0.06);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), matAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.18);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.12, 0.06), matAccent);
    grip.position.set(0, -0.06, 0.01);
    grip.rotation.x = 0.22;
    g.add(slide, barrel, grip);
  } else if (id === 'lmg') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.64), matGun);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.56, 8), matAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, -0.52);
    const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.16), matAccent);
    ammoBox.position.set(0.02, -0.12, -0.14);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.13, 0.28), matGun);
    stock.position.set(0, -0.01, 0.4);
    g.add(body, barrel, ammoBox, stock);
  } else {
    // Sniper
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.13, 0.68), matGun);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.022, 0.66, 8), matAccent);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, -0.62);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.32, 10), matAccent);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.12, -0.06);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.28), matAccent);
    stock.position.set(0, -0.02, 0.42);
    g.add(body, barrel, scope, stock);
  }
  return g;
}

export function createCharacterRig(
  role: 'player' | EnemyArchetype,
  contactShadowMat: THREE.MeshBasicMaterial,
  enablePointLight = false,
): CharacterRig {
  const isBoss = role === 'boss';
  const scale = isBoss ? 1.42 : role === 'suppressor' ? 1.1 : 1.0;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(scale);
  root.add(bodyPivot);

  // Soft contact shadow disc
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.45 * scale, 1.45 * scale), contactShadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Palette per role
  const colors = {
    player: { suit: 0x5c4d3a, vest: 0xc29e68, scarf: 0xd99438, skin: 0x9c6e4b, gear: 0x2a2d30, visor: 0xffb84d },
    trooper: { suit: 0x454e3c, vest: 0x2f332c, scarf: 0x6b5d4d, skin: 0x966b4c, gear: 0x202220, visor: 0xd65b45 },
    suppressor: { suit: 0x34383d, vest: 0x232629, scarf: 0x8f3f2c, skin: 0x8a6448, gear: 0x1b1d20, visor: 0xff6e3d },
    rusher: { suit: 0x3f3632, vest: 0x542c28, scarf: 0xc93b32, skin: 0x8f664a, gear: 0x201d1c, visor: 0xff4238 },
    flanker: { suit: 0x3d4852, vest: 0x272e35, scarf: 0x4b7485, skin: 0x926b4e, gear: 0x1c2024, visor: 0x66b8cc },
    boss: { suit: 0x262426, vest: 0x3c3430, scarf: 0xd94b2b, skin: 0x6d5040, gear: 0x161416, visor: 0xff4a24 },
  }[role];

  const matSuit = new THREE.MeshStandardMaterial({ color: colors.suit, roughness: 0.85, metalness: 0.06 });
  const matVest = new THREE.MeshStandardMaterial({ color: colors.vest, roughness: 0.62, metalness: isBoss ? 0.62 : 0.24 });
  const matScarf = new THREE.MeshStandardMaterial({ color: colors.scarf, roughness: 0.9, metalness: 0.02 });
  const matSkin = new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.72, metalness: 0.04 });
  const matGear = new THREE.MeshStandardMaterial({ color: colors.gear, roughness: 0.44, metalness: 0.68 });
  const matAccent = new THREE.MeshStandardMaterial({ color: 0x5a5e63, roughness: 0.34, metalness: 0.78 });
  const visorMat = new THREE.MeshStandardMaterial({
    color: colors.visor,
    emissive: colors.visor,
    emissiveIntensity: role === 'player' ? 0.55 : isBoss ? 1.8 : 0.95,
    roughness: 0.2,
    metalness: 0.6,
  });

  const flashableMats = [matSuit, matVest, matScarf];

  // Hips
  const hips = new THREE.Group();
  hips.position.set(0, 0.96, 0);
  bodyPivot.add(hips);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.24), matGear);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Tactical belt pouches
  const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.11), matVest);
  pouchL.position.set(-0.2, 0.0, 0.06);
  const pouchR = pouchL.clone();
  pouchR.position.x = 0.2;
  hips.add(pouchL, pouchR);

  // Torso
  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  hips.add(torso);

  const abdomen = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.22), matSuit);
  abdomen.position.y = 0.12;
  abdomen.castShadow = true;
  torso.add(abdomen);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.27), matVest);
  chest.position.y = 0.36;
  chest.castShadow = true;
  torso.add(chest);

  // Chest ballistic plates & pouches
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.05), matGear);
  plate.position.set(0, 0.38, -0.15);
  torso.add(plate);

  let coreMat: THREE.MeshStandardMaterial | undefined;
  if (isBoss) {
    // Twin massive armored pauldrons + back fuel core
    const pauldronGeo = new THREE.BoxGeometry(0.26, 0.22, 0.32);
    const pL = new THREE.Mesh(pauldronGeo, matVest);
    pL.position.set(-0.34, 0.48, 0);
    pL.rotation.z = 0.22;
    pL.castShadow = true;
    const pR = pL.clone();
    pR.position.x = 0.34;
    pR.rotation.z = -0.22;
    torso.add(pL, pR);

    coreMat = new THREE.MeshStandardMaterial({
      color: 0xff6b2b,
      emissive: 0xff4514,
      emissiveIntensity: 1.5,
      roughness: 0.22,
      metalness: 0.5,
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 10), coreMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0.39, -0.19);
    torso.add(core);

    const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.22), matGear);
    backpack.position.set(0, 0.38, 0.22);
    torso.add(backpack);
  } else {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.14), matGear);
    pack.position.set(0, 0.35, 0.18);
    torso.add(pack);
  }

  // Shemagh / Desert scarf collar + flowing tails
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.055, 8, 16), matScarf);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.54, 0);
  torso.add(collar);

  const scarfTailA = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.44, 0.03), matScarf);
  scarfTailA.position.set(-0.08, 0.38, 0.22);
  scarfTailA.rotation.x = 0.3;
  torso.add(scarfTailA);

  const scarfTailB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.03), matScarf);
  scarfTailB.position.set(0.09, 0.41, 0.23);
  scarfTailB.rotation.x = 0.25;
  torso.add(scarfTailB);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.58, 0);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.23), matSkin);
  skull.position.y = 0.12;
  skull.castShadow = true;
  head.add(skull);

  // Desert tactical helmet / wrap
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.148, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), matVest);
  helmet.position.y = 0.145;
  helmet.scale.set(1.02, 1.0, 1.08);
  helmet.castShadow = true;
  head.add(helmet);

  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.11, 0.24), matScarf);
  mask.position.set(0, 0.06, -0.01);
  head.add(mask);

  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.068, 0.08), visorMat);
  goggles.position.set(0, 0.155, -0.105);
  head.add(goggles);

  // Arms
  const makeArm = (side: -1 | 1): { shoulder: THREE.Group; elbow: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.27, 0.48, 0);
    torso.add(shoulder);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12), matSuit);
    upper.position.y = -0.14;
    upper.castShadow = true;
    shoulder.add(upper);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.11, 0.145), matVest);
    pad.position.set(side * 0.01, -0.02, 0);
    shoulder.add(pad);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.28, 0);
    shoulder.add(elbow);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.26, 0.105), matSuit);
    lower.position.y = -0.12;
    lower.castShadow = true;
    elbow.add(lower);

    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.11), matGear);
    glove.position.y = -0.25;
    elbow.add(glove);

    return { shoulder, elbow };
  };

  const left = makeArm(-1);
  const right = makeArm(1);

  // Legs
  const makeLeg = (side: -1 | 1): { hip: THREE.Group; knee: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, -0.06, 0);
    hips.add(hip);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.42, 0.155), matSuit);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.4, 0.135), matSuit);
    shin.position.y = -0.19;
    shin.castShadow = true;
    knee.add(shin);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), matGear);
    kneePad.position.set(0, -0.03, -0.06);
    knee.add(kneePad);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.13, 0.26), matGear);
    boot.position.set(0, -0.42, -0.04);
    boot.castShadow = true;
    knee.add(boot);

    return { hip, knee };
  };

  const leftL = makeLeg(-1);
  const rightL = makeLeg(1);

  // Weapons mounted on right forearm
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.26, -0.06);
  weaponMount.rotation.x = Math.PI / 2;
  right.elbow.add(weaponMount);

  const weapons: Record<WeaponId, THREE.Group> = {
    carbine: buildWeaponMesh('carbine', matGear, matAccent),
    smg: buildWeaponMesh('smg', matGear, matAccent),
    shotgun: buildWeaponMesh('shotgun', matGear, matAccent),
    sniper: buildWeaponMesh('sniper', matGear, matAccent),
    pistol: buildWeaponMesh('pistol', matGear, matAccent),
    lmg: buildWeaponMesh('lmg', matGear, matAccent),
  };

  // Boss twin heavy minigun overlay on carbine
  if (isBoss) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 10), matGear);
    drum.position.set(0, -0.1, -0.15);
    const barL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), matAccent);
    barL.rotation.x = Math.PI / 2;
    barL.position.set(-0.045, 0.02, -0.48);
    const barR = barL.clone();
    barR.position.x = 0.045;
    weapons.carbine.add(drum, barL, barR);
  }

  (Object.keys(weapons) as WeaponId[]).forEach((k) => {
    weapons[k].visible = k === 'carbine';
    weaponMount.add(weapons[k]);
  });

  // Muzzle point & flash cone
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.03, -0.68);
  weaponMount.add(muzzlePoint);

  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 7), flashMat);
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.set(0, 0.0, -0.22);
  muzzleFlash.visible = false;
  muzzlePoint.add(muzzleFlash);

  let flashLight: THREE.PointLight | null = null;
  if (enablePointLight) {
    flashLight = new THREE.PointLight(0xffb85c, 0, 8, 1.8);
    flashLight.position.set(0, 0, -0.2);
    muzzlePoint.add(flashLight);
  }

  // Telegraph ring for rushers / boss charge
  let telegraphRing: THREE.Mesh | undefined;
  if (role === 'rusher' || isBoss) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff4532,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    telegraphRing = new THREE.Mesh(new THREE.RingGeometry(0.55 * scale, 0.78 * scale, 24), ringMat);
    telegraphRing.rotation.x = -Math.PI / 2;
    telegraphRing.position.y = 0.06;
    root.add(telegraphRing);
  }

  const baseEmissives = flashableMats.map((m) => m.emissive.getHex());

  return {
    root,
    bodyPivot,
    hips,
    torso,
    head,
    leftArm: left.shoulder,
    leftForearm: left.elbow,
    rightArm: right.shoulder,
    rightForearm: right.elbow,
    leftLeg: leftL.hip,
    leftShin: leftL.knee,
    rightLeg: rightL.hip,
    rightShin: rightL.knee,
    scarfTailA,
    scarfTailB,
    weaponMount,
    muzzlePoint,
    muzzleFlash,
    flashLight,
    weapons,
    visorMat,
    coreMat,
    telegraphRing,
    isBoss,
    setWeapon: (id: WeaponId) => {
      (Object.keys(weapons) as WeaponId[]).forEach((k) => {
        weapons[k].visible = k === id;
      });
      const zOff =
        id === 'sniper'
          ? -0.96
          : id === 'lmg'
            ? -0.84
            : id === 'shotgun'
              ? -0.74
              : id === 'pistol'
                ? -0.28
                : id === 'smg'
                  ? -0.44
                  : -0.68;
      muzzlePoint.position.set(0, 0.03, zOff);
    },
    setHitFlash: (amount: number) => {
      flashableMats.forEach((m, i) => {
        if (amount > 0.02) {
          m.emissive.setHex(0xffffff);
          m.emissiveIntensity = amount * 0.55;
        } else {
          m.emissive.setHex(baseEmissives[i]);
          m.emissiveIntensity = 0;
        }
      });
    },
    dispose: () => {
      const disposeTree = (target: THREE.Object3D) => {
        target.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.geometry.dispose();
            const m = mesh.material;
            if (m !== contactShadowMat) {
              if (Array.isArray(m)) m.forEach((x) => x.dispose());
              else m.dispose();
            }
          }
        });
      };
      // Only dispose procedural rig parts — NEVER traverse externally attached imported hero/enemy/weapon roots!
      disposeTree(bodyPivot);
      disposeTree(shadow);
      if (telegraphRing) disposeTree(telegraphRing);
      if (muzzleFlash.parent !== bodyPivot && !bodyPivot.getObjectById(muzzleFlash.id)) {
        muzzleFlash.geometry.dispose();
        const fm = muzzleFlash.material;
        if (Array.isArray(fm)) fm.forEach((x) => x.dispose());
        else fm.dispose();
      }
    },
  };
}

export function applyCharacterPose(
  rig: CharacterRig,
  state: PlayerAnimState,
  t: number,
  phase: number, // 0..1 for one-shot actions
  aimPitch = 0,
  sideLean = 0,
  moveSpeed = 1,
): void {
  // Smooth reset baseline
  rig.bodyPivot.position.set(0, 0, 0);
  rig.bodyPivot.rotation.set(0, 0, 0);
  rig.hips.position.set(0, 0.96, 0);
  rig.hips.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(-0.25, 0.25, 0.12);
  rig.leftForearm.rotation.set(-0.65, 0, 0);
  rig.rightArm.rotation.set(-0.55, -0.1, -0.08);
  rig.rightForearm.rotation.set(-0.75, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.leftShin.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  rig.rightShin.rotation.set(0, 0, 0);
  rig.weaponMount.visible = true;

  // Scarf wind flutter
  const flutter = state === 'run' || state === 'coverTransfer' ? 0.55 : 0.16;
  rig.scarfTailA.rotation.x = 0.22 + flutter + Math.sin(t * 7.2) * 0.14;
  rig.scarfTailB.rotation.x = 0.2 + flutter + Math.cos(t * 6.4) * 0.15;

  switch (state) {
    case 'idle': {
      const b = Math.sin(t * 2.4) * 0.02;
      rig.hips.position.y = 0.95 + b;
      rig.torso.rotation.x = 0.08 + b * 0.4;
      rig.torso.rotation.y = -0.18;
      rig.head.rotation.y = 0.18;
      rig.leftArm.rotation.set(-0.92, 0.52, 0.1);
      rig.leftForearm.rotation.set(-0.75, 0, 0);
      rig.rightArm.rotation.set(-1.18 + aimPitch * 0.5, -0.12, -0.05);
      rig.rightForearm.rotation.set(-0.32, 0, 0);
      rig.leftLeg.rotation.x = -0.08;
      rig.rightLeg.rotation.x = 0.12;
      rig.leftShin.rotation.x = 0.1;
      rig.rightShin.rotation.x = 0.08;
      break;
    }
    case 'run':
    case 'coverTransfer': {
      const speed = state === 'coverTransfer' ? 14 : 11 * Math.max(0.65, moveSpeed);
      const s = Math.sin(t * speed);
      const c = Math.cos(t * speed);
      const crouch = state === 'coverTransfer' ? -0.16 : 0;
      rig.hips.position.y = 0.92 + crouch + Math.abs(c) * 0.07;
      rig.torso.rotation.x = state === 'coverTransfer' ? 0.52 : 0.24;
      rig.torso.rotation.y = s * 0.14;
      rig.leftLeg.rotation.x = s * 0.78;
      rig.leftShin.rotation.x = Math.max(0.08, -s * 0.7 + 0.3);
      rig.rightLeg.rotation.x = -s * 0.78;
      rig.rightShin.rotation.x = Math.max(0.08, s * 0.7 + 0.3);
      rig.leftArm.rotation.set(-0.78 + s * 0.22, 0.42, 0.15);
      rig.rightArm.rotation.set(-0.95 - s * 0.18, -0.15, -0.1);
      break;
    }
    case 'coverIdle':
    case 'coverSlide': {
      const slide = state === 'coverSlide' ? Math.sin(t * 10) : 0;
      rig.hips.position.y = 0.62 + Math.abs(slide) * 0.04;
      rig.torso.rotation.x = 0.24;
      rig.torso.rotation.y = 0.15 * sideLean;
      rig.leftLeg.rotation.x = -1.05 + slide * 0.35;
      rig.leftShin.rotation.x = 1.48;
      rig.rightLeg.rotation.x = -0.68 - slide * 0.35;
      rig.rightShin.rotation.x = 1.25;
      rig.leftArm.rotation.set(-0.7, 0.45, 0.22);
      rig.rightArm.rotation.set(-0.85, -0.25, -0.15);
      rig.rightForearm.rotation.set(-0.65, 0, 0);
      break;
    }
    case 'coverPeek': {
      rig.hips.position.y = 0.94;
      rig.bodyPivot.position.x = sideLean * 0.42;
      rig.torso.rotation.z = -sideLean * 0.26;
      rig.torso.rotation.x = 0.12;
      rig.leftArm.rotation.set(-1.12 + aimPitch * 0.65, 0.48, 0.05);
      rig.leftForearm.rotation.set(-0.52, 0, 0);
      rig.rightArm.rotation.set(-1.46 + aimPitch * 0.8, -0.05, 0);
      rig.rightForearm.rotation.set(-0.1, 0, 0);
      rig.leftLeg.rotation.x = -0.2;
      rig.leftShin.rotation.x = 0.28;
      rig.rightLeg.rotation.x = 0.15;
      break;
    }
    case 'vault': {
      const arc = Math.sin(phase * Math.PI);
      rig.bodyPivot.position.y = arc * 0.92;
      rig.torso.rotation.x = 0.85 * arc + 0.15;
      rig.hips.rotation.z = 0.35 * arc;
      rig.leftLeg.rotation.x = -1.1 * arc;
      rig.leftShin.rotation.x = 1.35 * arc;
      rig.rightLeg.rotation.x = -0.75 * arc;
      rig.rightShin.rotation.x = 1.15 * arc;
      rig.leftArm.rotation.set(-1.1, 0.1, -0.35);
      rig.rightArm.rotation.set(-0.5, -0.1, 0.3);
      break;
    }
    case 'jump': {
      const arc = Math.sin(phase * Math.PI);
      rig.bodyPivot.position.y = arc * 0.78;
      rig.leftLeg.rotation.x = -0.65 * arc;
      rig.leftShin.rotation.x = 0.8 * arc;
      rig.rightLeg.rotation.x = 0.35 * arc;
      rig.rightShin.rotation.x = 0.65 * arc;
      break;
    }
    case 'reload': {
      const w = Math.sin(phase * Math.PI);
      rig.hips.position.y = 0.86;
      rig.torso.rotation.x = 0.28 * w;
      rig.rightArm.rotation.set(-0.9, -0.3, -0.15);
      rig.rightForearm.rotation.set(-0.6, 0, 0);
      rig.leftArm.rotation.set(-1.15, 0.65 * w + 0.25, 0.15);
      rig.leftForearm.rotation.set(-1.1 + w * 0.65, 0, 0);
      break;
    }
    case 'punch': {
      const hit = Math.sin(phase * Math.PI);
      rig.weaponMount.visible = false;
      rig.torso.rotation.y = (phase < 0.5 ? -0.65 : 0.75) * hit;
      rig.torso.rotation.x = 0.22 * hit;
      rig.hips.position.y = 0.9 - 0.08 * hit;
      if (phase < 0.5) {
        const sub = Math.sin(phase * 2 * Math.PI);
        rig.leftArm.rotation.set(-1.55 * sub - 0.3, 0.1, 0.08);
        rig.leftForearm.rotation.set(-0.15, 0, 0);
        rig.rightArm.rotation.set(-0.95, -0.3, -0.2);
      } else {
        const sub = Math.sin((phase - 0.5) * 2 * Math.PI);
        rig.rightArm.rotation.set(-1.62 * sub - 0.3, -0.1, -0.05);
        rig.rightForearm.rotation.set(-0.12, 0, 0);
        rig.leftArm.rotation.set(-0.85, 0.3, 0.2);
      }
      rig.leftLeg.rotation.x = -0.38 * hit;
      rig.rightLeg.rotation.x = 0.36 * hit;
      break;
    }
    case 'elbow': {
      const hit = Math.sin(phase * Math.PI);
      rig.weaponMount.visible = false;
      rig.torso.rotation.y = -0.95 * hit;
      rig.torso.rotation.x = 0.26 * hit;
      rig.rightArm.rotation.set(-1.45 * hit - 0.3, -0.8 * hit, -0.5);
      rig.rightForearm.rotation.set(-1.85, 0, 0);
      rig.leftArm.rotation.set(-0.7, 0.4, 0.3);
      rig.hips.position.y = 0.88;
      rig.leftLeg.rotation.x = -0.4;
      rig.rightLeg.rotation.x = 0.35;
      break;
    }
    case 'kick': {
      const hit = Math.sin(phase * Math.PI);
      rig.weaponMount.visible = false;
      rig.torso.rotation.x = -0.34 * hit;
      rig.torso.rotation.z = -0.38 * hit;
      rig.bodyPivot.rotation.y = 0.55 * hit;
      rig.rightLeg.rotation.set(-1.65 * hit, 0, -0.42 * hit);
      rig.rightShin.rotation.x = 0.22 * (1 - hit);
      rig.leftLeg.rotation.x = 0.14 * hit;
      rig.leftArm.rotation.set(-0.4, 0.3, 0.85 * hit);
      rig.rightArm.rotation.set(-0.6, -0.3, -0.75 * hit);
      break;
    }
    case 'spinKick': {
      const arc = Math.sin(phase * Math.PI);
      rig.weaponMount.visible = false;
      rig.bodyPivot.position.y = arc * 0.56;
      rig.bodyPivot.rotation.y = phase * Math.PI * 2;
      rig.torso.rotation.x = -0.42 * arc;
      rig.torso.rotation.z = 0.35 * arc;
      rig.rightLeg.rotation.set(-1.72 * arc, 0, -0.35);
      rig.rightShin.rotation.x = 0.1;
      rig.leftLeg.rotation.x = 0.45 * arc;
      rig.leftShin.rotation.x = 0.85 * arc;
      rig.leftArm.rotation.set(-0.2, 0.2, 1.1 * arc);
      rig.rightArm.rotation.set(-0.2, -0.2, -1.1 * arc);
      break;
    }
    case 'breakdance': {
      // Iconic low windmill / flare ground-spin kick!
      const spin = phase * Math.PI * 4;
      const drop = Math.sin(phase * Math.PI);
      rig.weaponMount.visible = false;
      rig.bodyPivot.rotation.y = spin;
      rig.hips.position.y = 0.42 + (1 - drop) * 0.42;
      rig.bodyPivot.rotation.x = -0.92 * drop;
      rig.torso.rotation.z = 0.35 * Math.sin(spin * 0.5);
      rig.leftLeg.rotation.set(-0.55, 0, 1.15 * drop);
      rig.rightLeg.rotation.set(-0.2, 0, -1.2 * drop);
      rig.leftShin.rotation.x = 0.18;
      rig.rightShin.rotation.x = 0.18;
      rig.leftArm.rotation.set(0.6 * drop, 0, 0.9 * drop);
      rig.rightArm.rotation.set(0.6 * drop, 0, -0.9 * drop);
      break;
    }
    case 'dodge': {
      rig.hips.position.y = 0.62;
      rig.bodyPivot.rotation.z = phase * Math.PI * 2 * (sideLean >= 0 ? -1 : 1);
      rig.torso.rotation.x = 0.68;
      rig.leftLeg.rotation.x = -1.1;
      rig.leftShin.rotation.x = 1.4;
      rig.rightLeg.rotation.x = -1.1;
      rig.rightShin.rotation.x = 1.4;
      break;
    }
    case 'counter': {
      const hit = Math.sin(phase * Math.PI);
      rig.weaponMount.visible = false;
      rig.bodyPivot.position.y = hit * 0.25;
      rig.torso.rotation.y = 0.85 * hit;
      rig.torso.rotation.x = 0.25 * hit;
      rig.rightLeg.rotation.set(-1.35 * hit, 0, 0);
      rig.rightShin.rotation.x = 1.3 * hit;
      rig.leftArm.rotation.set(-1.45 * hit, 0.3, 0.4);
      rig.rightArm.rotation.set(-1.6 * hit, -0.4, -0.2);
      break;
    }
    case 'hurt': {
      const h = Math.sin(phase * Math.PI);
      rig.torso.rotation.x = -0.32 * h;
      rig.torso.rotation.z = 0.18 * h;
      rig.head.rotation.x = -0.25 * h;
      break;
    }
    case 'dead': {
      const d = Math.min(1, phase);
      rig.hips.position.y = THREE.MathUtils.lerp(0.92, 0.18, d);
      rig.bodyPivot.rotation.x = THREE.MathUtils.lerp(0, Math.PI * 0.48, d);
      rig.leftArm.rotation.z = 0.9 * d;
      rig.rightArm.rotation.z = -0.8 * d;
      rig.leftLeg.rotation.z = 0.25 * d;
      rig.rightLeg.rotation.z = -0.2 * d;
      break;
    }
  }
}
