import React from 'react';
import { Volume2, VolumeX, Pause, Shield } from 'lucide-react';
import { HudSnapshot, WeaponId } from '../game/types';
import { WEAPON_LIST } from '../game/weapons';

interface GameHudProps {
  hud: HudSnapshot;
  onSelectWeapon: (id: WeaponId) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onReload: () => void;
  onCover: () => void;
  onMelee: () => void;
  onVault: () => void;
  onDodge: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onSelectWeapon,
  onToggleMute,
  onPause,
  onReload,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const armorPct = Math.max(0, Math.min(100, (hud.armor / hud.maxArmor) * 100));
  const bossPct = Math.max(0, Math.min(100, (hud.bossHealth / Math.max(1, hud.bossMaxHealth)) * 100));

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Damage / Suppression edge vignette */}
      {(hud.damageFlash > 0.02 || hud.suppressed > 0.25) && (
        <div
          className="fixed inset-0"
          style={{
            boxShadow: `inset 0 0 110px rgba(217, 75, 61, ${Math.min(0.75, hud.damageFlash * 0.65 + Math.max(0, hud.suppressed - 0.25) * 0.35)})`,
          }}
        />
      )}

      {/* Top Left: Objective + Health & Armor */}
      <div className="fixed left-4 top-3 flex flex-col gap-2 safe-top safe-left">
        <div className="flex items-center gap-2 text-xs text-[#ece6d8]/85">
          <span className="font-display text-sm font-semibold tracking-wider text-[#e59a32]">
            {hud.zoneIndex + 1}/{hud.zoneCount}
          </span>
          <span aria-hidden="true" className="text-[#ece6d8]/40">·</span>
          <span className="font-medium">{hud.zoneObjective}</span>
          <span aria-hidden="true" className="text-[#ece6d8]/40">·</span>
          <span className="tabular-nums text-[#ece6d8]/75">
            {hud.enemiesRemaining} hostile{hud.enemiesRemaining === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex w-52 flex-col gap-1.5 border border-[#ece6d8]/15 bg-[#0f1115]/82 p-2.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#ece6d8]/85">
            <span>Health</span>
            <span className="tabular-nums">{hud.health}</span>
          </div>
          <div className="h-1.5 w-full bg-[#ece6d8]/15">
            <div
              className="h-full transition-all duration-100"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hpPct < 30 ? '#d94b3d' : '#ece6d8',
              }}
            />
          </div>
          <div className="mt-0.5 flex items-center justify-between text-[11px] font-medium text-[#e59a32]/90">
            <span>Armor</span>
            <span className="tabular-nums">{hud.armor}</span>
          </div>
          <div className="h-1 w-full bg-[#ece6d8]/15">
            <div
              className="h-full bg-[#e59a32] transition-all duration-100"
              style={{ width: `${armorPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Top Center: Boss health bar */}
      {hud.bossActive && (
        <div className="fixed left-1/2 top-4 w-[min(420px,62vw)] -translate-x-1/2 border border-[#d94b3d]/50 bg-[#0f1115]/88 px-4 py-2.5 safe-top">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display text-sm font-semibold tracking-wider text-[#ece6d8]">
              {hud.bossName}
            </span>
            <span className="tabular-nums text-[#e59a32]">
              {hud.bossTelegraph ? hud.bossTelegraph : `Phase ${hud.bossPhase}`}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full bg-[#ece6d8]/15">
            <div
              className="h-full bg-[#d94b3d] transition-all duration-100"
              style={{ width: `${bossPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Top Right: Score, Combo, Mute, Pause */}
      <div className="pointer-events-auto fixed right-4 top-3 flex items-center gap-3 safe-top safe-right">
        <div className="flex items-baseline gap-2 border border-[#ece6d8]/15 bg-[#0f1115]/82 px-3 py-1.5">
          <span className="font-display text-xl font-bold tabular-nums tracking-wide text-[#ece6d8]">
            {hud.score.toLocaleString()}
          </span>
          {hud.combo > 1 && (
            <span className="font-display text-sm font-semibold tabular-nums text-[#e59a32]">
              ×{hud.combo}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          className="flex h-10 w-10 items-center justify-center border border-[#ece6d8]/20 bg-[#0f1115]/82 text-[#ece6d8] hover:border-[#e59a32] focus-visible:outline-2 focus-visible:outline-[#e59a32]"
          aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
        >
          {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onPause}
          className="flex h-10 w-10 items-center justify-center border border-[#ece6d8]/20 bg-[#0f1115]/82 text-[#ece6d8] hover:border-[#e59a32] focus-visible:outline-2 focus-visible:outline-[#e59a32]"
          aria-label="Pause game"
        >
          <Pause className="h-4 w-4" />
        </button>
      </div>

      {/* Sector / Event Banner */}
      {hud.bannerAlpha > 0.04 && (
        <div
          className="fixed left-1/2 top-24 -translate-x-1/2 text-center"
          style={{ opacity: hud.bannerAlpha }}
        >
          <div className="font-display text-3xl font-bold tracking-wider text-[#ece6d8] drop-shadow-[0_2px_10px_rgba(0,0,0,0.8)] sm:text-4xl">
            {hud.bannerText}
          </div>
          {hud.bannerSub && (
            <div className="mt-1 text-xs font-medium tracking-wide text-[#e59a32] drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
              {hud.bannerSub}
            </div>
          )}
        </div>
      )}

      {/* World-space contextual prompts */}
      {hud.prompts.map((p, i) => (
        <div
          key={`${p.kind}-${i}`}
          className="fixed -translate-x-1/2 -translate-y-full border px-2 py-1 text-[11px] font-semibold whitespace-nowrap"
          style={{
            left: `${Math.max(10, Math.min(90, p.x))}%`,
            top: `${Math.max(14, Math.min(76, p.y))}%`,
            backgroundColor: p.kind === 'counter' ? 'rgba(217,75,61,0.9)' : 'rgba(15,17,21,0.88)',
            borderColor: p.kind === 'counter' ? '#ffcdc7' : '#e59a32',
            color: '#ece6d8',
          }}
        >
          <span className="mr-1.5 font-display text-[#e59a32]">{p.kind === 'counter' ? 'COUNTER' : p.keyHint}</span>
          <span>{p.label}</span>
        </div>
      ))}

      {/* Floating damage / melee / blast indicators */}
      {hud.floatingHits.map((h) => (
        <div
          key={h.id}
          className="fixed -translate-x-1/2 -translate-y-1/2 font-display font-bold tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
          style={{
            left: `${h.x}%`,
            top: `${h.y}%`,
            opacity: Math.max(0, 1 - h.age / 0.72),
            fontSize: h.kind === 'counter' || h.kind === 'explosion' ? '1.35rem' : h.kind === 'crit' || h.kind === 'melee' ? '1.15rem' : '0.95rem',
            color:
              h.kind === 'counter' || h.kind === 'explosion'
                ? '#ff9f43'
                : h.kind === 'crit'
                  ? '#ffd166'
                  : h.kind === 'melee'
                    ? '#f4a261'
                    : '#ece6d8',
          }}
        >
          {h.text}
        </div>
      ))}

      {/* Dynamic Tactical Crosshair */}
      {hud.phase === 'playing' && (
        <div
          className="fixed -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${hud.crosshairX}%`, top: `${hud.crosshairY}%` }}
        >
          <div className="relative h-8 w-8">
            <span
              className="absolute left-1/2 top-0 h-2 w-0.5 -translate-x-1/2 bg-[#ece6d8]/90"
              style={{ transform: `translate(-50%, ${hud.aiming ? '2px' : '-1px'})` }}
            />
            <span
              className="absolute bottom-0 left-1/2 h-2 w-0.5 -translate-x-1/2 bg-[#ece6d8]/90"
              style={{ transform: `translate(-50%, ${hud.aiming ? '-2px' : '1px'})` }}
            />
            <span
              className="absolute left-0 top-1/2 h-0.5 w-2 -translate-y-1/2 bg-[#ece6d8]/90"
              style={{ transform: `translate(${hud.aiming ? '2px' : '-1px'}, -50%)` }}
            />
            <span
              className="absolute right-0 top-1/2 h-0.5 w-2 -translate-y-1/2 bg-[#ece6d8]/90"
              style={{ transform: `translate(${hud.aiming ? '-2px' : '1px'}, -50%)` }}
            />
            <span className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 bg-[#e59a32]" />
            {hud.hitMarker > 0.05 && (
              <svg
                className="absolute inset-0 h-8 w-8"
                viewBox="0 0 32 32"
                style={{ opacity: hud.hitMarker }}
              >
                <path
                  d="M8 8 L12 12 M24 8 L20 12 M8 24 L12 20 M24 24 L20 20"
                  stroke={hud.hitMarkerCrit ? '#ff9f43' : '#ece6d8'}
                  strokeWidth="2.2"
                  strokeLinecap="square"
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Bottom Left: Cover state & Weapon switcher */}
      <div className="pointer-events-auto fixed bottom-3 left-4 flex flex-col gap-2 safe-bottom safe-left">
        <div className="flex items-center gap-2 text-xs text-[#ece6d8]/85">
          {hud.inCover ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-[#e59a32]">
              <Shield className="h-3.5 w-3.5" />
              {hud.isPeeking ? 'Peeking' : 'In Cover'}
            </span>
          ) : (
            <span className="text-[#ece6d8]/65">Exposed</span>
          )}
          <span aria-hidden="true" className="text-[#ece6d8]/35">·</span>
          <span className="text-[#ece6d8]/75 hidden sm:inline">
            WASD Move · E Cover · Space Vault · F Strike · Shift Dodge
          </span>
        </div>

        <div className="flex max-w-[92vw] items-center gap-1 overflow-x-auto">
          {WEAPON_LIST.map((w, idx) => {
            const active = hud.weaponId === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => onSelectWeapon(w.id)}
                className={`flex shrink-0 items-center gap-1 border px-2 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:px-2.5 sm:text-xs ${
                  active
                    ? 'border-[#e59a32] bg-[#e59a32] text-[#0f1115]'
                    : 'border-[#ece6d8]/20 bg-[#0f1115]/82 text-[#ece6d8]/85 hover:border-[#e59a32]/70'
                }`}
              >
                <span className={`font-display text-[10px] sm:text-[11px] ${active ? 'text-[#0f1115]/80' : 'text-[#e59a32]'}`}>
                  {idx + 1}
                </span>
                <span>{w.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Right: Weapon Ammo & Reload */}
      <div className="pointer-events-auto fixed bottom-3 right-4 hidden sm:flex flex-col items-end border border-[#ece6d8]/15 bg-[#0f1115]/82 px-4 py-2.5 safe-bottom safe-right">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-3xl font-bold tabular-nums leading-none text-[#ece6d8]">
            {hud.ammoInMag}
          </span>
          <span className="font-display text-base tabular-nums text-[#ece6d8]/55">
            / {hud.reserveAmmo}
          </span>
        </div>
        <div className="mt-1 flex items-center gap-2 text-[11px] text-[#ece6d8]/75">
          <span>{hud.weaponName}</span>
          <span aria-hidden="true" className="text-[#ece6d8]/35">·</span>
          <button
            type="button"
            onClick={onReload}
            className="text-[#e59a32] hover:underline"
          >
            {hud.reloading ? 'Reloading' : 'Reload (R)'}
          </button>
        </div>
        {hud.reloading && (
          <div className="mt-1.5 h-1 w-32 bg-[#ece6d8]/15">
            <div
              className="h-full bg-[#e59a32]"
              style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
