import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, RotateCcw, Star } from 'lucide-react';
import { SaharaWarriorEngine } from './game/engine';
import { MISSIONS } from './game/missions';
import { loadSaveData } from './game/storage';
import { HudSnapshot } from './game/types';
import { GameHud } from './components/GameHud';
import { TouchControls } from './components/TouchControls';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SaharaWarriorEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [selectedMission, setSelectedMission] = useState(0);
  const [touchMode, setTouchMode] = useState(false);

  useEffect(() => {
    const isTouch =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 820);
    setTouchMode(isTouch);
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new SaharaWarriorEngine(mountRef.current, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectMission = (idx: number) => {
    setSelectedMission(idx);
    engineRef.current?.selectMissionPreview(idx);
  };

  const handleStart = (idx = selectedMission) => {
    engineRef.current?.startMission(idx);
  };

  const activeMission = MISSIONS[selectedMission];
  const save = loadSaveData();
  const inPlay = hud && (hud.phase === 'playing' || hud.phase === 'intro' || hud.phase === 'advancing');

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0f1115] text-[#ece6d8]">
      {/* Dedicated WebGL canvas mount container (never torn down by React HUD updates) */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* MENU OVERLAY (floats cleanly over live 3D desert diorama) */}
      {hud?.phase === 'menu' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
          {/* Top bar */}
          <header className="pointer-events-auto flex items-center justify-between px-6 py-4 safe-top">
            <div className="flex items-baseline gap-3 whitespace-nowrap">
              <span className="font-display text-xl font-bold tracking-wider text-[#ece6d8]">
                Thawra Algeria
              </span>
              <span dir="rtl" className="font-arabic text-base font-bold text-[#e59a32]">
                ثورة الجزائر
              </span>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="flex h-10 w-10 items-center justify-center border border-[#ece6d8]/25 bg-[#0f1115]/80 text-[#ece6d8] hover:border-[#e59a32] focus-visible:outline-2 focus-visible:outline-[#e59a32]"
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
          </header>

          {/* Left Hero Briefing (keeps right/center 3D warrior clear) */}
          <div className="pointer-events-auto flex max-w-lg flex-col gap-4 px-6 sm:px-10">
            <div className="flex items-center gap-2 text-xs font-medium text-[#e59a32]">
              <span>{activeMission.location}</span>
              <span aria-hidden="true" className="text-[#ece6d8]/40">·</span>
              <span>{activeMission.difficulty}</span>
              <span aria-hidden="true" className="text-[#ece6d8]/40">·</span>
              <span>{activeMission.zones.length} Sectors</span>
            </div>

            <h1 className="font-display text-5xl font-bold leading-[0.98] tracking-wide text-[#ece6d8] drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)] sm:text-6xl" style={{ textWrap: 'balance' }}>
              {activeMission.title}
            </h1>

            <p className="max-w-md text-sm leading-relaxed text-[#ece6d8]/88 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              {activeMission.briefing}
            </p>

            <div className="mt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleStart(selectedMission)}
                className="inline-flex items-center gap-2 bg-[#e59a32] px-6 py-3 text-sm font-semibold text-[#0f1115] transition-colors hover:bg-[#f0aa47] focus-visible:outline-2 focus-visible:outline-[#ece6d8] whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Play Mission</span>
              </button>
              <button
                type="button"
                onClick={() => setTouchMode((v) => !v)}
                className="border border-[#ece6d8]/30 bg-[#0f1115]/78 px-4 py-3 text-sm font-medium text-[#ece6d8] transition-colors hover:border-[#e59a32] whitespace-nowrap"
              >
                {touchMode ? 'Touch Controls On' : 'Touch Controls Off'}
              </button>
            </div>
            {hud && !hud.heroReady && hud.loadingLabel && (
              <div className="text-xs font-medium tracking-wide text-[#e59a32]/90">
                {hud.loadingLabel}
              </div>
            )}
          </div>

          {/* Bottom Mission Selector Strip */}
          <footer className="pointer-events-auto border-t border-[#ece6d8]/15 bg-[#0f1115]/88 px-4 py-3 safe-bottom sm:px-8">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {MISSIONS.map((m, idx) => {
                const selected = idx === selectedMission;
                const rec = save.missionRecords[m.id];
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectMission(idx)}
                    className={`flex min-w-[168px] shrink-0 flex-col items-start border px-3.5 py-2.5 text-left transition-colors ${
                      selected
                        ? 'border-[#e59a32] bg-[#e59a32]/15 text-[#ece6d8]'
                        : 'border-[#ece6d8]/15 bg-[#15181e]/75 text-[#ece6d8]/75 hover:border-[#ece6d8]/40'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2 text-[11px]">
                      <span className="font-display font-semibold tracking-wider text-[#e59a32]">
                        0{idx + 1}. {m.difficulty}
                      </span>
                      {rec?.completed && (
                        <span className="inline-flex items-center gap-0.5 text-[#e59a32]">
                          {Array.from({ length: rec.bestStars }).map((_, s) => (
                            <Star key={s} className="h-3 w-3 fill-current" />
                          ))}
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 font-display text-sm font-semibold tracking-wide text-[#ece6d8] whitespace-nowrap">
                      {m.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </footer>
        </div>
      )}

      {/* ACTIVE GAME HUD */}
      {inPlay && hud && (
        <>
          <GameHud
            hud={hud}
            onSelectWeapon={(id) => engineRef.current?.setWeapon(id)}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onPause={() => engineRef.current?.pause()}
            onReload={() => engineRef.current?.triggerReload()}
            onCover={() => engineRef.current?.triggerCoverOrTransfer()}
            onMelee={() => engineRef.current?.triggerMelee()}
            onVault={() => engineRef.current?.triggerVaultOrJump()}
            onDodge={() => engineRef.current?.triggerDodge()}
          />
          {touchMode && hud.phase === 'playing' && (
            <TouchControls
              hud={hud}
              onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
              onAimDelta={(dx, dy) => engineRef.current?.addTouchAimDelta(dx, dy)}
              onFire={(f) => engineRef.current?.setTouchFire(f)}
              onAim={(a) => engineRef.current?.setTouchAim(a)}
              onSprint={(s) => engineRef.current?.setTouchSprint(s)}
              onCover={() => engineRef.current?.triggerCoverOrTransfer()}
              onVault={() => engineRef.current?.triggerVaultOrJump()}
              onMelee={() => engineRef.current?.triggerMelee()}
              onDodge={() => engineRef.current?.triggerDodge()}
              onReload={() => engineRef.current?.triggerReload()}
            />
          )}
        </>
      )}

      {/* PAUSE OVERLAY */}
      {hud?.phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f1115]/78 p-4">
          <div className="flex w-full max-w-sm flex-col gap-4 border border-[#ece6d8]/20 bg-[#14171d] p-6">
            <div>
              <div className="text-xs text-[#e59a32]">{hud.missionLocation}</div>
              <h2 className="font-display text-3xl font-bold tracking-wide text-[#ece6d8]">
                Paused
              </h2>
            </div>

            <div className="flex flex-col gap-2 text-xs text-[#ece6d8]/75 border-y border-[#ece6d8]/10 py-3">
              <div className="flex justify-between"><span>Move</span><span>WASD / Joystick</span></div>
              <div className="flex justify-between"><span>Cover / Move Cover</span><span>E</span></div>
              <div className="flex justify-between"><span>Vault / Jump</span><span>Space</span></div>
              <div className="flex justify-between"><span>Melee & Breakdance</span><span>F (chain 5x)</span></div>
              <div className="flex justify-between"><span>Dodge Roll</span><span>Shift / C</span></div>
              <div className="flex justify-between"><span>Weapons</span><span>1 – 6 · R Reload · Q/B Block</span></div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.resume()}
                className="w-full bg-[#e59a32] py-2.5 text-sm font-semibold text-[#0f1115] hover:bg-[#f0aa47]"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => setTouchMode((v) => !v)}
                className="w-full border border-[#ece6d8]/25 py-2.5 text-sm font-medium text-[#ece6d8] hover:border-[#e59a32]"
              >
                {touchMode ? 'Hide Touch Controls' : 'Show Touch Controls'}
              </button>
              <button
                type="button"
                onClick={() => handleStart(hud.missionIndex)}
                className="w-full border border-[#ece6d8]/25 py-2.5 text-sm font-medium text-[#ece6d8] hover:border-[#e59a32]"
              >
                Restart Mission
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="w-full border border-[#ece6d8]/15 py-2.5 text-sm text-[#ece6d8]/75 hover:text-[#ece6d8]"
              >
                Missions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VICTORY / DEFEAT OVERLAY */}
      {(hud?.phase === 'victory' || hud?.phase === 'defeat') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0f1115]/78 p-4">
          <div className="flex w-full max-w-md flex-col gap-5 border border-[#ece6d8]/20 bg-[#14171d] p-7">
            <div>
              <div className="text-xs font-medium text-[#e59a32]">
                {hud.missionTitle} · {hud.missionLocation}
              </div>
              <h2 className="mt-1 font-display text-4xl font-bold tracking-wide text-[#ece6d8]">
                {hud.phase === 'victory' ? 'Mission Complete' : 'Mission Failed'}
              </h2>
              {hud.phase === 'victory' && (
                <div className="mt-2 flex items-center gap-1 text-[#e59a32]">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Star
                      key={i}
                      className={`h-5 w-5 ${i < hud.starsEarned ? 'fill-current' : 'opacity-25'}`}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 border-y border-[#ece6d8]/12 py-4 text-sm">
              <div>
                <div className="text-xs text-[#ece6d8]/60">Score</div>
                <div className="font-display text-2xl font-bold tabular-nums text-[#ece6d8]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#ece6d8]/60">Eliminations</div>
                <div className="font-display text-2xl font-bold tabular-nums text-[#ece6d8]">
                  {hud.kills}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#ece6d8]/60">Melee / Breakdance</div>
                <div className="font-display text-xl font-semibold tabular-nums text-[#e59a32]">
                  {hud.meleeKills}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#ece6d8]/60">Accuracy</div>
                <div className="font-display text-xl font-semibold tabular-nums text-[#ece6d8]">
                  {hud.accuracy}%
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {hud.phase === 'victory' && hud.missionIndex < MISSIONS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    const next = hud.missionIndex + 1;
                    setSelectedMission(next);
                    handleStart(next);
                  }}
                  className="flex-1 bg-[#e59a32] py-3 text-sm font-semibold text-[#0f1115] hover:bg-[#f0aa47]"
                >
                  Next Mission
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleStart(hud.missionIndex)}
                  className="inline-flex flex-1 items-center justify-center gap-2 bg-[#e59a32] py-3 text-sm font-semibold text-[#0f1115] hover:bg-[#f0aa47]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Retry</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => engineRef.current?.returnToMenu()}
                className="flex-1 border border-[#ece6d8]/25 py-3 text-sm font-medium text-[#ece6d8] hover:border-[#e59a32]"
              >
                Missions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
