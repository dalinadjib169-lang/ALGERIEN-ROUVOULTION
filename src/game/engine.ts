import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { EnemyAnimationController, HeroAnimationController } from './animationController';
import { GameAssetLoader, LoadedEnemy, LoadedHero, LoadedWeapon, MixamoAnimKey } from './assetLoader';
import { applyCharacterPose, CharacterRig, createCharacterRig } from './characterRig';
import { buildMissionEnvironment, BuiltBarrel, BuiltCover, BuiltEnvironment } from './environment';
import { MISSIONS } from './missions';
import { createMaterialLibrary, MaterialLibrary } from './textures';
import {
  EnemyArchetype,
  GamePhase,
  HudHitIndicator,
  HudSnapshot,
  MeleeMoveName,
  MissionDef,
  PlayerAnimState,
  WeaponId,
  WorldPrompt,
} from './types';
import { loadSaveData, persistSaveData, recordMissionCompletion } from './storage';
import { WEAPON_LIST, WEAPONS } from './weapons';

// Module-level reusable math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 22);
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

interface EnemyEntity {
  id: number;
  archetype: EnemyArchetype;
  rig: CharacterRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  cover: BuiltCover | null;
  state: 'cover' | 'peek' | 'advance' | 'flank' | 'rush' | 'telegraph' | 'reload' | 'stagger' | 'dead';
  stateTimer: number;
  fireCooldown: number;
  burstLeft: number;
  animTime: number;
  deadTimer: number;
  hitFlash: number;
  sideOffset: number;
  bossPhase: number;
  bossChargeTarget: THREE.Vector3;
  reinforcementsCalled: boolean;
  telegraphLabel: string;
  modelLoaded?: LoadedEnemy | null;
  animCtrl?: EnemyAnimationController | null;
  bruteMesh?: THREE.Group | null;
}

interface SandBurstFX {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  cols: number;
  rows: number;
  mat: THREE.MeshBasicMaterial;
  additive?: boolean;
}

interface TracerFX {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ShellFX {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  life: number;
  clinked: boolean;
}

interface ParticleFX {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  grow: number;
}

interface ShockwaveFX {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

const MELEE_CHAIN: { state: PlayerAnimState; name: MeleeMoveName; duration: number; dmg: number; range: number; aoe: boolean }[] = [
  { state: 'punch', name: 'Jab-Cross', duration: 0.34, dmg: 38, range: 3.6, aoe: false },
  { state: 'elbow', name: 'Elbow Strike', duration: 0.32, dmg: 46, range: 3.3, aoe: false },
  { state: 'kick', name: 'Roundhouse Kick', duration: 0.38, dmg: 58, range: 3.9, aoe: false },
  { state: 'spinKick', name: 'Spin Kick', duration: 0.5, dmg: 74, range: 4.3, aoe: true },
  { state: 'breakdance', name: 'Windmill Sweep', duration: 0.72, dmg: 92, range: 4.8, aoe: true },
];

export class SaharaWarriorEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private isSoftwareGl: boolean;
  private sound: SoundEngine;

  // Lighting refs
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private heroFillLight: THREE.DirectionalLight;

  // World
  private mission: MissionDef = MISSIONS[0];
  private mats: MaterialLibrary | null = null;
  private env: BuiltEnvironment | null = null;
  private coverMarker: THREE.Group;
  private transferMarker: THREE.Group;

  // Player
  private playerRig: CharacterRig | null = null;
  private assets = new GameAssetLoader();
  private heroLoaded: LoadedHero | null = null;
  private heroAnim: HeroAnimationController | null = null;
  private heroMuzzlePoint: THREE.Object3D | null = null;
  private heroEjectionPoint: THREE.Object3D | null = null;
  private heroHandWeapons = new Map<WeaponId, LoadedWeapon>();
  private heroBackWeapons = new Map<WeaponId, LoadedWeapon>();
  private secondaryWeaponId: WeaponId = 'shotgun';
  private heroLoadStarted = false;
  private heroReady = false;
  private loadingLabel = 'Loading Black Sentinel & HK416...';
  private sandFlipbookTex: THREE.Texture | null = null;
  private dustCloudTex: THREE.Texture | null = null;
  private dustBurstTex: THREE.Texture | null = null;
  private bulletCasingGeos: Partial<Record<'556' | '9mm' | '50bmg', THREE.BufferGeometry>> = {};
  private sandBursts: SandBurstFX[] = [];
  private realPropsGroup = new THREE.Group();
  private geoSandPlane = new THREE.PlaneGeometry(2.6, 2.6);
  private meleeAnimCursor = 0;
  private dodgeIsBack = false;
  private isSprinting = false;
  private blockTimer = 0;
  private victoryAnimKey: MixamoAnimKey = 'taunt';
  private defeatAnimKey: MixamoAnimKey = 'death';
  private playerPos = new THREE.Vector3(0, 0, 0);
  private playerYaw = 0;
  private playerAnim: PlayerAnimState = 'idle';
  private playerAnimTime = 0;
  private actionState: PlayerAnimState | null = null;
  private actionTimer = 0;
  private actionDuration = 0.3;
  private actionHitDone = false;
  private vaultStart = new THREE.Vector3();
  private vaultEnd = new THREE.Vector3();
  private transferTarget: BuiltCover | null = null;
  private dodgeDir = new THREE.Vector3();
  private dodgeCooldown = 0;
  private invulnTimer = 0;

  // Cover & combat state
  private currentCover: BuiltCover | null = null;
  private nearestCover: BuiltCover | null = null;
  private transferCover: BuiltCover | null = null;
  private isPeeking = false;
  private sideLean = 0;
  private health = 120;
  private maxHealth = 120;
  private armor = 60;
  private maxArmor = 60;
  private suppressed = 0;
  private healthRegenDelay = 0;

  // Weapons
  private weaponId: WeaponId = 'carbine';
  private magAmmo: Record<WeaponId, number> = { carbine: 30, smg: 36, shotgun: 8, sniper: 6, pistol: 15, lmg: 75 };
  private reserveAmmo: Record<WeaponId, number> = { carbine: 210, smg: 252, shotgun: 48, sniper: 36, pistol: 120, lmg: 300 };
  private fireCooldown = 0;
  private reloading = false;
  private reloadTimer = 0;
  private reloadMagInserted = false;
  private muzzleFlashTimer = 0;
  private lastMoveZ = 0;

  // Melee combo
  private meleeStep = 0;
  private meleeResetTimer = 0;
  private meleeMoveLabel = 'Jab-Cross';

  // Entities & FX
  private enemies: EnemyEntity[] = [];
  private nextEnemyId = 1;
  private tracers: TracerFX[] = [];
  private shells: ShellFX[] = [];
  private particles: ParticleFX[] = [];
  private shockwaves: ShockwaveFX[] = [];
  private floatingHits: HudHitIndicator[] = [];
  private nextHitId = 1;

  // Shared FX geometries & materials
  private geoTracer = new THREE.CylinderGeometry(0.022, 0.022, 1, 5);
  private geoShell = new THREE.CylinderGeometry(0.015, 0.015, 0.06, 5);
  private geoParticle = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  private geoRing = new THREE.RingGeometry(0.4, 0.65, 24);
  private matSparkYellow = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  private matSparkOrange = new THREE.MeshBasicMaterial({ color: 0xff7b29 });
  private matDust = new THREE.MeshBasicMaterial({ color: 0xd1b38a, transparent: true, opacity: 0.72 });
  private matCrimson = new THREE.MeshBasicMaterial({ color: 0xe63946 });
  private matSmoke = new THREE.MeshBasicMaterial({ color: 0x3a3734, transparent: true, opacity: 0.65 });

  // Flow & metrics
  private phase: GamePhase = 'menu';
  private zoneIndex = 0;
  private zoneEnemiesTotal = 0;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private kills = 0;
  private meleeKills = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private elapsedSec = 0;
  private introTimer = 0;
  private advanceTimer = 0;
  private advanceStartZ = 0;
  private advanceEndZ = 0;
  private bannerText = '';
  private bannerSub = '';
  private bannerTimer = 0;
  private hitMarker = 0;
  private hitMarkerCrit = false;
  private damageFlash = 0;
  private screenShake = 0;
  private recoilKick = 0;
  private slowMoTimer = 0;
  private actionCamTimer = 0;
  private lastHudPush = 0;

  // Input
  private keys = new Set<string>();
  private pointerX = 0.5;
  private pointerY = 0.44;
  private isFiring = false;
  private isAiming = false;
  private moveVec = { x: 0, y: 0 }; // touch virtual joystick
  private aimWorldPoint = new THREE.Vector3(0, 1.4, -22);
  private menuOrbitAngle = 0;

  // Loop management
  private rafId = 0;
  private disposed = false;
  private lastTime = 0;
  private savedData = loadSaveData();

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.sound = new SoundEngine(this.savedData.muted);

    this.geoTracer.rotateX(Math.PI / 2);
    this.geoRing.rotateX(-Math.PI / 2);

    // Software WebGL guard
    this.isSoftwareGl = (() => {
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    this.camera = new THREE.PerspectiveCamera(
      54,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.15,
      360,
    );

    // Balanced 3-point rig
    this.hemiLight = new THREE.HemisphereLight(0x9ac1e6, 0x7c5b37, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffebd1, 2.6);
    this.sunLight.position.set(28, 36, -15);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 34;
    this.sunLight.shadow.camera.bottom = -46;
    this.sunLight.shadow.bias = -0.0006;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xffc77a, 1.1);
    this.rimLight.position.set(-18, 12, -80);
    this.scene.add(this.rimLight);

    // Subtle front-quarter fill so matte-black Black Sentinel & Algerian flag patch stay crisp
    this.heroFillLight = new THREE.DirectionalLight(0xfff1dc, 1.05);
    this.heroFillLight.position.set(-6, 5, 10);
    this.scene.add(this.heroFillLight);

    // Diegetic 3D tactical cover indicators
    this.coverMarker = this.buildMarker(0xe59a32, 0.85);
    this.coverMarker.visible = false;
    this.scene.add(this.coverMarker);

    this.transferMarker = this.buildMarker(0xf4d28b, 0.55);
    this.transferMarker.visible = false;
    this.scene.add(this.transferMarker);

    // Load default mission diorama immediately so title screen is alive in 3D
    this.loadMissionScene(MISSIONS[0]);
    this.spawnZoneEnemies(0);
    this.phase = 'menu';

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.pushHud(true);
    this.loop(this.lastTime);

    // ALWAYS stream the real imported Black Sentinel hero, real HK416 rifle,
    // Mixamo animations, animated enemy soldiers, props & flipbook VFX.
    void this.initImportedAssets();
  }

  private async initImportedAssets(): Promise<void> {
    if (this.heroLoadStarted || this.disposed) return;
    this.heroLoadStarted = true;
    this.loadingLabel = 'Loading Black Sentinel Hero...';
    this.pushHud(true);

    // 1. Load hero + HK416 + core aim/idle clips FIRST so the real hero appears immediately!
    const [hero, aimIdleClip, idleClip, carbine] = await Promise.all([
      this.assets.loadHeroCharacter((lbl) => {
        this.loadingLabel = lbl;
        this.pushHud(true);
      }),
      this.assets.loadMixamoClip('aimIdle'),
      this.assets.loadMixamoClip('idle'),
      this.assets.loadWeaponModel('carbine', true),
    ]);

    if (this.disposed) {
      hero?.dispose();
      return;
    }

    if (carbine) {
      this.heroHandWeapons.set('carbine', carbine);
      this.heroBackWeapons.set('carbine', {
        group: carbine.group.clone(true),
        muzzleLocalPos: carbine.muzzleLocalPos.clone(),
        ejectionLocalPos: carbine.ejectionLocalPos.clone(),
        length: carbine.length,
        sourceFile: carbine.sourceFile,
      });
    }

    if (hero) {
      this.heroLoaded = hero;
      this.heroAnim = new HeroAnimationController(hero.mixerRoot);
      const initialClips: Partial<Record<MixamoAnimKey, THREE.AnimationClip>> = {};
      if (aimIdleClip) initialClips.aimIdle = aimIdleClip;
      if (idleClip) initialClips.idle = idleClip;
      this.heroAnim.addClips(initialClips);
      this.attachHeroToPlayerRig();
      this.heroReady = true;
      this.loadingLabel = '';
      this.pushHud(true);
    } else if (this.playerRig) {
      this.playerRig.bodyPivot.visible = true;
      this.loadingLabel = 'Hero FBX unavailable — using fallback rig';
      this.pushHud(true);
    }

    // 2. Stream remaining real weapons (with attachments), core locomotion clips, bullet casings & VFX flipbooks
    const [sandTex, dustVfx, casingGeos, coreClips, smg, shotgun, sniper, pistol, lmg] = await Promise.all([
      this.assets.loadSandKickFlipbook(),
      this.assets.loadDustVfx(),
      this.assets.loadBulletCasingGeometries(),
      this.assets.loadCoreMixamoClips(),
      this.assets.loadWeaponModel('smg', true),
      this.assets.loadWeaponModel('shotgun', false),
      this.assets.loadWeaponModel('sniper', true),
      this.assets.loadWeaponModel('pistol', true),
      this.assets.loadWeaponModel('lmg', false),
    ]);

    if (this.disposed) return;
    if (sandTex) this.sandFlipbookTex = sandTex;
    if (dustVfx.cloud) this.dustCloudTex = dustVfx.cloud;
    if (dustVfx.burst) this.dustBurstTex = dustVfx.burst;
    this.bulletCasingGeos = casingGeos;

    const weapEntries: [WeaponId, LoadedWeapon | null][] = [
      ['smg', smg],
      ['shotgun', shotgun],
      ['sniper', sniper],
      ['pistol', pistol],
      ['lmg', lmg],
    ];
    for (const [id, w] of weapEntries) {
      if (w) {
        this.heroHandWeapons.set(id, w);
        this.heroBackWeapons.set(id, {
          group: w.group.clone(true),
          muzzleLocalPos: w.muzzleLocalPos.clone(),
          ejectionLocalPos: w.ejectionLocalPos.clone(),
          length: w.length,
          sourceFile: w.sourceFile,
        });
      }
    }

    if (this.heroAnim) {
      this.heroAnim.addClips(coreClips);
    }
    this.syncHeroWeapons();

    // 3. Stream martial arts / Capoeira / breakdance / cover / defense / death clips in batches of 4
    void this.assets.loadCombatMixamoClips((batch) => {
      if (!this.disposed && this.heroAnim) {
        this.heroAnim.addClips(batch);
      }
    });

    // 4. Upgrade enemies & environment props with real GLBs
    this.upgradeEnemiesWithRealModels();
    void this.decorateEnvironmentWithRealProps();
  }

