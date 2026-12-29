import * as THREE from 'three';
import { CoverPlacement, MissionDef, PropPlacement } from './types';
import { MaterialLibrary } from './textures';

export interface BuiltCover {
  placement: CoverPlacement;
  mesh: THREE.Group;
  box: THREE.Box3;
  // Snap node Z offsets for player (south/+Z side facing enemies) and enemy (north/-Z side)
  playerSnapZ: number;
  enemySnapZ: number;
}

export interface BuiltBarrel {
  id: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  radius: number;
  hp: number;
  exploded: boolean;
}

export interface BuiltEnvironment {
  group: THREE.Group;
  covers: BuiltCover[];
  barrels: BuiltBarrel[];
  raycastTargets: THREE.Object3D[];
  dustPoints: THREE.Points;
  dispose: () => void;
}

function buildCoverMesh(c: CoverPlacement, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  g.position.set(c.x, 0, c.z);
  g.rotation.y = c.rotY ?? 0;

  if (c.kind === 'sandbag') {
    const rows = 3;
    const cols = Math.max(3, Math.round(c.width / 0.85));
    const bagW = c.width / cols;
    const bagH = c.height / rows;
    const bagGeo = new THREE.BoxGeometry(bagW * 0.96, bagH * 0.9, c.depth * 0.85);
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : bagW * 0.22;
      for (let col = 0; col < cols; col++) {
        const bag = new THREE.Mesh(bagGeo, mats.sandbag);
        bag.position.set(
          -c.width / 2 + bagW * (col + 0.5) + (col === cols - 1 ? -offset * 0.4 : offset * 0.3),
          bagH * (r + 0.5),
          ((r + col) % 2 - 0.5) * 0.08,
        );
        bag.castShadow = true;
        bag.receiveShadow = true;
        g.add(bag);
      }
    }
    // Wood stake braces
    const stakeGeo = new THREE.BoxGeometry(0.1, c.height * 0.95, 0.1);
    const sL = new THREE.Mesh(stakeGeo, mats.crate);
    sL.position.set(-c.width * 0.42, c.height * 0.47, -c.depth * 0.34);
    const sR = sL.clone();
    sR.position.x = c.width * 0.42;
    g.add(sL, sR);
  } else if (c.kind === 'crate') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(c.width, c.height, c.depth), mats.crate);
    box.position.y = c.height / 2;
    box.castShadow = true;
    box.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(c.width * 0.52, c.height * 0.22, c.depth * 0.65), mats.crate);
    cap.position.set(-c.width * 0.18, c.height * 1.0 + c.height * 0.0, 0);
    g.add(box);
    // Steel corner straps
    const strap = new THREE.Mesh(new THREE.BoxGeometry(c.width + 0.04, 0.08, c.depth + 0.04), mats.metalDark);
    strap.position.y = c.height * 0.18;
    const strap2 = strap.clone();
    strap2.position.y = c.height * 0.85;
    g.add(strap, strap2);
    void cap;
  } else if (c.kind === 'jersey') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(c.width, c.height * 0.42, c.depth), mats.concrete);
    base.position.y = c.height * 0.21;
    base.castShadow = true;
    base.receiveShadow = true;
    const top = new THREE.Mesh(new THREE.BoxGeometry(c.width, c.height * 0.62, c.depth * 0.54), mats.concrete);
    top.position.y = c.height * 0.68;
    top.castShadow = true;
    top.receiveShadow = true;
    // Caution stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(c.width * 0.96, 0.1, c.depth * 0.58), mats.barrel);
    stripe.position.y = c.height * 0.88;
    g.add(base, top, stripe);
  } else if (c.kind === 'vehicle') {
    // Composite armored tactical truck / sedan cover
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(c.width, c.height * 0.52, c.depth), mats.vehicleBody);
    chassis.position.y = c.height * 0.44;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(c.width * 0.52, c.height * 0.44, c.depth * 0.86), mats.vehicleBody);
    cabin.position.set(c.width * 0.06, c.height * 0.84, 0);
    cabin.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(c.width * 0.54, c.height * 0.26, c.depth * 0.72), mats.glass);
    windshield.position.set(c.width * 0.06, c.height * 0.86, 0);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, c.depth * 1.02), mats.metalDark);
    bumper.position.set(-c.width * 0.5, 0.36, 0);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(c.width * 0.36, 0.12, c.depth * 0.76), mats.metalDark);
    rack.position.set(c.width * 0.06, c.height * 1.09, 0);
    g.add(chassis, cabin, windshield, bumper, rack);
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12);
    wheelGeo.rotateX(Math.PI / 2);
    for (const wx of [-c.width * 0.32, c.width * 0.32]) {
      for (const wz of [-c.depth * 0.46, c.depth * 0.46]) {
        const w = new THREE.Mesh(wheelGeo, mats.vehicleDark);
        w.position.set(wx, 0.42, wz);
        w.castShadow = true;
        g.add(w);
      }
    }
  } else if (c.kind === 'boulder') {
    const main = new THREE.Mesh(new THREE.DodecahedronGeometry(c.height * 0.9, 1), mats.rock);
    main.scale.set(c.width / (c.height * 1.7), 0.72, c.depth / (c.height * 1.55));
    main.position.y = c.height * 0.48;
    main.castShadow = true;
    main.receiveShadow = true;
    const sub = new THREE.Mesh(new THREE.DodecahedronGeometry(c.height * 0.55, 0), mats.rock);
    sub.position.set(c.width * 0.24, c.height * 0.3, c.depth * 0.14);
    sub.castShadow = true;
    g.add(main, sub);
  } else if (c.kind === 'pillar') {
    const col = new THREE.Mesh(new THREE.BoxGeometry(c.width, c.height, c.depth), mats.concrete);
    col.position.y = c.height / 2;
    col.castShadow = true;
    col.receiveShadow = true;
    const base = new THREE.Mesh(new THREE.BoxGeometry(c.width + 0.28, 0.38, c.depth + 0.28), mats.metalDark);
    base.position.y = 0.19;
    const band = new THREE.Mesh(new THREE.BoxGeometry(c.width + 0.06, 0.22, c.depth + 0.06), mats.barrel);
    band.position.y = 1.25;
    g.add(col, base, band);
  } else if (c.kind === 'fortress') {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(c.width, c.height, c.depth), mats.fortress);
    wall.position.y = c.height / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(c.width + 0.14, 0.18, c.depth + 0.14), mats.metalDark);
    cap.position.y = c.height + 0.02;
    const merlons = Math.max(2, Math.floor(c.width / 1.1));
    for (let i = 0; i < merlons; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, c.depth * 0.9), mats.fortress);
      m.position.set(-c.width * 0.32 + i * (c.width * 0.64 / Math.max(1, merlons - 1)), c.height + 0.16, 0);
      g.add(m);
    }
    g.add(wall, cap);
  } else {
    // Concrete wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(c.width, c.height, c.depth), mats.concrete);
    wall.position.y = c.height / 2;
    wall.castShadow = true;
    wall.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(c.width + 0.1, 0.16, c.depth + 0.14), mats.metalDark);
    cap.position.y = c.height;
    g.add(wall, cap);
  }

  return g;
}

