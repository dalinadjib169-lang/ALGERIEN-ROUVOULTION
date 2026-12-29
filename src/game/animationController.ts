import * as THREE from 'three';
import { MixamoAnimKey } from './assetLoader';

const ONE_SHOT_KEYS = new Set<MixamoAnimKey>([
  'reload',
  'jump',
  'jumpDown',
  'hit',
  'hitHeadLight',
  'grenade',
  'gunplay',
  'rifleRunStop',
  'rifleTurn',
  'crouchTurn',
  'crouchKneel',
  'runTurn',
  'holster',
  'grabRifleSide',
  'dodge',
  'dodgeBack',
  'centerBlock',
  'death',
  'deathFront',
  'deathBack',
  'deathLeft',
  'deathRight',
  'taunt',
  'jabCross',
  'fistFight',
  'fistFightB',
  'mutantPunch',
  'elbowPunch',
  'illegalElbow',
  'flyingKick',
  'rifleTurnKick',
  'bencao',
  'martelo',
  'chapaGiratoria',
  'chapaGiratoria2',
  'armada',
  'meiaLua',
  'auToRole',
  'rasteira',
  'macacoSide',
  'esquiva',
  'breakdance',
  'breakdanceFreeze',
]);

const DEATH_KEYS = new Set<MixamoAnimKey>(['death', 'deathFront', 'deathBack', 'deathLeft', 'deathRight']);

/**
 * Professional AnimationMixer state machine for the Mixamo-rigged hero character.
 * Smoothly cross-fades locomotion, cover crouch, firing, reloading, weapon holstering,
 * martial arts, Capoeira, and breakdance clips with zero bone snapping.
 */
export class HeroAnimationController {
  public readonly mixer: THREE.AnimationMixer;
  private actions = new Map<MixamoAnimKey, THREE.AnimationAction>();
  private currentKey: MixamoAnimKey | null = null;
  private oneShotLockTimer = 0;

  constructor(mixerRoot: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(mixerRoot);
  }

  public addClips(clips: Partial<Record<MixamoAnimKey, THREE.AnimationClip>>): void {
    (Object.keys(clips) as MixamoAnimKey[]).forEach((key) => {
      const clip = clips[key];
      if (!clip || this.actions.has(key)) return;
      const action = this.mixer.clipAction(clip);
      if (ONE_SHOT_KEYS.has(key)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = DEATH_KEYS.has(key);
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      this.actions.set(key, action);
    });
    if (!this.currentKey && this.actions.has('aimIdle')) {
      this.play('aimIdle', 0.05, true);
    } else if (!this.currentKey && this.actions.has('idle')) {
      this.play('idle', 0.05, true);
    }
  }

  public has(key: MixamoAnimKey): boolean {
    return this.actions.has(key);
  }

  public getClipDuration(key: MixamoAnimKey): number {
    const act = this.actions.get(key);
    return act ? act.getClip().duration : 0;
  }

  public getCurrentKey(): MixamoAnimKey | null {
    return this.currentKey;
  }

  public isLocked(): boolean {
    return this.oneShotLockTimer > 0;
  }

  public play(
    key: MixamoAnimKey,
    fadeSec = 0.16,
    forceRestart = false,
    speed = 1.0,
    lockOverrideSec?: number,
  ): boolean {
    const next = this.actions.get(key);
    if (!next) return false;

    const isOneShot = ONE_SHOT_KEYS.has(key);
    if (this.currentKey === key && !forceRestart && !isOneShot) {
      next.timeScale = speed;
      return true;
    }

    const prev = this.currentKey ? this.actions.get(this.currentKey) : null;
    next.enabled = true;
    next.timeScale = speed;
    if (forceRestart || isOneShot) {
      next.reset();
    }
    next.setEffectiveWeight(1);
    next.play();

    if (prev && prev !== next) {
      prev.crossFadeTo(next, fadeSec, false);
    }

    this.currentKey = key;
    const isDeath = DEATH_KEYS.has(key);
    if (isOneShot && !isDeath) {
      const dur = next.getClip().duration / Math.max(0.25, speed);
      this.oneShotLockTimer = lockOverrideSec !== undefined ? lockOverrideSec : Math.max(0.18, dur - 0.12);
    } else if (isDeath) {
      this.oneShotLockTimer = 99;
    }
    return true;
  }

  public playOneShot(key: MixamoAnimKey, speed = 1.0, fadeSec = 0.1, lockOverrideSec?: number): boolean {
    if (!this.actions.has(key)) return false;
    return this.play(key, fadeSec, true, speed, lockOverrideSec);
  }

  public setLocomotion(key: MixamoAnimKey, speed = 1.0): void {
    if (this.oneShotLockTimer > 0) return;
    if (this.actions.has(key)) {
      this.play(key, 0.18, false, speed);
    } else if (this.actions.has('aimIdle')) {
      this.play('aimIdle', 0.18, false, 1.0);
    } else if (this.actions.has('idle')) {
      this.play('idle', 0.18, false, 1.0);
    }
  }

  public clearLock(): void {
    this.oneShotLockTimer = 0;
  }

  public update(dt: number): void {
    const isDeath = this.currentKey !== null && DEATH_KEYS.has(this.currentKey);
    if (this.oneShotLockTimer > 0 && !isDeath) {
      this.oneShotLockTimer = Math.max(0, this.oneShotLockTimer - dt);
    }
    this.mixer.update(Math.min(dt, 0.05));
  }

  public dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}

/**
 * Animation controller for the real 43-bone `soldier_enemy.glb` model (17 embedded animations).
 */
export class EnemyAnimationController {
  public readonly mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current = '';

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const clip of clips) {
      const action = this.mixer.clipAction(clip);
      const low = clip.name.toLowerCase();
      if (low === 'death' || low === 'hitreact' || low === 'punch' || low === 'jump') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = low === 'death';
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      this.actions.set(low, action);
    }
    this.play('idle', 0.05);
  }

  public play(name: string, fadeSec = 0.16, force = false): void {
    const key = name.toLowerCase();
    const next = this.actions.get(key) || this.actions.get('idle');
    if (!next) return;
    if (this.current === key && !force) return;

    const prev = this.current ? this.actions.get(this.current) : null;
    next.enabled = true;
    if (force || key === 'death' || key === 'hitreact' || key === 'punch') {
      next.reset();
    }
    next.setEffectiveWeight(1);
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, fadeSec, false);
    }
    this.current = key;
  }

  public update(dt: number): void {
    this.mixer.update(Math.min(dt, 0.05));
  }

  public dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