  private attachHeroToPlayerRig(): void {
    if (!this.playerRig || !this.heroLoaded) return;
    // Completely hide the procedural low-poly hero meshes ONLY after real hero is validated
    this.playerRig.bodyPivot.visible = false;
    if (this.heroLoaded.root.parent !== this.playerRig.root) {
      this.playerRig.root.add(this.heroLoaded.root);
    }
    this.heroLoaded.root.visible = true;
    this.heroLoaded.root.rotation.y = Math.PI; // Mixamo forward (+Z) -> game forward (-Z)
    this.syncHeroWeapons();
  }

  private syncHeroWeapons(): void {
    if (!this.heroLoaded) return;
    const backBone = this.heroLoaded.backMountBone;

    this.heroHandWeapons.forEach((w) => w.group.parent?.remove(w.group));
    this.heroBackWeapons.forEach((w) => w.group.parent?.remove(w.group));

    const active = this.heroHandWeapons.get(this.weaponId);
    if (active) {
      // Mounted to scene root; exact two-handed / right-hand transform solved every frame in updateHeroWeaponGrip()
      active.group.scale.setScalar(1);
      active.group.visible = true;
      this.scene.add(active.group);

      if (!this.heroMuzzlePoint) this.heroMuzzlePoint = new THREE.Object3D();
      this.heroMuzzlePoint.position.copy(active.muzzleLocalPos);
      active.group.add(this.heroMuzzlePoint);

      if (!this.heroEjectionPoint) this.heroEjectionPoint = new THREE.Object3D();
      this.heroEjectionPoint.position.copy(active.ejectionLocalPos);
      active.group.add(this.heroEjectionPoint);

      // Move dynamic muzzle PointLight onto the real weapon barrel tip!
      if (this.playerRig?.flashLight) {
        this.playerRig.flashLight.parent?.remove(this.playerRig.flashLight);
        this.playerRig.flashLight.position.set(0, 0, -0.15);
        this.heroMuzzlePoint.add(this.playerRig.flashLight);
      }
    }

    // Secondary weapon slung diagonally across the hero's back (Spine2 bone)
    const secondary = this.heroBackWeapons.get(this.secondaryWeaponId);
    if (secondary && backBone && this.secondaryWeaponId !== this.weaponId) {
      const bScale = new THREE.Vector3();
      backBone.getWorldScale(bScale);
      const inv = bScale.x > 0.0001 ? 1 / bScale.x : 1;
      secondary.group.scale.setScalar(inv * 0.9);
      secondary.group.position.set(0.05 * inv, 0.06 * inv, -0.17 * inv);
      secondary.group.rotation.set(0.18, Math.PI * 0.5, 0.85);
      backBone.add(secondary.group);
    }
  }

  /**
   * Aligns the active real rifle (HK416 / SMG / Shotgun / Sniper / Pistol / LMG) cleanly
   * in the hero's RightHand grip, using two-handed RightHand->LeftHand alignment whenever
   * the support hand is genuinely ahead of the trigger hand (prevents sideways barrel during
   * rifle_walk / block / turn clips) and holding a natural canted reload pose while reloading.
   */
  private updateHeroWeaponGrip(): void {
    if (!this.heroLoaded) return;
    const active = this.heroHandWeapons.get(this.weaponId);
    if (!active) return;

    const rh = this.heroLoaded.rightHandBone;
    const lh = this.heroLoaded.leftHandBone;
    const back = this.heroLoaded.backMountBone;
    if (!rh) return;

    this.heroLoaded.root.updateMatrixWorld(true);

    // During melee / breakdance / capoeira / death, sling rifle cleanly against back
    const isMeleeOrDeath =
      this.phase === 'defeat' ||
      this.actionState === 'punch' ||
      this.actionState === 'elbow' ||
      this.actionState === 'kick' ||
      this.actionState === 'spinKick' ||
      this.actionState === 'breakdance' ||
      this.actionState === 'counter';

    if (isMeleeOrDeath && back) {
      back.getWorldPosition(_v1);
      back.getWorldQuaternion(_quat);
      active.group.position.copy(_v1);
      active.group.quaternion.copy(_quat);
      active.group.rotateZ(0.85);
      active.group.rotateX(0.2);
      return;
    }

    rh.getWorldPosition(_v1); // Trigger hand palm position
    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);

    if (lh && !this.reloading) {
      lh.getWorldPosition(_v2); // Support hand position
      _v3.subVectors(_v2, _v1);
      const handDist = _v3.length();
      if (handDist >= 0.2 && handDist <= 0.72) {
        _v3.divideScalar(handDist);
        const fwdDot = _v3.x * fwdX + _v3.z * fwdZ;
        // Only trust RH->LH vector when left hand is genuinely ahead of right hand
        if (fwdDot > 0.42) {
          active.group.position.copy(_v1).addScaledVector(_v3, 0.05);
          active.group.position.y += 0.02;
          _camLook.copy(active.group.position).add(_v3);
          active.group.up.set(0, 1, 0);
          active.group.lookAt(_camLook);
          // lookAt points +Z toward target; HK416 barrel points -Z
          active.group.rotateY(Math.PI);
          return;
        }
      }
    }

    // Anchored forward fallback for reload / rifle_walk / block / turn poses
    active.group.position.copy(_v1);
    active.group.position.x += fwdX * 0.04;
    active.group.position.z += fwdZ * 0.04;
    active.group.position.y += 0.02;
    const pitch = this.reloading ? -0.34 : -0.08;
    const roll = this.reloading ? 0.42 : 0;
    active.group.rotation.order = 'YXZ';
    active.group.rotation.set(pitch, this.playerYaw + (this.reloading ? -0.22 : 0), roll);
  }

  private upgradeEnemiesWithRealModels(): void {
    for (const e of this.enemies) {
      if (e.modelLoaded || e.bruteMesh || e.state === 'dead') continue;
      void this.attachRealEnemyModel(e);
    }
  }

  private async attachRealEnemyModel(e: EnemyEntity): Promise<void> {
    if (e.archetype === 'boss') {
      const brute = await this.assets.loadBruteBoss(2.65);
      if (!brute || this.disposed || e.state === 'dead' || !this.enemies.includes(e)) return;
      e.bruteMesh = brute;
      e.rig.bodyPivot.visible = false;
      brute.rotation.y = Math.PI;
      e.rig.root.add(brute);
      // Give Iron Dune Juggernaut the real Heavy LMG mounted on right hip/shoulder
      const lmg = await this.assets.loadWeaponModel('lmg', false);
      if (lmg && e.bruteMesh) {
        lmg.group.scale.setScalar(1.38);
        lmg.group.position.set(0.62, 1.38, -0.35);
        lmg.group.rotation.set(0.06, Math.PI, 0);
        brute.add(lmg.group);
      }
      return;
    }

    const loaded = await this.assets.loadEnemySoldier(e.archetype);
    if (!loaded || this.disposed || e.state === 'dead' || !this.enemies.includes(e)) {
      loaded?.dispose();
      return;
    }
    e.modelLoaded = loaded;
    e.animCtrl = new EnemyAnimationController(loaded.root, loaded.clips);
    e.rig.bodyPivot.visible = false;
    loaded.root.rotation.y = Math.PI;
    e.rig.root.add(loaded.root);

    // Attach real weapons to enemy soldier hands
    if (loaded.rightHandBone) {
      const wId: WeaponId =
        e.archetype === 'suppressor'
          ? 'lmg'
          : e.archetype === 'flanker'
            ? 'smg'
            : e.archetype === 'rusher'
              ? 'pistol'
              : 'carbine';
      const w = await this.assets.loadWeaponModel(wId, false);
      if (w && e.modelLoaded && loaded.rightHandBone) {
        const ws = new THREE.Vector3();
        loaded.rightHandBone.getWorldScale(ws);
        const inv = ws.x > 0.001 ? 1 / ws.x : 1;
        w.group.scale.setScalar(inv * (e.archetype === 'suppressor' ? 1.05 : 0.92));
        w.group.rotation.set(-Math.PI * 0.4, 0, 0);
        loaded.rightHandBone.add(w.group);
      }
    }
  }

  private async decorateEnvironmentWithRealProps(): Promise<void> {
    if (!this.env) return;
    this.realPropsGroup.clear();
    const missionRef = this.mission;

    const propsToPlace: { name: string; x: number; z: number; size: number; rotY: number }[] = [];
    for (const cv of this.env.covers.slice(0, 12)) {
      const k = cv.placement.kind;
      if (k === 'crate') {
        propsToPlace.push({
          name: Math.abs(cv.placement.x) > 3 ? 'crate_large' : 'crate_stack',
          x: cv.placement.x,
          z: cv.placement.z,
          size: Math.max(1.8, cv.placement.width * 0.85),
          rotY: cv.placement.rotY ?? 0,
        });
      } else if (k === 'wall' || k === 'fortress') {
        propsToPlace.push({
          name: cv.placement.destructible ? 'wall_damaged' : 'wall_reinforced',
          x: cv.placement.x,
          z: cv.placement.z,
          size: Math.max(2.6, cv.placement.width * 0.9),
          rotY: cv.placement.rotY ?? 0,
        });
      } else if (k === 'vehicle') {
        propsToPlace.push({
          name: this.mission.theme === 'convoy' ? 'truck' : 'suv',
          x: cv.placement.x,
          z: cv.placement.z,
          size: 4.9,
          rotY: (cv.placement.rotY ?? 0) + Math.PI * 0.5,
        });
      } else if (k === 'boulder') {
        propsToPlace.push({
          name: 'rock_sand',
          x: cv.placement.x,
          z: cv.placement.z,
          size: Math.max(2.2, cv.placement.width * 0.95),
          rotY: cv.placement.rotY ?? 0,
        });
      }
    }

    // Populate explosive barrels with the real barrel GLB
    for (const b of this.env.barrels.slice(0, 6)) {
      propsToPlace.push({ name: 'barrel', x: b.pos.x, z: b.pos.z, size: 1.05, rotY: b.pos.x * 0.4 });
    }

    // Perimeter dressing across ALL remaining extracted GLB props
    const hw = missionRef.corridorHalfWidth;
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = -10 - i * 18;
      propsToPlace.push({ name: 'rock_sand', x: side * (hw + 2.4), z, size: 3.6, rotY: i * 1.1 });
      propsToPlace.push({ name: 'fence_fortified', x: side * (hw + 0.8), z: z - 6, size: 3.4, rotY: Math.PI * 0.5 });
      if (i % 2 === 0) {
        propsToPlace.push({ name: 'tent_canvas', x: side * (hw + 3.8), z: z - 9, size: 5.2, rotY: side * 0.35 });
      } else {
        propsToPlace.push({ name: 'rubble_pile', x: -side * (hw - 0.8), z: z - 3, size: 2.6, rotY: i * 0.8 });
      }
    }

    if (!this.realPropsGroup.parent) {
      this.scene.add(this.realPropsGroup);
    }

    for (const p of propsToPlace) {
      const g = await this.assets.loadProp(p.name, p.size);
      if (!g || this.disposed || this.mission !== missionRef) return;
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.rotY;
      this.realPropsGroup.add(g);
    }

    // Place 2 real PBR static armored soldier sentries guarding the flanking camp
    const sentry = await this.assets.loadStaticSoldierSentry(1.86);
    if (sentry && !this.disposed && this.mission === missionRef) {
      const sL = sentry.clone(true);
      sL.position.set(-(hw + 0.6), 0, -24);
      sL.rotation.y = 0.6;
      const sR = sentry.clone(true);
      sR.position.set(hw + 0.6, 0, -40);
      sR.rotation.y = -0.6;
      this.realPropsGroup.add(sL, sR);
    }