function buildProp(p: PropPlacement, mats: MaterialLibrary): THREE.Group {
  const g = new THREE.Group();
  const s = p.scale ?? 1;
  g.position.set(p.x, 0, p.z);
  g.rotation.y = p.rotY ?? 0;
  g.scale.setScalar(s);

  switch (p.kind) {
    case 'watchtower': {
      const legGeo = new THREE.BoxGeometry(0.32, 6.2, 0.32);
      for (const lx of [-1.4, 1.4]) {
        for (const lz of [-1.4, 1.4]) {
          const leg = new THREE.Mesh(legGeo, mats.metalDark);
          leg.position.set(lx, 3.1, lz);
          leg.castShadow = true;
          g.add(leg);
        }
      }
      const platform = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 3.8), mats.concrete);
      platform.position.y = 6.2;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 3.4), mats.sandbag);
      cab.position.y = 7.0;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 4.2), mats.metalDark);
      roof.position.y = 8.9;
      g.add(platform, cab, roof);
      break;
    }
    case 'supplyTent': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.5, 6.2), mats.sandbag);
      body.position.y = 1.25;
      body.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.6, 4), mats.sandbag);
      roof.position.y = 3.25;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.0, 1.0, 1.32);
      g.add(body, roof);
      break;
    }
    case 'palm': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 6.2, 8), mats.rock);
      trunk.position.y = 3.1;
      trunk.rotation.z = 0.08;
      trunk.castShadow = true;
      g.add(trunk);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x4b6a3b, roughness: 0.85, side: THREE.DoubleSide });
      for (let i = 0; i < 6; i++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.8, 4), leafMat);
        frond.position.set(0.25, 6.2, 0);
        frond.rotation.z = -1.15;
        frond.rotation.y = (i / 6) * Math.PI * 2;
        g.add(frond);
      }
      break;
    }
    case 'radar': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 2.2, 8), mats.concrete);
      base.position.y = 1.1;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 4.0, 8), mats.metalDark);
      mast.position.y = 4.0;
      const dish = new THREE.Mesh(new THREE.SphereGeometry(1.9, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), mats.metalTrim);
      dish.position.set(0, 6.4, 0.3);
      dish.rotation.x = Math.PI * 0.72;
      g.add(base, mast, dish);
      break;
    }
    case 'ruinWall': {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 9.5, 11.0), mats.concrete);
      wall.position.y = 4.75;
      wall.castShadow = true;
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 11.2), mats.concrete);
      ledge.position.y = 4.6;
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 6.2), mats.concrete);
      top.position.set(0, 10.6, -2.0);
      g.add(wall, ledge, top);
      break;
    }
    case 'lampPost': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.4, 8), mats.metalDark);
      pole.position.y = 3.2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.1), mats.metalDark);
      arm.position.set(0.75, 6.2, 0);
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.14, 0.22),
        new THREE.MeshBasicMaterial({ color: 0xffd28a }),
      );
      lamp.position.set(1.38, 6.1, 0);
      g.add(pole, arm, lamp);
      break;
    }
    case 'pipe': {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 10.0, 10), mats.metalTrim);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.y = 3.2;
      const support = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.6, 0.4), mats.metalDark);
      support.position.set(0, 1.8, -3.5);
      const support2 = support.clone();
      support2.position.z = 3.5;
      g.add(pipe, support, support2);
      break;
    }
    case 'cliffRock': {
      const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(4.2, 1), mats.rock);
      r1.scale.set(1.1, 1.55, 1.4);
      r1.position.y = 4.2;
      r1.castShadow = true;
      const r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(3.2, 0), mats.rock);
      r2.position.set(2.2, 2.2, 2.4);
      g.add(r1, r2);
      break;
    }
    case 'fortTower': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 12.0, 5.2), mats.fortress);
      body.position.y = 6.0;
      body.castShadow = true;
      const crown = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.4, 6.0), mats.fortress);
      crown.position.y = 12.3;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.35, 6.2), mats.metalDark);
      trim.position.y = 11.4;
      g.add(body, crown, trim);
      break;
    }
    case 'concreteArch': {
      const span = 18.0;
      const pL = new THREE.Mesh(new THREE.BoxGeometry(2.8, 7.6, 2.6), mats.concrete);
      pL.position.set(-span / 2, 3.8, 0);
      const pR = pL.clone();
      pR.position.x = span / 2;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 2.8, 2.2, 2.8), mats.concrete);
      beam.position.set(0, 7.8, 0);
      g.add(pL, pR, beam);
      break;
    }
  }
  return g;
}