    // Dramatic fortified outpost compound backdrop on Sahara Military Camp (index 2) & Citadel Iron Dune (index 5)
    if (missionRef.index === 2 || missionRef.index === 5) {
      const outpost = await this.assets.loadFortifiedOutpost(30);
      if (outpost && !this.disposed && this.mission === missionRef) {
        outpost.position.set(0, 0, -(missionRef.corridorLength + 10));
        outpost.rotation.y = Math.PI * 0.5;
        this.realPropsGroup.add(outpost);
      }
    }
  }

  private buildMarker(color: number, opacity: number): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const barW = 0.34;
    const barH = 0.08;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(barW, barH), mat);
    mesh.position.set(0, 0.06, 0);
    mesh.rotation.x = -Math.PI / 2;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 20), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(mesh, ring);
    return g;
  }

  private loadMissionScene(mission: MissionDef): void {
    this.mission = mission;
    this.clearEntitiesAndFx();

    if (this.env) {
      this.scene.remove(this.env.group);
      this.env.dispose();
      this.env = null;
    }
    if (this.mats) {
      this.mats.dispose();
      this.mats = null;
    }
    if (this.playerRig) {
      // CRITICAL: Detach real hero & its dynamic muzzle light BEFORE disposing procedural rig!
      if (this.heroLoaded && this.heroLoaded.root.parent === this.playerRig.root) {
        this.playerRig.root.remove(this.heroLoaded.root);
      }
      if (this.playerRig.flashLight && this.playerRig.flashLight.parent === this.heroMuzzlePoint) {
        this.heroMuzzlePoint?.remove(this.playerRig.flashLight);
        this.playerRig.muzzlePoint.add(this.playerRig.flashLight);
      }
      if (this.playerRig.muzzleFlash.parent === this.scene) {
        this.scene.remove(this.playerRig.muzzleFlash);
      }
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
      this.playerRig = null;
    }

    const atm = mission.atmosphere;
    this.scene.background = new THREE.Color(atm.fogColor);
    this.scene.fog = new THREE.FogExp2(atm.fogColor, atm.fogDensity);
    this.renderer.toneMappingExposure = atm.exposure;

    this.hemiLight.color.setHex(atm.hemiSky);
    this.hemiLight.groundColor.setHex(atm.hemiGround);
    this.hemiLight.intensity = atm.hemiIntensity;

    this.sunLight.color.setHex(atm.sunColor);
    this.sunLight.intensity = atm.sunIntensity;
    this.sunLight.position.set(atm.sunPos[0], atm.sunPos[1], atm.sunPos[2]);

    this.rimLight.color.setHex(atm.rimColor);
    this.rimLight.intensity = atm.rimIntensity;

    this.mats = createMaterialLibrary(
      mission.theme,
      atm.groundColor,
      atm.groundAccent,
      atm.skyTop,
      atm.skyHorizon,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.env = buildMissionEnvironment(mission, this.mats);
    this.scene.add(this.env.group);

    this.playerRig = createCharacterRig('player', this.mats.contactShadow, true);
    this.playerRig.setWeapon(this.weaponId);
    // Do not flash low-poly placeholder hero while Black Sentinel finishes loading
    this.playerRig.bodyPivot.visible = false;
    this.scene.add(this.playerRig.root);
    if (this.heroLoaded) {
      this.attachHeroToPlayerRig();
    }

    // Position player right behind Zone 1 hero cover
    this.zoneIndex = 0;
    const z0 = mission.zones[0];
    this.playerPos.set(0, 0, z0.zAnchor + 1.6);
    this.playerYaw = 0;
    this.currentCover = null;
    this.playerRig.root.position.copy(this.playerPos);
    this.sunLight.target.position.set(0, 0, z0.zAnchor - 10);

    if (this.heroLoadStarted) {
      void this.decorateEnvironmentWithRealProps();
    }
  }

  private clearEntitiesAndFx(): void {
    for (const e of this.enemies) {
      e.animCtrl?.dispose();
      // Detach imported/cloned models before rig disposal so cached template geometries remain valid
      if (e.modelLoaded?.root.parent === e.rig.root) {
        e.rig.root.remove(e.modelLoaded.root);
      }
      if (e.bruteMesh?.parent === e.rig.root) {
        e.rig.root.remove(e.bruteMesh);
      }
      e.modelLoaded?.dispose();
      this.scene.remove(e.rig.root);
      e.rig.dispose();
    }
    this.enemies = [];

    for (const t of this.tracers) this.scene.remove(t.mesh);
    this.tracers = [];
    for (const s of this.shells) this.scene.remove(s.mesh);
    this.shells = [];
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    for (const w of this.shockwaves) this.scene.remove(w.mesh);
    this.shockwaves = [];
    for (const sb of this.sandBursts) {
      this.scene.remove(sb.mesh);
      sb.mat.dispose();
    }
    this.sandBursts = [];
    this.floatingHits = [];
  }

  private spawnZoneEnemies(zoneIdx: number): void {
    if (!this.env || !this.mats) return;
    const zone = this.mission.zones[zoneIdx];
    if (!zone) return;

    this.zoneEnemiesTotal = zone.enemies.length;
    for (const sp of zone.enemies) {
      const rig = createCharacterRig(sp.archetype, this.mats.contactShadow, false);
      if (sp.archetype === 'suppressor') rig.setWeapon('carbine');
      if (sp.archetype === 'rusher') rig.setWeapon('smg');
      if (sp.archetype === 'flanker') rig.setWeapon('smg');

      const cover = sp.coverId ? this.env.covers.find((c) => c.placement.id === sp.coverId) ?? null : null;
      const baseHp = {
        trooper: 82,
        suppressor: 128,
        rusher: 76,
        flanker: 88,
        boss: 760,
      }[sp.archetype];

      const pos = new THREE.Vector3(sp.x, 0, sp.z);
      rig.root.position.copy(pos);
      rig.root.rotation.y = Math.PI; // face player (+Z)
      this.scene.add(rig.root);

      const enemyEntity: EnemyEntity = {
        id: this.nextEnemyId++,
        archetype: sp.archetype,
        rig,
        pos,
        vel: new THREE.Vector3(),
        yaw: Math.PI,
        hp: baseHp,
        maxHp: baseHp,
        cover,
        state: sp.archetype === 'rusher' ? 'rush' : sp.archetype === 'boss' ? 'advance' : cover ? 'cover' : 'advance',
        stateTimer: sp.archetype === 'boss' ? 2.2 : 0.8 + Math.random() * 1.4,
        fireCooldown: 0.7 + Math.random() * 1.0,
        burstLeft: sp.archetype === 'suppressor' ? 6 : 3,
        animTime: Math.random() * 6,
        deadTimer: 0,
        hitFlash: 0,
        sideOffset: (Math.random() > 0.5 ? 1 : -1) * (cover ? cover.placement.width * 0.25 : 0),
        bossPhase: 1,
        bossChargeTarget: new THREE.Vector3(),
        reinforcementsCalled: false,
        telegraphLabel: '',
      };
      this.enemies.push(enemyEntity);
      if (this.heroLoadStarted) {
        void this.attachRealEnemyModel(enemyEntity);
      }
    }
  }

  // --- Public UI API ---

  public selectMissionPreview(index: number): void {
    const m = MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, index))];
    this.loadMissionScene(m);
    this.spawnZoneEnemies(0);
    this.pushHud(true);
  }

  public startMission(index: number): void {
    this.sound.unlock();
    const m = MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, index))];
    this.weaponId = 'carbine';
    WEAPON_LIST.forEach((w) => {
      this.magAmmo[w.id] = w.magSize;
      this.reserveAmmo[w.id] = w.reserveStart;
    });
    this.health = this.maxHealth;
    this.armor = this.maxArmor;
    this.suppressed = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.kills = 0;
    this.meleeKills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.elapsedSec = 0;
    this.meleeStep = 0;
    this.actionState = null;
    this.invulnTimer = 0.8;
    this.dodgeCooldown = 0;
    this.blockTimer = 0;
    this.damageFlash = 0;
    this.hitMarker = 0;
    this.slowMoTimer = 0;
    this.actionCamTimer = 0;

    this.loadMissionScene(m);
    this.spawnZoneEnemies(0);

    // Snap player near opening cover
    const openCover = this.findNearestCover(this.playerPos, 5.5);
    if (openCover) {
      this.currentCover = openCover;
      this.playerPos.set(openCover.placement.x, 0, openCover.playerSnapZ);
    }

    this.phase = 'intro';
    this.introTimer = 1.65;
    this.sound.setMusicDucked(false);
    this.sound.startMusic(m.theme === 'fortress' ? 'adrenaline' : 'battle');
    this.showBanner(m.title, `${m.zones[0].label} · ${m.zones[0].objective}`, 2.6);
    console.info(
      `[THAWRA] Mission started: ${m.id} | heroReady=${this.heroReady} | heroVisible=${Boolean(this.heroLoaded?.root.visible)} | proceduralHidden=${this.playerRig ? !this.playerRig.bodyPivot.visible : 'n/a'} | weapon=${this.weaponId} (${this.heroHandWeapons.get(this.weaponId)?.sourceFile ?? 'fallback'}) | mixerActive=${Boolean(this.heroAnim)}`,
    );
    this.pushHud(true);
  }

  public pause(): void {
    if (this.phase === 'playing' || this.phase === 'advancing' || this.phase === 'intro') {
      this.phase = 'paused';
      this.isFiring = false;
      this.sound.setMusicDucked(true);
      this.pushHud(true);
    }
  }

  public resume(): void {
    if (this.phase === 'paused') {
      this.sound.unlock();
      this.sound.setMusicDucked(false);
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.pushHud(true);
    }
  }

  public returnToMenu(): void {
    this.isFiring = false;
    this.isAiming = false;
    this.phase = 'menu';
    this.sound.setMusicDucked(true);
    this.loadMissionScene(this.mission);
    this.spawnZoneEnemies(0);
    this.pushHud(true);
  }

  public toggleMute(): void {
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    this.savedData.muted = next;
    persistSaveData(this.savedData);
    this.pushHud(true);
  }

  public setWeapon(id: WeaponId): void {
    if (this.weaponId === id) return;
    this.secondaryWeaponId = this.weaponId;
    this.weaponId = id;
    this.reloading = false;
    this.reloadTimer = 0;
    this.playerRig?.setWeapon(id);
    this.syncHeroWeapons();
    if (this.heroAnim) {
      const drawKey: MixamoAnimKey = this.heroAnim.has('grabRifleSide') ? 'grabRifleSide' : 'holster';
      this.heroAnim.playOneShot(drawKey, 1.55, 0.1);
    }
    this.sound.playWeaponSwitch();
    this.pushHud(true);
  }

  public triggerReload(): void {
    if (this.phase !== 'playing') return;
    const def = WEAPONS[this.weaponId];
    if (this.reloading || this.magAmmo[this.weaponId] >= def.magSize || this.reserveAmmo[this.weaponId] <= 0) return;
    this.reloading = true;
    this.reloadTimer = def.reloadTime;
    this.reloadMagInserted = false;
    if (this.heroAnim) {
      const clipDur = this.heroAnim.getClipDuration('reload') || 3.3;
      const syncSpeed = Math.max(0.9, clipDur / Math.max(0.4, def.reloadTime));
      this.heroAnim.playOneShot('reload', syncSpeed, 0.1, Math.max(0.35, def.reloadTime - 0.1));
    }
    this.sound.playReload(false);
    this.pushHud(true);
  }

  public triggerCoverOrTransfer(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.actionState) return;
    if (this.currentCover) {
      if (this.transferCover && this.transferCover !== this.currentCover) {
        // Dash cover-to-cover!
        this.transferTarget = this.transferCover;
        this.vaultStart.copy(this.playerPos);
        this.vaultEnd.set(
          this.transferCover.placement.x,
          0,
          this.transferCover.playerSnapZ,
        );
        this.actionState = 'coverTransfer';
        this.actionDuration = Math.min(0.68, Math.max(0.32, this.vaultStart.distanceTo(this.vaultEnd) / 14));
        this.actionTimer = 0;
        this.currentCover = null;
        this.sound.playVault();
      } else {
        this.currentCover = null;
      }
    } else if (this.nearestCover) {
      this.currentCover = this.nearestCover;
      const dx = THREE.MathUtils.clamp(
        this.playerPos.x - this.nearestCover.placement.x,
        -this.nearestCover.placement.width * 0.42,
        this.nearestCover.placement.width * 0.42,
      );
      this.playerPos.x = this.nearestCover.placement.x + dx;
      this.playerPos.z = this.nearestCover.playerSnapZ;
    }
    this.pushHud(true);
  }

  public triggerVaultOrJump(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.actionState) return;
    const target = this.currentCover ?? this.nearestCover;
    if (target && target.placement.vaultable && this.playerPos.distanceTo(_v1.set(target.placement.x, 0, target.playerSnapZ)) < 2.6) {
      this.vaultStart.copy(this.playerPos);
      this.vaultEnd.set(
        THREE.MathUtils.clamp(this.playerPos.x, target.placement.x - target.placement.width * 0.35, target.placement.x + target.placement.width * 0.35),
        0,
        target.box.min.z - 0.95,
      );
      this.currentCover = null;
      this.actionState = 'vault';
      this.actionDuration = 0.5;
      this.actionTimer = 0;
      this.invulnTimer = Math.max(this.invulnTimer, 0.38);
      this.sound.playVault();
      this.spawnBurst(this.playerPos.x, 0.3, this.playerPos.z, this.matDust, 7, 2.5);
    } else {
      this.actionState = 'jump';
      this.actionDuration = 0.44;
      this.actionTimer = 0;
      this.sound.playVault();
    }
  }

  public triggerMelee(): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    if (this.actionState && this.actionState !== 'coverTransfer') return;

    // Check for Counter opportunity against telegraphing rusher/boss
    const counterTarget = this.enemies.find(
      (e) => e.state === 'telegraph' && e.pos.distanceTo(this.playerPos) < (e.archetype === 'boss' ? 6.5 : 5.2),
    );
    if (counterTarget) {
      this.currentCover = null;
      this.actionState = 'counter';
      this.actionDuration = 0.56;
      this.actionTimer = 0;
      this.actionHitDone = false;
      this.meleeMoveLabel = 'Counter Takedown';
      this.slowMoTimer = 0.42;
      this.actionCamTimer = 0.65;
      this.invulnTimer = 0.72;
      // Dash close
      _v1.subVectors(counterTarget.pos, this.playerPos).setY(0);
      if (_v1.length() > 1.8) {
        _v1.normalize().multiplyScalar(_v1.length() - 1.6);
        this.playerPos.add(_v1);
      }
      this.playerYaw = Math.atan2(-(counterTarget.pos.x - this.playerPos.x), -(counterTarget.pos.z - this.playerPos.z));
      this.sound.playMelee('counter');
      this.pushHud(true);
      return;
    }

    const move = MELEE_CHAIN[this.meleeStep % MELEE_CHAIN.length];
    this.meleeStep = (this.meleeStep + 1) % MELEE_CHAIN.length;
    this.meleeResetTimer = 1.65;
    this.meleeMoveLabel = move.name;

    this.currentCover = null;
    this.actionState = move.state;
    this.actionDuration = move.duration;
    this.actionTimer = 0;
    this.actionHitDone = false;
    this.invulnTimer = Math.max(this.invulnTimer, move.state === 'breakdance' ? 0.58 : 0.22);

    if (move.state === 'breakdance' || move.state === 'spinKick') {
      this.actionCamTimer = 0.55;
      this.sound.playMelee(move.state === 'breakdance' ? 'breakdance' : 'spin');
    } else if (move.state === 'kick') {
      this.sound.playMelee('kick');
    } else {
      this.sound.playMelee('punch');
    }

    // Small forward lunge toward nearest close enemy
    const near = this.findNearestEnemy(5.8);
    if (near) {
      const dist = near.pos.distanceTo(this.playerPos);
      if (dist > 1.5 && dist < 5.8) {
        _v1.subVectors(near.pos, this.playerPos).setY(0).normalize().multiplyScalar(Math.min(1.6, dist - 1.4));
        this.playerPos.add(_v1);
      }
      this.playerYaw = Math.atan2(-(near.pos.x - this.playerPos.x), -(near.pos.z - this.playerPos.z));
    }
    this.pushHud(true);
  }

  public triggerDodge(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.actionState || this.dodgeCooldown > 0) return;
    let dx = this.moveVec.x;
    let dz = -this.moveVec.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dz += 1;
    this.dodgeIsBack = dz > 0.4 && Math.abs(dx) < 0.35;
    if (this.dodgeIsBack) {
      this.dodgeDir.set(0, 0, 1);
    } else {
      if (Math.abs(dx) < 0.1) dx = this.sideLean !== 0 ? this.sideLean : 1;
      this.dodgeDir.set(Math.sign(dx), 0, 0);
      this.sideLean = Math.sign(dx);
    }
    this.currentCover = null;
    this.actionState = 'dodge';
    this.actionDuration = 0.42;
    this.actionTimer = 0;
    this.dodgeCooldown = 1.15;
    this.invulnTimer = 0.44;
    this.sound.playVault();
    this.spawnSandBurst(this.playerPos.x, this.playerPos.z, 2.2);
  }

  // Touch control setters
  public setTouchMove(x: number, y: number): void {
    this.moveVec.x = THREE.MathUtils.clamp(x, -1, 1);
    this.moveVec.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public addTouchAimDelta(dx: number, dy: number): void {
    this.pointerX = THREE.MathUtils.clamp(this.pointerX + dx * 0.0028, 0.08, 0.92);
    this.pointerY = THREE.MathUtils.clamp(this.pointerY + dy * 0.0028, 0.1, 0.78);
  }

  public setTouchFire(firing: boolean): void {
    if (firing) this.sound.unlock();
    this.isFiring = firing;
  }

  public setTouchAim(aiming: boolean): void {
    this.isAiming = aiming;
  }

  public setTouchSprint(sprinting: boolean): void {
    this.isSprinting = sprinting;
  }

  public triggerBlock(): void {
    this.sound.unlock();
    if (this.phase !== 'playing' || this.actionState) return;
    this.blockTimer = 0.85;
    if (this.heroAnim?.has('centerBlock')) {
      this.heroAnim.playOneShot('centerBlock', 1.15, 0.08);
    }
    this.sound.playVault();
  }

  // --- Input Listeners ---

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') this.pause();
      else if (this.phase === 'paused') this.resume();
    } else if (e.code === 'KeyE') {
      this.triggerCoverOrTransfer();
    } else if (e.code === 'Space') {
      this.triggerVaultOrJump();
    } else if (e.code === 'KeyR') {
      this.triggerReload();
    } else if (e.code === 'KeyF' || e.code === 'KeyV') {
      this.triggerMelee();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyC') {
      this.triggerDodge();
    } else if (e.code === 'Digit1') {
      this.setWeapon('carbine');
    } else if (e.code === 'Digit2') {
      this.setWeapon('smg');
    } else if (e.code === 'Digit3') {
      this.setWeapon('shotgun');
    } else if (e.code === 'Digit4') {
      this.setWeapon('sniper');
    } else if (e.code === 'Digit5') {
      this.setWeapon('pistol');
    } else if (e.code === 'Digit6') {
      this.setWeapon('lmg');
    } else if (e.code === 'KeyQ' || e.code === 'KeyB') {
      this.triggerBlock();
    } else if (e.code === 'KeyG') {
      if (this.phase === 'playing' && !this.actionState && this.heroAnim?.has('gunplay')) {
        this.heroAnim.playOneShot('gunplay', 1.25, 0.1, 1.35);
        this.sound.playWeaponSwitch();
      }
    } else if (e.code === 'KeyM') {
      this.toggleMute();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerX = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0.04, 0.96);
    this.pointerY = THREE.MathUtils.clamp((e.clientY - rect.top) / rect.height, 0.06, 0.86);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    if (this.phase !== 'playing') return;
    this.sound.unlock();
    if (e.button === 0) {
      this.isFiring = true;
    } else if (e.button === 2) {
      this.isAiming = true;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    if (e.button === 0) this.isFiring = false;
    else if (e.button === 2) this.isAiming = false;
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    const el = this.renderer.domElement;
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('contextmenu', this.onContextMenu);
    el.addEventListener('webglcontextlost', this.onContextLost);
  }

  // --- Loop ---

  private loop = (now: number): void => {
    if (this.disposed) return;
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
    }
    const timeScale = this.slowMoTimer > 0 ? 0.36 : 1.0;
    const dt = rawDt * timeScale;

    this.update(dt, rawDt);
    this.renderer.render(this.scene, this.camera);

    if (now - this.lastHudPush > 55) {
      this.pushHud(false);
      this.lastHudPush = now;
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.loop(performance.now()));
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.rafId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  // --- Simulation Update ---

  private update(dt: number, rawDt: number): void {
    // Animate ambient drifting sand/dust
    if (this.env) {
      const pos = this.env.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i) + dt * 0.9;
        let y = pos.getY(i) + Math.sin(this.playerAnimTime * 1.4 + i) * dt * 0.14;
        if (x > 22) x = -22;
        if (y < 0.3) y = 8.2;
        pos.setXY(i, x, y);
      }
      pos.needsUpdate = true;
    }

    // Decay UI feedback timers
    this.hitMarker = Math.max(0, this.hitMarker - rawDt * 4.5);
    this.damageFlash = Math.max(0, this.damageFlash - rawDt * 2.8);
    this.screenShake = Math.max(0, this.screenShake - rawDt * 3.6);
    this.recoilKick = Math.max(0, this.recoilKick - rawDt * 6.2);
    this.suppressed = Math.max(0, this.suppressed - rawDt * 0.65);
    this.bannerTimer = Math.max(0, this.bannerTimer - rawDt);
    this.actionCamTimer = Math.max(0, this.actionCamTimer - rawDt);
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - rawDt);
    this.invulnTimer = Math.max(0, this.invulnTimer - rawDt);
    this.blockTimer = Math.max(0, this.blockTimer - rawDt);
    this.meleeResetTimer = Math.max(0, this.meleeResetTimer - rawDt);
    if (this.meleeResetTimer <= 0) this.meleeStep = 0;

    if (this.comboTimer > 0) {
      this.comboTimer -= rawDt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    if (this.muzzleFlashTimer > 0 && this.playerRig) {
      this.muzzleFlashTimer -= rawDt;
      if (this.muzzleFlashTimer <= 0) {
        this.playerRig.muzzleFlash.visible = false;
        if (this.playerRig.flashLight) this.playerRig.flashLight.intensity = 0;
      }
    }

    this.updateFX(dt);
    this.updateFloatingHits(rawDt);

    if (this.phase === 'menu' || this.phase === 'briefing') {
      this.menuOrbitAngle += rawDt * 0.18;
      this.playerAnimTime += rawDt;
      if (this.playerRig) {
        this.playerRig.root.position.copy(this.playerPos);
        this.playerRig.root.rotation.y = 0.25;
        if (this.heroAnim) {
          this.heroAnim.setLocomotion('aimIdle', 1.0);
          this.heroAnim.update(rawDt);
          this.updateHeroWeaponGrip();
        } else {
          applyCharacterPose(this.playerRig, 'idle', this.playerAnimTime, 0, 0, 0, 1);
        }
      }
      // Subtle idle enemies in background
      for (const e of this.enemies) {
        e.animTime += rawDt;
        if (e.animCtrl) {
          e.animCtrl.play(e.cover ? 'duck' : 'idle');
          e.animCtrl.update(rawDt);
        } else {
          applyCharacterPose(e.rig, e.cover ? 'coverIdle' : 'idle', e.animTime, 0);
        }
      }
      this.updateMenuCamera();
      return;
    }

    if (this.phase === 'paused') return;

    if (this.phase === 'victory' || this.phase === 'defeat') {
      this.playerAnimTime += rawDt;
      if (this.playerRig) {
        if (this.heroAnim) {
          const endKey: MixamoAnimKey =
            this.phase === 'victory'
              ? (this.heroAnim.has(this.victoryAnimKey) ? this.victoryAnimKey : 'idle')
              : (this.heroAnim.has(this.defeatAnimKey) ? this.defeatAnimKey : 'death');
          if (this.phase === 'victory') {
            this.heroAnim.setLocomotion(endKey, 1.0);
          } else if (this.playerAnimTime < rawDt * 1.5) {
            this.heroAnim.playOneShot(endKey, 1.0, 0.12);
          }
          this.heroAnim.update(rawDt);
          this.updateHeroWeaponGrip();
        } else {
          applyCharacterPose(
            this.playerRig,
            this.phase === 'victory' ? 'idle' : 'dead',
            this.playerAnimTime,
            this.phase === 'defeat' ? Math.min(1, this.playerAnimTime * 1.4) : 0,
          );
        }
      }
      this.menuOrbitAngle += rawDt * 0.25;
      this.updateEndCamera();
      return;
    }

    this.elapsedSec += rawDt;

    if (this.phase === 'intro') {
      this.introTimer -= rawDt;
      this.playerAnimTime += rawDt;
      if (this.playerRig) {
        this.playerRig.root.position.copy(this.playerPos);
        if (this.heroAnim) {
          this.heroAnim.setLocomotion(this.currentCover ? 'crouchCover' : 'aimIdle', 1.0);
          this.heroAnim.update(rawDt);
          this.updateHeroWeaponGrip();
        } else {
          applyCharacterPose(this.playerRig, this.currentCover ? 'coverIdle' : 'idle', this.playerAnimTime, 0);
        }
      }
      const p = 1 - Math.max(0, this.introTimer / 1.65);
      const ease = 1 - Math.pow(1 - p, 3);
      _camTarget.set(
        THREE.MathUtils.lerp(-5.5, this.playerPos.x + 1.45, ease),
        THREE.MathUtils.lerp(4.8, 2.35, ease),
        THREE.MathUtils.lerp(this.playerPos.z + 9.5, this.playerPos.z + 5.2, ease),
      );
      this.camera.position.copy(_camTarget);
      this.camera.lookAt(this.playerPos.x, 1.4, this.playerPos.z - 16);
      if (this.introTimer <= 0) {
        this.phase = 'playing';
      }
      return;
    }

    if (this.phase === 'advancing') {
      this.advanceTimer += rawDt;
      const dur = 2.05;
      const p = Math.min(1, this.advanceTimer / dur);
      const nextZone = this.mission.zones[this.zoneIndex];
      const targetX = 0;
      this.playerPos.z = THREE.MathUtils.lerp(this.advanceStartZ, this.advanceEndZ, p);
      this.playerPos.x = THREE.MathUtils.damp(this.playerPos.x, targetX, 4, rawDt);
      this.playerYaw = THREE.MathUtils.damp(this.playerYaw, 0, 6, rawDt);
      this.playerAnimTime += rawDt;
      if (this.playerRig) {
        this.playerRig.root.position.copy(this.playerPos);
        this.playerRig.root.rotation.y = this.playerYaw;
        if (this.heroAnim) {
          this.heroAnim.setLocomotion('run', 1.18);
          this.heroAnim.update(rawDt);
          this.updateHeroWeaponGrip();
        } else {
          applyCharacterPose(this.playerRig, 'run', this.playerAnimTime, 0, 0, 0, 1.2);
        }
      }
      this.updateCamera(rawDt);
      if (p >= 1) {
        this.phase = 'playing';
        const snap = this.findNearestCover(this.playerPos, 5.5);
        if (snap) {
          this.currentCover = snap;
          this.playerPos.set(snap.placement.x, 0, snap.playerSnapZ);
        }
        this.showBanner(nextZone.label, nextZone.objective, 2.2);
      }
      return;
    }

    // Active gameplay update
    this.updateAimRay();
    this.updatePlayer(dt, rawDt);
    this.updateEnemies(dt);
    this.updateCoverMarkers();
    this.updateCamera(rawDt);
    this.checkZoneCleared();
  }

  private updateAimRay(): void {
    _ndc.set(this.pointerX * 2 - 1, -(this.pointerY * 2 - 1));
    _raycaster.setFromCamera(_ndc, this.camera);

    const zone = this.mission.zones[this.zoneIndex];
    _aimPlane.constant = -(zone ? zone.zEnemyLine : this.playerPos.z - 18);

    // Magnetic aim check against live enemies first
    let bestEnemyPos: THREE.Vector3 | null = null;
    let bestDistSq = 1.65 * 1.65;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      _v1.set(e.pos.x, e.rig.isBoss ? 1.7 : 1.22, e.pos.z);
      const dSq = _raycaster.ray.distanceSqToPoint(_v1);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestEnemyPos = _v1.clone();
      }
    }

    if (bestEnemyPos) {
      this.aimWorldPoint.copy(bestEnemyPos);
    } else if (!_raycaster.ray.intersectPlane(_aimPlane, this.aimWorldPoint)) {
      this.aimWorldPoint.set(this.playerPos.x, 1.35, this.playerPos.z - 20);
    }
  }

  private updatePlayer(dt: number, rawDt: number): void {
    this.playerAnimTime += dt;
    const zone = this.mission.zones[this.zoneIndex];

    // Passive health regen when safe behind cover & not taking hits
    this.healthRegenDelay = Math.max(0, this.healthRegenDelay - rawDt);
    if (this.healthRegenDelay <= 0 && this.health < this.maxHealth) {
      const rate = this.currentCover && !this.isPeeking ? 9.5 : 4.0;
      this.health = Math.min(this.maxHealth, this.health + rate * rawDt);
    }

    // Reload timer with synchronized 3-stage audio (mag-out -> mag-insert -> bolt rack)
    if (this.reloading) {
      const def = WEAPONS[this.weaponId];
      this.reloadTimer -= rawDt;
      if (!this.reloadMagInserted && this.reloadTimer <= def.reloadTime * 0.52) {
        this.reloadMagInserted = true;
        this.sound.playReloadMagInsert();
      }
      if (this.reloadTimer <= 0) {
        const need = def.magSize - this.magAmmo[this.weaponId];
        const take = Math.min(need, this.reserveAmmo[this.weaponId]);
        this.magAmmo[this.weaponId] += take;
        this.reserveAmmo[this.weaponId] -= take;
        this.reloading = false;
        this.reloadMagInserted = false;
        this.sound.playReload(true);
      }
    }

    // Fire cooldown
    this.fireCooldown = Math.max(0, this.fireCooldown - rawDt);

    // Handle one-shot action states (vault, jump, transfer, melee, breakdance, dodge, counter)
    if (this.actionState) {
      this.actionTimer += rawDt;
      const p = Math.min(1, this.actionTimer / Math.max(0.05, this.actionDuration));
      this.playerAnim = this.actionState;

      if (this.actionState === 'vault' || this.actionState === 'coverTransfer') {
        this.playerPos.lerpVectors(this.vaultStart, this.vaultEnd, p);
        this.playerYaw = Math.atan2(-(this.vaultEnd.x - this.vaultStart.x), -(this.vaultEnd.z - this.vaultStart.z));
      } else if (this.actionState === 'dodge') {
        this.playerPos.x += this.dodgeDir.x * 7.8 * rawDt;
        this.playerPos.z += this.dodgeDir.z * 6.2 * rawDt;
        const zoneNow = this.mission.zones[this.zoneIndex];
        this.playerPos.x = THREE.MathUtils.clamp(
          this.playerPos.x,
          -this.mission.corridorHalfWidth + 1.0,
          this.mission.corridorHalfWidth - 1.0,
        );
        if (zoneNow) {
          this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, zoneNow.zMaxAdvance, zoneNow.zStart + 2.5);
        }
      } else if (
        (this.actionState === 'punch' ||
          this.actionState === 'elbow' ||
          this.actionState === 'kick' ||
          this.actionState === 'spinKick' ||
          this.actionState === 'breakdance' ||
          this.actionState === 'counter') &&
        !this.actionHitDone &&
        p >= 0.42
      ) {
        this.actionHitDone = true;
        this.resolveMeleeHit(this.actionState);
      }

      if (this.playerRig) {
        this.playerRig.root.position.copy(this.playerPos);
        this.playerRig.root.rotation.y = this.playerYaw;
        if (this.heroAnim) {
          if (this.actionTimer <= rawDt * 1.5) {
            const pick = (pool: MixamoAnimKey[], fallback: MixamoAnimKey): MixamoAnimKey => {
              const avail = pool.filter((k) => this.heroAnim!.has(k));
              if (avail.length === 0) return fallback;
              const chosen = avail[this.meleeAnimCursor % avail.length];
              this.meleeAnimCursor += 1;
              return chosen;
            };
            const animKey: MixamoAnimKey =
              this.actionState === 'vault' || this.actionState === 'jump'
                ? 'jump'
                : this.actionState === 'dodge'
                  ? this.dodgeIsBack && this.heroAnim.has('dodgeBack')
                    ? 'dodgeBack'
                    : this.heroAnim.has('esquiva')
                      ? 'esquiva'
                      : 'dodge'
                  : this.actionState === 'punch'
                    ? pick(['jabCross', 'fistFight', 'fistFightB', 'mutantPunch'], 'bencao')
                    : this.actionState === 'elbow'
                      ? pick(['elbowPunch', 'illegalElbow'], 'martelo')
                      : this.actionState === 'kick'
                        ? pick(['bencao', 'rifleTurnKick', 'martelo', 'flyingKick'], 'bencao')
                        : this.actionState === 'spinKick'
                          ? pick(['chapaGiratoria', 'chapaGiratoria2', 'armada', 'meiaLua', 'capoeira'], 'capoeira')
                          : this.actionState === 'breakdance'
                            ? pick(['breakdance', 'breakdanceFreeze', 'rasteira'], 'rasteira')
                            : this.actionState === 'counter'
                              ? pick(['macacoSide', 'auToRole', 'flyingKick'], 'flyingKick')
                              : 'run';
            this.heroAnim.playOneShot(animKey, 1.25, 0.08);
            if (this.actionState === 'vault' || this.actionState === 'breakdance' || this.actionState === 'spinKick') {
              this.spawnSandBurst(this.playerPos.x, this.playerPos.z, this.actionState === 'breakdance' ? 3.8 : 2.6);
              this.spawnDustBurst(this.playerPos.x, 0.6, this.playerPos.z, this.actionState === 'breakdance' ? 3.2 : 2.0);
            }
          }
          this.heroAnim.update(rawDt);
          this.updateHeroWeaponGrip();
        } else {
          applyCharacterPose(this.playerRig, this.actionState, this.playerAnimTime, p, 0, this.sideLean, 1);
        }
      }

      if (p >= 1) {
        const finishedAction = this.actionState;
        if (finishedAction === 'coverTransfer' && this.transferTarget) {
          this.currentCover = this.transferTarget;
          this.transferTarget = null;
        }
        if ((finishedAction === 'jump' || finishedAction === 'vault') && this.heroAnim?.has('jumpDown')) {
          this.heroAnim.playOneShot('jumpDown', 1.35, 0.08, 0.34);
          this.spawnSandBurst(this.playerPos.x, this.playerPos.z, 2.0);
        }
        this.actionState = null;
      }
      return;
    }

    // Gather movement input (keyboard + mobile virtual joystick)
    let ix = this.moveVec.x;
    let iz = -this.moveVec.y; // stick up = forward (-Z)
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
    const len = Math.hypot(ix, iz);
    if (len > 1) {
      ix /= len;
      iz /= len;
    }

    const wantsPeek = this.isFiring || this.isAiming;
    this.isPeeking = Boolean(this.currentCover && wantsPeek);

    // Movement
    if (this.currentCover) {
      const c = this.currentCover.placement;
      const moveSpeed = 3.6;
      this.playerPos.x += ix * moveSpeed * dt;
      const halfW = c.width * 0.48;
      this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, c.x - halfW, c.x + halfW);
      this.playerPos.z = THREE.MathUtils.damp(this.playerPos.z, this.currentCover.playerSnapZ, 12, dt);

      // Lean side for high cover or slide direction
      if (c.sidePeekOnly) {
        const edge = this.playerPos.x < c.x ? -1 : 1;
        this.sideLean = THREE.MathUtils.damp(this.sideLean, edge, 10, dt);
      } else {
        this.sideLean = THREE.MathUtils.damp(this.sideLean, ix * 0.4, 8, dt);
      }

      // Pressing down pulls off cover cleanly
      if (iz > 0.65) {
        this.currentCover = null;
        this.playerPos.z += 0.45;
      }

      this.playerYaw = THREE.MathUtils.damp(
        this.playerYaw,
        Math.atan2(-(this.aimWorldPoint.x - this.playerPos.x), -(this.aimWorldPoint.z - this.playerPos.z)),
        10,
        dt,
      );

      this.playerAnim = this.reloading
        ? 'reload'
        : this.isPeeking
          ? 'coverPeek'
          : Math.abs(ix) > 0.12
            ? 'coverSlide'
            : 'coverIdle';
    } else {
      const moveSpeed = wantsPeek ? 4.4 : this.isSprinting ? 8.6 : 6.4;
      const nextX = this.playerPos.x + ix * moveSpeed * dt;
      const nextZ = this.playerPos.z + iz * moveSpeed * dt;

      // Clamp to current mission zone corridor bounds
      const maxX = this.mission.corridorHalfWidth - 1.0;
      const minZ = zone.zMaxAdvance;
      const maxZ = zone.zStart + 2.5;
      this.playerPos.x = THREE.MathUtils.clamp(nextX, -maxX, maxX);
      this.playerPos.z = THREE.MathUtils.clamp(nextZ, minZ, maxZ);

      // Push out of solid covers smoothly
      if (this.env) {
        const pRad = 0.55;
        for (const cv of this.env.covers) {
          const b = cv.box;
          if (
            this.playerPos.x + pRad > b.min.x &&
            this.playerPos.x - pRad < b.max.x &&
            this.playerPos.z + pRad > b.min.z &&
            this.playerPos.z - pRad < b.max.z
          ) {
            const dBack = Math.abs(this.playerPos.z - b.max.z);
            const dFront = Math.abs(this.playerPos.z - b.min.z);
            const dLeft = Math.abs(this.playerPos.x - b.min.x);
            const dRight = Math.abs(this.playerPos.x - b.max.x);
            const m = Math.min(dBack, dFront, dLeft, dRight);
            if (m === dBack) this.playerPos.z = b.max.z + pRad;
            else if (m === dFront) this.playerPos.z = b.min.z - pRad;
            else if (m === dLeft) this.playerPos.x = b.min.x - pRad;
            else this.playerPos.x = b.max.x + pRad;
          }
        }
      }

      const aimYaw = Math.atan2(-(this.aimWorldPoint.x - this.playerPos.x), -(this.aimWorldPoint.z - this.playerPos.z));
      this.playerYaw = THREE.MathUtils.damp(this.playerYaw, aimYaw, 11, dt);
      this.sideLean = THREE.MathUtils.damp(this.sideLean, 0, 8, dt);

      this.playerAnim = this.reloading
        ? 'reload'
        : Math.hypot(ix, iz) > 0.12
          ? 'run'
          : 'idle';
    }

    // Update nearby cover & transfer target
    this.nearestCover = this.findNearestCover(this.playerPos, 2.75);
    this.transferCover = this.currentCover ? this.findTransferCover(this.currentCover) : null;

    // Aim pitch
    const dy = this.aimWorldPoint.y - 1.35;
    const dist = Math.max(2, Math.hypot(this.aimWorldPoint.x - this.playerPos.x, this.aimWorldPoint.z - this.playerPos.z));
    const aimPitch = THREE.MathUtils.clamp(Math.atan2(dy, dist), -0.45, 0.45);

    if (this.playerRig) {
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.root.rotation.y = this.playerYaw;
      if (this.heroAnim) {
        let locoKey: MixamoAnimKey = 'aimIdle';
        if (this.currentCover) {
          if (this.isPeeking) {
            locoKey = 'aimIdle';
          } else if (this.weaponId === 'pistol' && this.heroAnim.has('pistolKneel')) {
            locoKey = 'pistolKneel';
          } else if (this.heroAnim.has('crouchLookOver') && Math.abs(ix) < 0.1) {
            locoKey = 'crouchLookOver';
          } else {
            locoKey = this.heroAnim.has('crouchCover') ? 'crouchCover' : 'aimIdle';
          }
        } else if (len > 0.12) {
          // Sharp forward<->back reversal triggers real run_turn.fbx
          if (
            this.lastMoveZ !== 0 &&
            Math.sign(iz) !== Math.sign(this.lastMoveZ) &&
            Math.abs(iz) > 0.55 &&
            Math.abs(this.lastMoveZ) > 0.55 &&
            this.heroAnim.has('runTurn') &&
            !this.heroAnim.isLocked()
          ) {
            this.heroAnim.playOneShot('runTurn', 1.5, 0.08, 0.38);
          }
          if (Math.abs(ix) > Math.abs(iz) * 1.15) {
            locoKey = ix < 0 ? 'strafeLeft' : 'strafeRight';
          } else if (iz > 0.15) {
            locoKey = 'runBack';
          } else if (wantsPeek && this.heroAnim.has('rifleWalk')) {
            locoKey = 'rifleWalk';
          } else {
            locoKey = 'run';
          }
        }
        this.lastMoveZ = Math.abs(iz) > 0.25 ? iz : this.lastMoveZ * 0.85;
        this.heroAnim.setLocomotion(locoKey, Math.max(0.8, len * (this.isSprinting ? 1.42 : 1.15)));
        this.heroAnim.update(dt);
        this.updateHeroWeaponGrip();
      } else {
        applyCharacterPose(
          this.playerRig,
          this.playerAnim,
          this.playerAnimTime,
          this.reloading ? 1 - this.reloadTimer / WEAPONS[this.weaponId].reloadTime : 0,
          aimPitch,
          this.sideLean,
          Math.max(0.7, len),
        );
      }
    }

    // Firing
    if (this.isFiring && !this.reloading && this.fireCooldown <= 0) {
      this.firePlayerWeapon();
    }
  }

  private resolveMeleeHit(moveState: PlayerAnimState): void {
    const isCounter = moveState === 'counter';
    const def = isCounter
      ? { dmg: 165, range: 5.2, aoe: false, name: 'Counter Takedown' }
      : MELEE_CHAIN.find((m) => m.state === moveState) ?? MELEE_CHAIN[0];

    // Golden shockwave ring on spinKick / breakdance / counter
    if (def.aoe || isCounter) {
      this.spawnShockwave(this.playerPos.x, 0.15, this.playerPos.z, isCounter ? 0xffa838 : 0xe5b85c, def.range * 0.92);
      this.screenShake = Math.max(this.screenShake, isCounter ? 0.52 : 0.35);
    }

    let hitAny = false;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = e.pos.distanceTo(this.playerPos);
      if (d <= def.range) {
        hitAny = true;
        this.damageEnemy(e, def.dmg, isCounter, true, e.pos.clone().add(_v1.set(0, 1.4, 0)));
        // Knockback
        _v2.subVectors(e.pos, this.playerPos).setY(0).normalize().multiplyScalar(e.archetype === 'boss' ? 1.2 : 3.2);
        e.vel.add(_v2);
        if (e.hp > 0 && e.archetype !== 'boss') {
          e.state = 'stagger';
          e.stateTimer = isCounter ? 0.95 : 0.55;
        }
        if (!def.aoe && !isCounter) break;
      }
    }
    if (hitAny) {
      this.hitMarker = 1;
      this.hitMarkerCrit = isCounter || moveState === 'breakdance';
      this.sound.playImpact(isCounter ? 'crit' : 'flesh');
      if (isCounter) this.armor = Math.min(this.maxArmor, this.armor + 14);
    }
  }

  private firePlayerWeapon(): void {
    const def = WEAPONS[this.weaponId];
    if (this.magAmmo[this.weaponId] <= 0) {
      this.triggerReload();
      return;
    }

    this.magAmmo[this.weaponId] -= 1;
    this.fireCooldown = 1 / def.fireRate;
    this.shotsFired += 1;
    this.recoilKick = Math.min(1, this.recoilKick + def.recoilKick * 12);
    this.screenShake = Math.max(this.screenShake, def.recoilKick * 6.5);
    this.sound.playGunshot(this.weaponId, false);

    // Muzzle flash & world origin at real HK416 / weapon barrel tip
    const origin = new THREE.Vector3();
    if (this.playerRig) {
      if (this.heroLoaded && this.heroMuzzlePoint) {
        this.heroMuzzlePoint.getWorldPosition(origin);
        this.heroMuzzlePoint.getWorldQuaternion(_quat);
        this.playerRig.muzzleFlash.parent?.remove(this.playerRig.muzzleFlash);
        this.scene.add(this.playerRig.muzzleFlash);
        this.playerRig.muzzleFlash.position.copy(origin);
        this.playerRig.muzzleFlash.quaternion.copy(_quat);
        this.playerRig.muzzleFlash.rotateX(-Math.PI / 2);
      } else {
        this.playerRig.muzzlePoint.getWorldPosition(origin);
      }
      this.playerRig.muzzleFlash.visible = true;
      this.playerRig.muzzleFlash.scale.setScalar(def.muzzleScale * (1.05 + Math.random() * 0.4));
      this.playerRig.muzzleFlash.rotateY(Math.random() * Math.PI * 2);
      if (this.playerRig.flashLight) this.playerRig.flashLight.intensity = 5.5;
      this.muzzleFlashTimer = 0.065;
      // Only trigger standing firing recoil kick when stationary so running/strafing clips stay fluid
      const movingFast =
        Math.abs(this.moveVec.x) > 0.25 ||
        Math.abs(this.moveVec.y) > 0.25 ||
        this.keys.has('KeyW') ||
        this.keys.has('KeyA') ||
        this.keys.has('KeyS') ||
        this.keys.has('KeyD');
      if (this.heroAnim && !this.actionState && !this.reloading && !movingFast) {
        this.heroAnim.playOneShot('firing', 1.45, 0.04, 0.06);
      }
      // Eject real brass shell casing from actual receiver ejection port!
      const ejectOrigin = new THREE.Vector3();
      if (this.heroLoaded && this.heroEjectionPoint) {
        this.heroEjectionPoint.getWorldPosition(ejectOrigin);
      } else {
        ejectOrigin.copy(origin);
      }
      this.spawnShell(ejectOrigin, def.shellColor, def.shellSpeed);
    } else {
      origin.copy(this.playerPos).add(_v1.set(0.25, 1.35, -0.5));
    }

    const baseDir = new THREE.Vector3().subVectors(this.aimWorldPoint, origin).normalize();
    const spread = this.isAiming || this.currentCover ? def.aimSpread : def.spread;

    for (let p = 0; p < def.pellets; p++) {
      const dir = baseDir.clone();
      dir.x += (Math.random() - 0.5) * spread;
      dir.y += (Math.random() - 0.5) * spread * 0.7;
      dir.z += (Math.random() - 0.5) * spread;
      dir.normalize();
      this.castPlayerBullet(origin, dir, def);
    }

    if (this.magAmmo[this.weaponId] === 0 && this.reserveAmmo[this.weaponId] > 0) {
      this.triggerReload();
    }
  }

  private castPlayerBullet(origin: THREE.Vector3, dir: THREE.Vector3, def: typeof WEAPONS[WeaponId]): void {
    let bestT = def.range;
    let hitEnemy: EnemyEntity | null = null;
    let isHeadshot = false;
    let hitBarrel: BuiltBarrel | null = null;
    let hitCoverKind: string | null = null;

    // 1. Check enemies (fast sphere/capsule test)
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const scale = e.rig.isBoss ? 1.45 : 1.0;
      const isDucking = e.state === 'cover';
      const headY = isDucking ? 1.05 * scale : 1.72 * scale;
      const bodyY = isDucking ? 0.65 * scale : 1.05 * scale;
      const headRad = (e.rig.isBoss ? 0.38 : 0.32);
      const bodyRad = (e.rig.isBoss ? 0.85 : 0.56);

      // Head test
      _v1.set(e.pos.x, headY, e.pos.z).sub(origin);
      const tHead = _v1.dot(dir);
      if (tHead > 0 && tHead < bestT) {
        const perpSq = _v1.lengthSq() - tHead * tHead;
        if (perpSq <= headRad * headRad) {
          bestT = tHead;
          hitEnemy = e;
          isHeadshot = true;
          hitBarrel = null;
          hitCoverKind = null;
        }
      }

      // Torso test
      _v1.set(e.pos.x, bodyY, e.pos.z).sub(origin);
      const tBody = _v1.dot(dir);
      if (tBody > 0 && tBody < bestT) {
        const perpSq = _v1.lengthSq() - tBody * tBody;
        if (perpSq <= bodyRad * bodyRad) {
          bestT = tBody;
          hitEnemy = e;
          isHeadshot = false;
          hitBarrel = null;
          hitCoverKind = null;
        }
      }
    }

    // 2. Check explosive barrels
    if (this.env) {
      for (const b of this.env.barrels) {
        if (b.exploded) continue;
        _v1.subVectors(b.pos, origin);
        const t = _v1.dot(dir);
        if (t > 0 && t < bestT) {
          const perpSq = _v1.lengthSq() - t * t;
          if (perpSq <= 0.56 * 0.56) {
            bestT = t;
            hitBarrel = b;
            hitEnemy = null;
            hitCoverKind = null;
          }
        }
      }

      // 3. Check cover occlusion (don't block right in front of own cover when peeking)
      const ray = new THREE.Ray(origin, dir);
      for (const cv of this.env.covers) {
        if (this.currentCover === cv && this.isPeeking) continue;
        if (ray.intersectBox(cv.box, _v2)) {
          const d = origin.distanceTo(_v2);
          if (d > 0.6 && d < bestT) {
            bestT = d;
            hitEnemy = null;
            hitBarrel = null;
            hitCoverKind = cv.placement.kind;
          }
        }
      }
    }

    const endPos = _v3.copy(origin).addScaledVector(dir, bestT).clone();
    this.spawnTracer(origin, endPos, def.tracerColor, def.id === 'sniper' ? 0.14 : 0.075);

    if (hitEnemy) {
      this.shotsHit += 1;
      const dmg = Math.round(def.damage * (isHeadshot ? def.headshotMult : 1));
      this.damageEnemy(hitEnemy, dmg, isHeadshot, false, endPos);
      this.hitMarker = 1;
      this.hitMarkerCrit = isHeadshot;
      this.sound.playImpact(isHeadshot ? 'crit' : 'flesh');
      this.spawnBurst(endPos.x, endPos.y, endPos.z, isHeadshot ? this.matSparkYellow : this.matCrimson, isHeadshot ? 8 : 4, 4.2);
    } else if (hitBarrel) {
      this.shotsHit += 1;
      hitBarrel.hp -= def.damage;
      this.spawnBurst(endPos.x, endPos.y, endPos.z, this.matSparkOrange, 6, 4.5);
      this.sound.playImpact('metal');
      if (hitBarrel.hp <= 0) this.explodeBarrel(hitBarrel);
    } else if (hitCoverKind) {
      const metal = hitCoverKind === 'vehicle' || hitCoverKind === 'crate';
      this.spawnBurst(endPos.x, endPos.y, endPos.z, metal ? this.matSparkYellow : this.matDust, 5, 3.4);
      if (!metal) {
        this.spawnDustBurst(endPos.x, endPos.y, endPos.z, 1.7);
      }
      this.sound.playImpact(metal ? 'metal' : 'sand');
    }
  }

  private damageEnemy(e: EnemyEntity, dmg: number, isCrit: boolean, isMelee: boolean, hitPos: THREE.Vector3): void {
    if (e.state === 'dead') return;
    e.hp = Math.max(0, e.hp - dmg);
    e.hitFlash = 1.0;

    // Floating hit text projected to screen
    this.addFloatingHit(
      hitPos,
      isCrit ? `${dmg}!` : `${dmg}`,
      isMelee ? (isCrit ? 'counter' : 'melee') : isCrit ? 'crit' : 'normal',
    );

    if (e.hp <= 0) {
      e.state = 'dead';
      e.deadTimer = 0;
      this.kills += 1;
      if (isMelee) this.meleeKills += 1;
      if (isCrit && !isMelee) this.headshots += 1;
      this.combo += 1;
      this.comboTimer = 4.5;
      const basePts = e.archetype === 'boss' ? 1200 : e.archetype === 'suppressor' ? 200 : 120;
      const bonus = (isCrit ? 1.5 : 1) * (isMelee ? 1.35 : 1);
      this.score += Math.round(basePts * bonus * (1 + Math.min(4, this.combo - 1) * 0.25));
      this.spawnBurst(e.pos.x, 1.1, e.pos.z, this.matDust, 9, 3.8);
      this.spawnSandBurst(e.pos.x, e.pos.z, e.archetype === 'boss' ? 5.2 : 2.3);
      this.sound.playBodyFall(isMelee || isCrit, e.pos.distanceTo(this.playerPos));
      e.animCtrl?.play('death', 0.12, true);
      if (e.rig.telegraphRing) (e.rig.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0;
      if (e.archetype === 'boss') {
        this.sound.playExplosion();
        this.spawnShockwave(e.pos.x, 0.2, e.pos.z, 0xff7b29, 7.5);
        this.screenShake = 0.85;
      }
    } else if (isMelee || isCrit) {
      e.animCtrl?.play('hitreact', 0.08, true);
    }
  }

  private explodeBarrel(barrel: BuiltBarrel): void {
    if (barrel.exploded) return;
    barrel.exploded = true;
    barrel.mesh.visible = false;
    this.sound.playExplosion();
    this.screenShake = Math.max(this.screenShake, 0.78);
    this.spawnShockwave(barrel.pos.x, 0.2, barrel.pos.z, 0xff7a29, 6.2);
    this.spawnBurst(barrel.pos.x, 0.9, barrel.pos.z, this.matSparkOrange, 18, 7.5);
    this.spawnBurst(barrel.pos.x, 1.2, barrel.pos.z, this.matSmoke, 12, 4.2);
    this.spawnDustBurst(barrel.pos.x, 1.4, barrel.pos.z, 6.2);
    this.spawnSandBurst(barrel.pos.x, barrel.pos.z, 5.2);

    const blastRadius = 6.5;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = e.pos.distanceTo(barrel.pos);
      if (d <= blastRadius) {
        const dmg = Math.round(180 * (1 - d / (blastRadius + 2)));
        this.damageEnemy(e, dmg, true, false, e.pos.clone().add(_v1.set(0, 1.4, 0)));
        this.addFloatingHit(e.pos.clone().add(_v1.set(0, 2.0, 0)), 'BLAST', 'explosion');
      }
    }
  }

  private updateEnemies(dt: number): void {
    const aliveBoss = this.enemies.find((e) => e.archetype === 'boss' && e.state !== 'dead');

    for (const e of this.enemies) {
      e.animTime += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
      e.rig.setHitFlash(e.hitFlash);

      if (e.state === 'dead') {
        e.deadTimer += dt;
        if (e.animCtrl) {
          e.animCtrl.update(dt);
        } else {
          applyCharacterPose(e.rig, 'dead', e.animTime, Math.min(1, e.deadTimer * 2.2));
        }
        if (e.deadTimer > 4.2) e.rig.root.visible = false;
        continue;
      }
      if (e.animCtrl) {
        const clip =
          e.state === 'cover'
            ? 'duck'
            : e.state === 'stagger'
              ? 'hitreact'
              : e.state === 'rush' || e.state === 'flank' || e.state === 'advance'
                ? 'run_shoot'
                : e.state === 'peek'
                  ? 'idle_shoot'
                  : 'idle';
        e.animCtrl.play(clip, 0.16);
        e.animCtrl.update(dt);
      }

      // Apply knockback velocity decay
      if (e.vel.lengthSq() > 0.01) {
        e.pos.addScaledVector(e.vel, dt);
        e.vel.multiplyScalar(Math.exp(-8 * dt));
        e.pos.x = THREE.MathUtils.clamp(e.pos.x, -this.mission.corridorHalfWidth + 1, this.mission.corridorHalfWidth - 1);
      }

      const toPlayer = _v1.subVectors(this.playerPos, e.pos).setY(0);
      const dist = toPlayer.length();
      const targetYaw = Math.atan2(-toPlayer.x, -toPlayer.z);
      e.yaw = THREE.MathUtils.damp(e.yaw, targetYaw, 6, dt);
      e.rig.root.position.copy(e.pos);
      e.rig.root.rotation.y = e.yaw;

      // Hide telegraph ring by default
      if (e.rig.telegraphRing) {
        const mat = e.rig.telegraphRing.material as THREE.MeshBasicMaterial;
        mat.opacity = e.state === 'telegraph' ? 0.85 : 0;
        if (e.state === 'telegraph') {
          const pulse = 1 + Math.sin(e.animTime * 18) * 0.14;
          e.rig.telegraphRing.scale.setScalar(pulse);
        }
      }

      // --- BOSS AI ---
      if (e.archetype === 'boss') {
        const hpRatio = e.hp / e.maxHp;
        if (hpRatio < 0.65 && e.bossPhase === 1) {
          e.bossPhase = 2;
          this.showBanner('Phase 2', 'Iron Dune Enraged · Reinforcements Incoming', 2.2);
          this.spawnBossReinforcements(e);
        } else if (hpRatio < 0.3 && e.bossPhase === 2) {
          e.bossPhase = 3;
          this.showBanner('Final Phase', 'Overdrive Barrage Active', 2.2);
        }
        if (e.rig.coreMat) {
          e.rig.coreMat.emissiveIntensity = e.state === 'reload' ? 3.2 : 1.1;
          e.rig.coreMat.color.setHex(e.state === 'reload' ? 0xffe066 : 0xff5a26);
        }
        e.stateTimer -= dt;
        e.fireCooldown -= dt;
        if (e.state === 'advance') {
          e.telegraphLabel = '';
          const desiredX = Math.sin(e.animTime * 0.7) * 5.2;
          e.pos.x = THREE.MathUtils.damp(e.pos.x, desiredX, 1.4, dt);
          applyCharacterPose(e.rig, 'coverPeek', e.animTime, 0);
          if (e.fireCooldown <= 0) {
            e.fireCooldown = e.bossPhase === 3 ? 0.22 : 0.34;
            this.fireEnemyShot(e, true);
          }
          if (e.stateTimer <= 0) {
            e.state = e.bossPhase >= 2 && Math.random() > 0.42 ? 'telegraph' : 'reload';
            e.stateTimer = e.state === 'telegraph' ? 1.25 : 2.1;
            e.telegraphLabel = e.state === 'telegraph' ? 'COUNTER CHARGE!' : 'CORE EXPOSED';
          }
        } else if (e.state === 'telegraph') {
          applyCharacterPose(e.rig, 'run', e.animTime, 0, 0, 0, 1.3);
          const dir = toPlayer.normalize();
          if (dist > 3.6) e.pos.addScaledVector(dir, 5.2 * dt);
          if (e.stateTimer <= 0) {
            if (dist < 4.4) this.damagePlayer(26, false);
            e.state = 'reload';
            e.stateTimer = 2.0;
            e.telegraphLabel = 'CORE EXPOSED';
          }
        } else if (e.state === 'reload') {
          applyCharacterPose(e.rig, 'hurt', e.animTime, 0.3);
          e.pos.z = THREE.MathUtils.damp(e.pos.z, this.mission.zones[this.zoneIndex].zEnemyLine, 1.8, dt);
          if (e.stateTimer <= 0) {
            e.state = 'advance';
            e.stateTimer = e.bossPhase === 3 ? 3.2 : 4.2;
          }
        }
        if (e.bruteMesh) {
          const lunge = e.state === 'telegraph' ? 0.16 : 0.04;
          e.bruteMesh.position.y = Math.abs(Math.sin(e.animTime * (e.state === 'telegraph' ? 9 : 2.6))) * lunge;
          e.bruteMesh.rotation.z = Math.sin(e.animTime * 2.2) * (e.state === 'reload' ? 0.12 : 0.03);
        }
        continue;
      }

      // --- Regular Enemy AI ---
      e.stateTimer -= dt;
      e.fireCooldown -= dt;

      if (e.state === 'stagger') {
        applyCharacterPose(e.rig, 'hurt', e.animTime, 0.6);
        if (e.stateTimer <= 0) {
          e.state = e.archetype === 'rusher' ? 'rush' : e.cover ? 'cover' : 'advance';
          e.stateTimer = 1.0;
        }
        continue;
      }

      if (e.archetype === 'rusher') {
        if (dist > 3.4) {
          const dir = toPlayer.normalize();
          e.pos.addScaledVector(dir, (aliveBoss ? 3.6 : 4.1) * dt);
          applyCharacterPose(e.rig, 'run', e.animTime, 0, 0, 0, 1.15);
        } else {
          if (e.state !== 'telegraph') {
            e.state = 'telegraph';
            e.stateTimer = 0.78;
          }
          applyCharacterPose(e.rig, 'punch', e.animTime, 1 - Math.max(0, e.stateTimer / 0.78));
          if (e.stateTimer <= 0) {
            this.damagePlayer(14, false);
            e.state = 'stagger';
            e.stateTimer = 0.9;
          }
        }
        continue;
      }

      if (e.state === 'cover') {
        applyCharacterPose(e.rig, 'coverIdle', e.animTime, 0);
        if (e.stateTimer <= 0) {
          e.state = 'peek';
          e.stateTimer = e.archetype === 'suppressor' ? 2.6 : 1.5 + Math.random() * 0.9;
          e.burstLeft = e.archetype === 'suppressor' ? 8 : 3;
        }
      } else if (e.state === 'peek') {
        applyCharacterPose(e.rig, 'coverPeek', e.animTime, 0, 0, e.sideOffset > 0 ? 0.45 : -0.45);
        if (e.fireCooldown <= 0 && e.burstLeft > 0) {
          this.fireEnemyShot(e, false);
          e.burstLeft -= 1;
          e.fireCooldown = e.archetype === 'suppressor' ? 0.22 : 0.34;
        }
        if (e.stateTimer <= 0 || e.burstLeft <= 0) {
          if (e.archetype === 'flanker' && Math.random() > 0.38) {
            e.state = 'flank';
            e.stateTimer = 1.6;
            e.sideOffset = e.pos.x > 0 ? -1 : 1;
          } else {
            e.state = e.cover ? 'cover' : 'advance';
            e.stateTimer = e.cover ? 1.1 + Math.random() * 1.1 : 1.4;
          }
        }
      } else if (e.state === 'flank') {
        e.pos.x = THREE.MathUtils.clamp(
          e.pos.x + e.sideOffset * 3.8 * dt,
          -this.mission.corridorHalfWidth + 1.5,
          this.mission.corridorHalfWidth - 1.5,
        );
        if (dist > 11) e.pos.z += 1.4 * dt;
        applyCharacterPose(e.rig, 'run', e.animTime, 0, 0, 0, 1.0);
        if (e.stateTimer <= 0) {
          e.state = 'peek';
          e.stateTimer = 1.5;
          e.burstLeft = 3;
        }
      } else {
        // Advance slightly while shooting
        if (dist > 10) {
          e.pos.z += 1.9 * dt;
        }
        applyCharacterPose(e.rig, 'idle', e.animTime, 0);
        if (e.fireCooldown <= 0) {
          this.fireEnemyShot(e, false);
          e.fireCooldown = 1.05 + Math.random() * 0.6;
        }
        if (e.stateTimer <= 0) {
          e.state = 'peek';
          e.stateTimer = 1.3;
          e.burstLeft = 3;
        }
      }
    }
  }

  private spawnBossReinforcements(boss: EnemyEntity): void {
    if (!this.mats) return;
    for (const side of [-1, 1]) {
      const rig = createCharacterRig('rusher', this.mats.contactShadow, false);
      const pos = new THREE.Vector3(side * 6.5, 0, boss.pos.z + 2.5);
      rig.root.position.copy(pos);
      this.scene.add(rig.root);
      this.enemies.push({
        id: this.nextEnemyId++,
        archetype: 'rusher',
        rig,
        pos,
        vel: new THREE.Vector3(),
        yaw: Math.PI,
        hp: 70,
        maxHp: 70,
        cover: null,
        state: 'rush',
        stateTimer: 1,
        fireCooldown: 1,
        burstLeft: 0,
        animTime: 0,
        deadTimer: 0,
        hitFlash: 0,
        sideOffset: side,
        bossPhase: 1,
        bossChargeTarget: new THREE.Vector3(),
        reinforcementsCalled: false,
        telegraphLabel: '',
      });
    }
    this.zoneEnemiesTotal += 2;
  }

  private fireEnemyShot(e: EnemyEntity, isBoss: boolean): void {
    const origin = new THREE.Vector3();
    e.rig.muzzlePoint.getWorldPosition(origin);
    const target = _v1.set(
      this.playerPos.x + (Math.random() - 0.5) * (isBoss ? 1.5 : 1.1),
      this.currentCover && !this.isPeeking ? 0.65 : 1.25,
      this.playerPos.z,
    );
    const dir = _v2.subVectors(target, origin).normalize();

    const shotDist = e.pos.distanceTo(this.playerPos);
    if (isBoss) this.sound.playBossHeavyShot(shotDist);
    else this.sound.playGunshot(e.archetype === 'suppressor' ? 'carbine' : 'smg', true, shotDist);

    // Check if player cover absorbs it!
    const playerProtected = this.currentCover && !this.isPeeking;
    if (playerProtected && this.currentCover) {
      const end = target.clone();
      end.z = this.currentCover.box.min.z;
      end.y = Math.min(this.currentCover.placement.height * 0.85, end.y + 0.25);
      this.spawnTracer(origin, end, isBoss ? 0xff6b35 : 0xffaa66, 0.09);
      this.spawnBurst(end.x, end.y, end.z, this.matDust, 4, 2.8);
      this.suppressed = Math.min(1, this.suppressed + (e.archetype === 'suppressor' || isBoss ? 0.28 : 0.16));
      return;
    }

    this.spawnTracer(origin, target, isBoss ? 0xff5a2e : 0xffa65c, 0.09);

    // Hit chance depends on player moving/dodging/peeking
    const dodgeReduction = this.invulnTimer > 0 ? 0 : this.isPeeking ? 0.52 : 0.44;
    if (Math.random() < dodgeReduction) {
      this.damagePlayer(isBoss ? 12 : e.archetype === 'suppressor' ? 7 : 6, true);
    } else {
      this.suppressed = Math.min(1, this.suppressed + 0.14);
    }
  }

  private damagePlayer(amount: number, suppress: boolean): void {
    if (this.invulnTimer > 0 || this.phase !== 'playing') return;
    let remaining = this.blockTimer > 0 ? Math.max(2, Math.ceil(amount * 0.35)) : amount;
    if (this.armor > 0) {
      const absorb = Math.min(this.armor, Math.ceil(remaining * 0.55));
      this.armor -= absorb;
      remaining -= absorb;
    }
    this.health = Math.max(0, this.health - remaining);
    this.healthRegenDelay = 3.2;
    this.damageFlash = this.blockTimer > 0 ? 0.35 : 0.9;
    this.screenShake = Math.max(this.screenShake, this.blockTimer > 0 ? 0.14 : 0.3);
    if (suppress) this.suppressed = Math.min(1, this.suppressed + 0.22);
    this.sound.playHurt();

    if (this.health <= 0) {
      this.phase = 'defeat';
      this.isFiring = false;
      this.playerAnimTime = 0;
      const deathPool: MixamoAnimKey[] = ['deathFront', 'deathBack', 'deathLeft', 'deathRight', 'death'];
      this.defeatAnimKey = deathPool[Math.floor(Math.random() * deathPool.length)];
      this.showBanner('Mission Failed', 'Regroup and assault again', 4.0);
      this.pushHud(true);
    }
  }

  private checkZoneCleared(): void {
    const alive = this.enemies.filter((e) => e.state !== 'dead').length;
    if (alive > 0) return;

    const nextIdx = this.zoneIndex + 1;
    if (nextIdx < this.mission.zones.length) {
      this.zoneIndex = nextIdx;
      this.currentCover = null;
      this.actionState = null;
      this.health = Math.min(this.maxHealth, this.health + 38);
      this.armor = Math.min(this.maxArmor, this.armor + 24);
      // Refill a bit of reserve ammo
      WEAPON_LIST.forEach((w) => {
        this.reserveAmmo[w.id] = Math.min(w.reserveStart, this.reserveAmmo[w.id] + Math.round(w.magSize * 1.2));
      });
      this.spawnZoneEnemies(nextIdx);
      this.advanceStartZ = this.playerPos.z;
      this.advanceEndZ = this.mission.zones[nextIdx].zAnchor + 1.4;
      this.advanceTimer = 0;
      this.phase = 'advancing';
      this.sound.playZoneClear();
      if (nextIdx === this.mission.zones.length - 1) {
        this.sound.startMusic('adrenaline');
      }
      this.showBanner('Sector Clear', `Advancing to ${this.mission.zones[nextIdx].label}`, 2.1);
      this.pushHud(true);
    } else {
      // Mission Victory!
      this.phase = 'victory';
      this.isFiring = false;
      this.victoryAnimKey = Math.random() > 0.45 ? 'taunt' : 'breakdanceFreeze';
      this.sound.playZoneClear();
      this.sound.setMusicDucked(true);
      const stars = this.computeStars();
      this.savedData = recordMissionCompletion(
        this.mission.id,
        this.score,
        stars,
        Math.round(this.elapsedSec),
        this.kills,
        this.meleeKills,
      );
      this.showBanner('Mission Complete', `${this.mission.title} Secured`, 5.0);
      this.pushHud(true);
    }
  }

  private computeStars(): number {
    let s = 1;
    if (this.health >= 45 || this.meleeKills >= 2) s += 1;
    if (this.score >= 1600 || this.elapsedSec <= 135) s += 1;
    return s;
  }

  private findNearestCover(pos: THREE.Vector3, maxDist: number): BuiltCover | null {
    if (!this.env) return null;
    const zone = this.mission.zones[this.zoneIndex];
    let best: BuiltCover | null = null;
    let bestD = maxDist;
    for (const cv of this.env.covers) {
      if (cv.playerSnapZ < zone.zMaxAdvance - 1.5 || cv.playerSnapZ > zone.zStart + 3.5) continue;
      const d = Math.hypot(pos.x - cv.placement.x, pos.z - cv.playerSnapZ);
      if (d < bestD) {
        bestD = d;
        best = cv;
      }
    }
    return best;
  }

  private findTransferCover(from: BuiltCover): BuiltCover | null {
    if (!this.env) return null;
    const zone = this.mission.zones[this.zoneIndex];
    let best: BuiltCover | null = null;
    let bestScore = Infinity;
    for (const cv of this.env.covers) {
      if (cv === from) continue;
      if (cv.playerSnapZ < zone.zMaxAdvance - 1 || cv.playerSnapZ > zone.zStart + 3.5) continue;
      const dx = cv.placement.x - from.placement.x;
      const dz = cv.playerSnapZ - from.playerSnapZ;
      const d = Math.hypot(dx, dz);
      if (d < 2.2 || d > 11.5) continue;
      // Bias slightly toward lateral or forward nodes
      const score = d + (dz > 2 ? 4 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = cv;
      }
    }
    return best;
  }

  private findNearestEnemy(maxDist: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const d = e.pos.distanceTo(this.playerPos);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private updateCoverMarkers(): void {
    const showNear = !this.currentCover && this.nearestCover;
    this.coverMarker.visible = Boolean(showNear);
    if (showNear && this.nearestCover) {
      this.coverMarker.position.set(this.nearestCover.placement.x, 0.04, this.nearestCover.playerSnapZ);
      const s = 1 + Math.sin(this.playerAnimTime * 5) * 0.08;
      this.coverMarker.scale.setScalar(s);
    }

    const showTx = Boolean(this.currentCover && this.transferCover);
    this.transferMarker.visible = showTx;
    if (showTx && this.transferCover) {
      this.transferMarker.position.set(this.transferCover.placement.x, 0.04, this.transferCover.playerSnapZ);
    }
  }

  // --- FX Spawners ---

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number, maxLife: number): void {
    const dist = start.distanceTo(end);
    if (dist < 0.2) return;
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(this.geoTracer, mat);
    mesh.scale.set(1, 1, Math.min(dist, 5.5));
    mesh.position.lerpVectors(start, end, 0.5);
    mesh.lookAt(end);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: maxLife, maxLife });
  }

  private spawnShell(origin: THREE.Vector3, color: number, speed: number): void {
    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.92,
      roughness: 0.22,
      emissive: 0x3b2a0a,
      emissiveIntensity: 0.45,
    });
    const geo =
      this.weaponId === 'sniper'
        ? this.bulletCasingGeos['50bmg'] ?? this.geoShell
        : this.weaponId === 'pistol' || this.weaponId === 'smg'
          ? this.bulletCasingGeos['9mm'] ?? this.geoShell
          : this.weaponId === 'shotgun'
            ? this.geoShell
            : this.bulletCasingGeos['556'] ?? this.geoShell;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.scale.setScalar(1.35);
    this.scene.add(mesh);
    const vel = new THREE.Vector3(speed * (0.68 + Math.random() * 0.42), 2.8 + Math.random() * 1.4, (Math.random() - 0.5) * 1.2);
    vel.applyAxisAngle(_up, this.playerYaw);
    this.shells.push({
      mesh,
      vel,
      angVel: new THREE.Vector3(Math.random() * 18, Math.random() * 14, Math.random() * 18),
      life: 1.8,
      clinked: false,
    });
  }

  private spawnBurst(x: number, y: number, z: number, mat: THREE.Material, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.geoParticle, mat);
      mesh.position.set(x, y, z);
      const s = 0.65 + Math.random() * 0.95;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          0.9 + Math.random() * speed * 0.8,
          (Math.random() - 0.5) * speed,
        ),
        life: 0.28 + Math.random() * 0.26,
        maxLife: 0.5,
        gravity: mat === this.matSmoke ? -1.4 : 11,
        grow: mat === this.matSmoke ? 2.6 : 0,
      });
    }
  }

  private spawnShockwave(x: number, y: number, z: number, color: number, maxScale: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.geoRing, mat);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: 0.42, maxLife: 0.42, maxScale });
  }

  private updateFX(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
      s.life -= dt;
      s.vel.y -= 14 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.angVel.x * dt;
      s.mesh.rotation.y += s.angVel.y * dt;
      if (s.mesh.position.y < 0.04) {
        s.mesh.position.y = 0.04;
        s.vel.y = Math.abs(s.vel.y) * 0.38;
        s.vel.x *= 0.65;
        s.vel.z *= 0.65;
        if (!s.clinked) {
          s.clinked = true;
          this.sound.playShellClink(this.weaponId === 'shotgun');
        }
      }
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.shells.splice(i, 1);
      }
    }

    // Update animated sand_kick_sheet_2048.png flipbook bursts
    for (let i = this.sandBursts.length - 1; i >= 0; i--) {
      const sb = this.sandBursts[i];
      sb.life -= dt;
      if (sb.life <= 0) {
        this.scene.remove(sb.mesh);
        sb.mat.dispose();
        this.sandBursts.splice(i, 1);
      } else {
        const progress = 1 - sb.life / sb.maxLife;
        const totalFrames = sb.cols * sb.rows;
        const frame = Math.min(totalFrames - 1, Math.floor(progress * totalFrames));
        const col = frame % sb.cols;
        const row = sb.rows - 1 - Math.floor(frame / sb.cols);
        if (sb.mat.map) {
          sb.mat.map.offset.set(col / sb.cols, row / sb.rows);
        }
        sb.mat.opacity = Math.max(0, (1 - progress) * 0.92);
        sb.mesh.quaternion.copy(this.camera.quaternion);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.grow > 0) p.mesh.scale.addScalar(p.grow * dt);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const w = this.shockwaves[i];
      w.life -= dt;
      if (w.life <= 0) {
        this.scene.remove(w.mesh);
        (w.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const p = 1 - w.life / w.maxLife;
        w.mesh.scale.setScalar(1 + p * w.maxScale);
        (w.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
      }
    }
  }

  private addFloatingHit(worldPos: THREE.Vector3, text: string, kind: HudHitIndicator['kind']): void {
    _v1.copy(worldPos).project(this.camera);
    if (_v1.z > 1) return;
    const x = (_v1.x * 0.5 + 0.5) * 100;
    const y = (-_v1.y * 0.5 + 0.5) * 100;
    this.floatingHits.push({ id: this.nextHitId++, text, x, y, kind, age: 0 });
    if (this.floatingHits.length > 10) this.floatingHits.shift();
  }

  private updateFloatingHits(rawDt: number): void {
    for (let i = this.floatingHits.length - 1; i >= 0; i--) {
      const h = this.floatingHits[i];
      h.age += rawDt;
      h.y -= rawDt * 14;
      if (h.age > 0.72) this.floatingHits.splice(i, 1);
    }
  }

  // --- Camera Rig ---

  private updateMenuCamera(): void {
    const r = 7.4;
    const x = this.playerPos.x + Math.sin(this.menuOrbitAngle) * r * 0.65 + 1.8;
    const z = this.playerPos.z + Math.cos(this.menuOrbitAngle) * 3.5 + 4.4;
    _camTarget.set(x, 2.35 + Math.sin(this.menuOrbitAngle * 2) * 0.25, z);
    this.camera.position.lerp(_camTarget, 0.06);
    _camLook.set(this.playerPos.x - 0.6, 1.35, this.playerPos.z - 8.5);
    this.camera.lookAt(_camLook);
  }

  private updateEndCamera(): void {
    _camTarget.set(
      this.playerPos.x + Math.sin(this.menuOrbitAngle) * 5.2,
      2.8,
      this.playerPos.z + Math.cos(this.menuOrbitAngle) * 5.2,
    );
    this.camera.position.lerp(_camTarget, 0.05);
    this.camera.lookAt(this.playerPos.x, 1.15, this.playerPos.z);
  }

  private updateCamera(rawDt: number): void {
    const def = WEAPONS[this.weaponId];
    const aiming = this.isAiming || this.isFiring;

    // Dramatic action sweep for Breakdance / Counter!
    if (this.actionCamTimer > 0) {
      _camTarget.set(this.playerPos.x + 2.8, 2.45, this.playerPos.z + 5.8);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTarget.x, 6, rawDt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTarget.y, 6, rawDt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTarget.z, 6, rawDt);
      this.camera.lookAt(this.playerPos.x, 1.15, this.playerPos.z - 2.0);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 58, 7, rawDt);
      this.camera.updateProjectionMatrix();
      return;
    }

    const shoulderX = this.sideLean < -0.15 ? -1.3 : 1.32;
    const heightY = this.currentCover && !this.isPeeking ? 1.98 : aiming ? 2.15 : 2.55;
    const distZ = aiming ? 4.1 : 5.45;
    const targetFov = aiming ? def.cameraFovAim : 54;

    const sx = (Math.random() - 0.5) * this.screenShake * 0.32;
    const sy = (Math.random() - 0.5) * this.screenShake * 0.25 + this.recoilKick * 0.14;

    _camTarget.set(this.playerPos.x + shoulderX * 0.92 + sx, heightY + sy, this.playerPos.z + distZ);
    // Prevent over-the-shoulder camera from clipping through corridor walls
    const camLimitX = Math.max(2, this.mission.corridorHalfWidth - 0.65);
    _camTarget.x = THREE.MathUtils.clamp(_camTarget.x, -camLimitX, camLimitX);
    _camTarget.y = Math.max(1.25, _camTarget.y);
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTarget.x, 8.5, rawDt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTarget.y, 8.5, rawDt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTarget.z, 8.5, rawDt);

    _quat.setFromUnitVectors(_up, _up); // keep helper touched
    _camLook.set(
      THREE.MathUtils.lerp(this.playerPos.x, this.aimWorldPoint.x, 0.34),
      1.35 + (this.aimWorldPoint.y - 1.35) * 0.25 + this.recoilKick * 0.35,
      this.playerPos.z - 14.5,
    );
    this.camera.lookAt(_camLook);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, rawDt);
    this.camera.updateProjectionMatrix();
    this.sunLight.target.position.set(this.playerPos.x, 0, this.playerPos.z - 12);
  }

  private showBanner(text: string, sub: string, duration: number): void {
    this.bannerText = text;
    this.bannerSub = sub;
    this.bannerTimer = duration;
  }

  // --- HUD Snapshot ---

  private pushHud(force: boolean): void {
    void force;
    const zone = this.mission.zones[this.zoneIndex] ?? this.mission.zones[0];
    const aliveEnemies = this.enemies.filter((e) => e.state !== 'dead');
    const boss = aliveEnemies.find((e) => e.archetype === 'boss');
    const nearEnemy = this.findNearestEnemy(4.4);
    const counterEnemy = aliveEnemies.find(
      (e) => e.state === 'telegraph' && e.pos.distanceTo(this.playerPos) < (e.archetype === 'boss' ? 6.5 : 5.2),
    );
    const vaultTarget = this.currentCover ?? this.nearestCover;
    const canVault = Boolean(
      vaultTarget &&
        vaultTarget.placement.vaultable &&
        this.playerPos.distanceTo(_v1.set(vaultTarget.placement.x, 0, vaultTarget.playerSnapZ)) < 2.6,
    );

    // Contextual world-space prompts
    const prompts: WorldPrompt[] = [];
    if (this.phase === 'playing') {
      if (counterEnemy) {
        _v2.set(counterEnemy.pos.x, counterEnemy.rig.isBoss ? 2.4 : 2.1, counterEnemy.pos.z).project(this.camera);
        if (_v2.z < 1) {
          prompts.push({
            visible: true,
            label: 'Counter Takedown',
            keyHint: 'F',
            x: (_v2.x * 0.5 + 0.5) * 100,
            y: (-_v2.y * 0.5 + 0.5) * 100,
            kind: 'counter',
          });
        }
      } else if (nearEnemy) {
        _v2.set(nearEnemy.pos.x, nearEnemy.rig.isBoss ? 2.4 : 2.1, nearEnemy.pos.z).project(this.camera);
        if (_v2.z < 1) {
          prompts.push({
            visible: true,
            label: MELEE_CHAIN[this.meleeStep % MELEE_CHAIN.length].name,
            keyHint: 'F',
            x: (_v2.x * 0.5 + 0.5) * 100,
            y: (-_v2.y * 0.5 + 0.5) * 100,
            kind: 'melee',
          });
        }
      }
      if (!this.currentCover && this.nearestCover) {
        _v2.set(this.nearestCover.placement.x, this.nearestCover.placement.height + 0.5, this.nearestCover.placement.z).project(this.camera);
        if (_v2.z < 1) {
          prompts.push({
            visible: true,
            label: 'Take Cover',
            keyHint: 'E',
            x: (_v2.x * 0.5 + 0.5) * 100,
            y: (-_v2.y * 0.5 + 0.5) * 100,
            kind: 'cover',
          });
        }
      } else if (this.currentCover && this.transferCover) {
        _v2.set(this.transferCover.placement.x, this.transferCover.placement.height + 0.45, this.transferCover.placement.z).project(this.camera);
        if (_v2.z < 1) {
          prompts.push({
            visible: true,
            label: 'Move Cover',
            keyHint: 'E',
            x: (_v2.x * 0.5 + 0.5) * 100,
            y: (-_v2.y * 0.5 + 0.5) * 100,
            kind: 'transfer',
          });
        }
      }
    }

    const def = WEAPONS[this.weaponId];
    const rec = this.savedData.missionRecords[this.mission.id];

    this.onHudUpdate({
      phase: this.phase,
      missionIndex: this.mission.index,
      missionTitle: this.mission.title,
      missionLocation: this.mission.location,
      zoneIndex: this.zoneIndex,
      zoneCount: this.mission.zones.length,
      zoneObjective: zone.objective,
      enemiesRemaining: aliveEnemies.length,
      enemiesTotalZone: this.zoneEnemiesTotal,
      health: Math.ceil(this.health),
      maxHealth: this.maxHealth,
      armor: Math.ceil(this.armor),
      maxArmor: this.maxArmor,
      suppressed: this.suppressed,
      inCover: Boolean(this.currentCover),
      isPeeking: this.isPeeking,
      coverKind: this.currentCover?.placement.kind ?? null,
      canVault,
      canCover: Boolean(this.nearestCover),
      canTransferCover: Boolean(this.currentCover && this.transferCover),
      canMelee: Boolean(nearEnemy),
      canCounter: Boolean(counterEnemy),
      meleeComboLabel: this.meleeMoveLabel,
      dodgeCooldown: Math.min(1, this.dodgeCooldown / 1.15),
      weaponId: this.weaponId,
      weaponName: def.name,
      ammoInMag: this.magAmmo[this.weaponId],
      magSize: def.magSize,
      reserveAmmo: this.reserveAmmo[this.weaponId],
      reloading: this.reloading,
      reloadProgress: this.reloading ? 1 - this.reloadTimer / def.reloadTime : 0,
      score: this.score,
      combo: this.combo,
      comboTimer: Math.min(1, this.comboTimer / 4.5),
      kills: this.kills,
      meleeKills: this.meleeKills,
      headshots: this.headshots,
      accuracy: this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0,
      elapsedSec: Math.floor(this.elapsedSec),
      bossActive: Boolean(boss),
      bossName: 'Iron Dune Juggernaut',
      bossHealth: boss ? Math.ceil(boss.hp) : 0,
      bossMaxHealth: boss ? boss.maxHp : 1,
      bossPhase: boss ? boss.bossPhase : 1,
      bossTelegraph: boss ? boss.telegraphLabel : '',
      hitMarker: this.hitMarker,
      hitMarkerCrit: this.hitMarkerCrit,
      damageFlash: this.damageFlash,
      aiming: this.isAiming || this.isFiring,
      crosshairX: this.pointerX * 100,
      crosshairY: this.pointerY * 100,
      muted: this.sound.isMuted(),
      bannerText: this.bannerText,
      bannerSub: this.bannerSub,
      bannerAlpha: Math.min(1, this.bannerTimer * 1.6),
      prompts,
      floatingHits: [...this.floatingHits],
      unlockedWeapons: this.savedData.unlockedWeapons,
      bestScoreForMission: rec?.bestScore ?? 0,
      starsEarned: this.phase === 'victory' ? this.computeStars() : rec?.bestStars ?? 0,
      heroReady: this.heroReady,
      loadingLabel: this.loadingLabel,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.rafId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('contextmenu', this.onContextMenu);
    el.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearEntitiesAndFx();
    this.env?.dispose();
    this.mats?.dispose();
    this.playerRig?.dispose();
    this.geoTracer.dispose();
    this.geoShell.dispose();
    this.geoParticle.dispose();
    this.geoRing.dispose();
    this.matSparkYellow.dispose();
    this.matSparkOrange.dispose();
    this.matDust.dispose();
    this.matCrimson.dispose();
    this.matSmoke.dispose();
    this.heroAnim?.dispose();
    this.heroLoaded?.dispose();
    this.assets.dispose();
    this.sound.dispose();
    this.geoSandPlane.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
  }

  private spawnSandBurst(x: number, z: number, scale = 2.5): void {
    if (!this.sandFlipbookTex) return;
    // Verified 8x8 flipbook grid in sand_kick_sheet_2048.png (64 frames)
    const cols = 8;
    const rows = 8;
    const tex = this.sandFlipbookTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1 / cols, 1 / rows);
    tex.offset.set(0, (rows - 1) / rows);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.geoSandPlane, mat);
    mesh.position.set(x, scale * 0.42, z);
    mesh.scale.setScalar(scale * 0.58);
    this.scene.add(mesh);
    this.sandBursts.push({ mesh, life: 0.58, maxLife: 0.58, cols, rows, mat });
  }

  private spawnDustBurst(x: number, y: number, z: number, scale = 2.2): void {
    if (this.dustBurstTex) {
      // Verified 4x4 additive dust burst flipbook in dust_burst_flipbook.png (16 frames)
      const cols = 4;
      const rows = 4;
      const tex = this.dustBurstTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(1 / cols, 1 / rows);
      tex.offset.set(0, (rows - 1) / rows);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: 0xe6c89c,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geoSandPlane, mat);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(scale * 0.52);
      this.scene.add(mesh);
      this.sandBursts.push({ mesh, life: 0.44, maxLife: 0.44, cols, rows, mat, additive: true });
    } else if (this.dustCloudTex) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.dustCloudTex,
        color: 0xdcc098,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geoSandPlane, mat);
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(scale * 0.45);
      this.scene.add(mesh);
      this.sandBursts.push({ mesh, life: 0.4, maxLife: 0.4, cols: 1, rows: 1, mat, additive: true });
    }
  }
}