export function buildMissionEnvironment(mission: MissionDef, mats: MaterialLibrary): BuiltEnvironment {
  const group = new THREE.Group();
  const raycastTargets: THREE.Object3D[] = [];

  // Sky dome
  const sky = new THREE.Mesh(new THREE.SphereGeometry(240, 20, 14), mats.skyDome);
  group.add(sky);

  // Extended terrain ground (no floating void!)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), mats.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Corridor roadway strip slightly elevated to avoid z-fighting
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(mission.corridorHalfWidth * 2 + 1.2, mission.corridorLength + 28),
    mats.road,
  );
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, -mission.corridorLength / 2 + 10);
  road.receiveShadow = true;
  group.add(road);

  // Bunker ceiling + tungsten light strips for indoor mission
  if (mission.atmosphere.indoor) {
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(mission.corridorHalfWidth * 2 + 6, 128), mats.concrete);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, 9.0, -45);
    group.add(ceil);

    const wallL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.2, 128), mats.concrete);
    wallL.position.set(-mission.corridorHalfWidth - 1.2, 4.6, -45);
    const wallR = wallL.clone();
    wallR.position.x = mission.corridorHalfWidth + 1.2;
    group.add(wallL, wallR);

    const stripMat = new THREE.MeshBasicMaterial({ color: 0xffd79e });
    for (let z = 0; z >= -84; z -= 14) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 0.45), stripMat);
      strip.position.set(0, 8.85, z);
      group.add(strip);
    }
  } else {
    // Distant natural mountain/dune ridge ring via instancing
    const duneGeo = new THREE.ConeGeometry(22, 16, 7);
    const duneCount = 28;
    const dunes = new THREE.InstancedMesh(duneGeo, mats.rock, duneCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < duneCount; i++) {
      const angle = (i / duneCount) * Math.PI * 2;
      const dist = 108 + (i % 4) * 14;
      dummy.position.set(Math.cos(angle) * dist, 5.2, -45 + Math.sin(angle) * dist);
      dummy.scale.set(1.2 + (i % 3) * 0.45, 0.8 + (i % 5) * 0.25, 1.0 + (i % 2) * 0.5);
      dummy.rotation.y = i * 0.8;
      dummy.updateMatrix();
      dunes.setMatrixAt(i, dummy.matrix);
    }
    dunes.computeBoundingSphere();
    group.add(dunes);
  }

  // Covers
  const covers: BuiltCover[] = [];
  for (const c of mission.covers) {
    const mesh = buildCoverMesh(c, mats);
    group.add(mesh);
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    const playerSnapZ = box.max.z + 0.62;
    const enemySnapZ = box.min.z - 0.68;
    mesh.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) raycastTargets.push(o);
    });
    covers.push({ placement: c, mesh, box, playerSnapZ, enemySnapZ });
  }

  // Explosive barrels
  const barrels: BuiltBarrel[] = [];
  for (const b of mission.barrels) {
    const bg = new THREE.Group();
    bg.position.set(b.x, 0, b.z);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.12, 12), mats.barrel);
    cyl.position.y = 0.56;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    cyl.userData = { barrelId: b.id };
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.03, 6, 12), mats.metalDark);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.1;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), mats.contactShadow);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    bg.add(cyl, rim, shadow);
    group.add(bg);
    raycastTargets.push(cyl);
    barrels.push({
      id: b.id,
      mesh: bg,
      pos: new THREE.Vector3(b.x, 0.58, b.z),
      radius: 0.55,
      hp: 30,
      exploded: false,
    });
  }

  // Environmental storytelling props
  for (const p of mission.props) {
    group.add(buildProp(p, mats));
  }

  // Ambient drifting sand/dust particles
  const pCount = 260;
  const positions = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 44;
    positions[i * 3 + 1] = 0.4 + Math.random() * 8.5;
    positions[i * 3 + 2] = 10 - Math.random() * 105;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: mission.atmosphere.ambientDustColor,
    size: 0.16,
    transparent: true,
    opacity: mission.atmosphere.indoor ? 0.34 : 0.52,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  return {
    group,
    covers,
    barrels,
    raycastTargets,
    dustPoints,
    dispose: () => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
          const m = obj as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
        }
      });
      dustMat.dispose();
    },
  };
}
