import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Move, RotateCcw, RotateCw } from 'lucide-react';
import { Button } from './Button';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/messages/ja';
import { useEditSession, type EditBoundary } from './useEditSession';

/** A relative pose change in world axes: +X right, +Y up, +yaw counter-clockwise. */
export interface PoseNudge {
  dx: number;
  dy: number;
  dyawDeg: number;
}

interface PoseAdjusterProps extends EditBoundary {
  /**
   * Applies a nudge. Returning `false` (or a promise of `false`) means it was declined: the rest of the
   * press is ignored. While a returned promise is pending, further repeats are dropped.
   */
  onNudge: (nudge: PoseNudge) => void | boolean | Promise<void | boolean>;
  className?: string;
}

const STEP_PRESETS = [
  { id: 'coarse', label: 'pose.step.coarse', move: 1, rotate: 15 },
  { id: 'normal', label: 'pose.step.normal', move: 0.1, rotate: 1 },
  { id: 'fine', label: 'pose.step.fine', move: 0.01, rotate: 0.1 },
] as const satisfies readonly { id: string; label: MessageKey; move: number; rotate: number }[];

const HOLD_DELAY_MS = 400;
const REPEAT_INTERVAL_MS = 60;

type Direction = 'up' | 'down' | 'left' | 'right' | 'ccw' | 'cw';

const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  q: 'ccw',
  e: 'cw',
};

/** Rounds away floating point noise (0.1 + 0.2) so repeated nudges stay tidy. */
function tidy(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/**
 * Nudge pad for aligning something by eye: arrow buttons move it, rotate buttons turn it.
 * Hold a button to repeat. While the pad has focus, arrow keys move and Q / E rotate;
 * Shift multiplies the step by 10 and Alt divides it by 10.
 */
export function PoseAdjuster({ onNudge, onEditStart, onEditEnd, className }: PoseAdjusterProps) {
  const t = useT();
  const [presetId, setPresetId] = useState<(typeof STEP_PRESETS)[number]['id']>('normal');
  const preset = STEP_PRESETS.find((p) => p.id === presetId) ?? STEP_PRESETS[1];

  // Timers and repeated pointer/key callbacks always need the latest props, not the ones from when the press began.
  const latest = useRef({ onNudge, preset });
  latest.current = { onNudge, preset };

  // A press (or key hold) is one edit; one still held when the pad unmounts ends then.
  const edit = useEditSession({ onEditStart, onEditEnd });
  // `onNudge` declined (the user cancelled a question): the rest of this press or key hold does nothing.
  const cancelled = useRef(false);
  const pending = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const beginEdit = () => {
    if (edit.isEditing()) return;
    cancelled.current = false;
    edit.start();
  };

  const stopRepeat = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (repeatTimer.current) clearInterval(repeatTimer.current);
    holdTimer.current = null;
    repeatTimer.current = null;
  };

  const endEdit = () => {
    stopRepeat();
    edit.end();
  };

  useEffect(() => stopRepeat, []);

  const nudge = (direction: Direction, multiplier: number) => {
    const { move, rotate } = latest.current.preset;
    const m = move * multiplier;
    const r = rotate * multiplier;
    const delta: Record<Direction, PoseNudge> = {
      up: { dx: 0, dy: m, dyawDeg: 0 },
      down: { dx: 0, dy: -m, dyawDeg: 0 },
      left: { dx: -m, dy: 0, dyawDeg: 0 },
      right: { dx: m, dy: 0, dyawDeg: 0 },
      ccw: { dx: 0, dy: 0, dyawDeg: r },
      cw: { dx: 0, dy: 0, dyawDeg: -r },
    };
    const { dx, dy, dyawDeg } = delta[direction];
    // While the previous nudge is still being answered (a dialog is open), repeats are dropped, not queued.
    if (cancelled.current || pending.current) return;
    const result = latest.current.onNudge({ dx: tidy(dx), dy: tidy(dy), dyawDeg: tidy(dyawDeg) });
    if (result === false) {
      cancelled.current = true;
      stopRepeat();
    } else if (result instanceof Promise) {
      pending.current = true;
      void result.then((accepted) => {
        pending.current = false;
        if (accepted === false) {
          cancelled.current = true;
          stopRepeat();
        }
      });
    }
  };

  const modifierMultiplier = (e: { shiftKey: boolean; altKey: boolean }) => (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);

  const handlePointerDown = (direction: Direction) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const multiplier = modifierMultiplier(e);
    beginEdit();
    nudge(direction, multiplier);
    stopRepeat();
    holdTimer.current = setTimeout(() => {
      repeatTimer.current = setInterval(() => nudge(direction, multiplier), REPEAT_INTERVAL_MS);
    }, HOLD_DELAY_MS);
  };

  // Enter / Space on a focused button arrives as a click without a preceding pointer press.
  const handleKeyboardClick = (direction: Direction) => (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail !== 0) return;
    beginEdit();
    nudge(direction, modifierMultiplier(e));
    endEdit();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) return;
    const direction = KEY_DIRECTIONS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!direction) return;
    e.preventDefault();
    beginEdit();
    nudge(direction, modifierMultiplier(e));
  };

  const handleKeyUp = (e: KeyboardEvent<HTMLDivElement>) => {
    if (KEY_DIRECTIONS[e.key.length === 1 ? e.key.toLowerCase() : e.key]) endEdit();
  };

  const padButton = (direction: Direction, label: string, icon: React.ReactNode) => (
    <Button
      type="button"
      variant="secondary"
      size="icon"
      className="h-7 w-full touch-none"
      aria-label={label}
      title={label}
      onPointerDown={handlePointerDown(direction)}
      onPointerUp={endEdit}
      onPointerLeave={endEdit}
      onPointerCancel={endEdit}
      onClick={handleKeyboardClick(direction)}
    >
      {icon}
    </Button>
  );

  return (
    <div
      role="group"
      aria-label={t('pose.adjuster')}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={endEdit}
      className={cn(
        'space-y-1.5 rounded-control p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-base/60',
        className,
      )}
    >
      <div role="group" aria-label={t('pose.stepSize')} className="grid grid-cols-3 gap-1">
        {STEP_PRESETS.map((p) => (
          <Button
            key={p.id}
            type="button"
            size="sm"
            variant={p.id === presetId ? 'primary' : 'secondary'}
            className="h-auto flex-col gap-0 px-1 py-0.5 text-caption leading-tight"
            aria-pressed={p.id === presetId}
            title={`${t(p.label)}: ${p.move} m / ${p.rotate}°`}
            onClick={() => setPresetId(p.id)}
          >
            <span>{t(p.label)}</span>
            <span className="text-caption font-normal opacity-70">{`${p.move} m · ${p.rotate}°`}</span>
          </Button>
        ))}
      </div>

      <div className="mx-auto grid max-w-44 grid-cols-3 gap-1">
        {padButton('ccw', t('pose.rotateCcw'), <RotateCcw className="size-icon-sm" />)}
        {padButton('up', t('pose.moveUp'), <ArrowUp className="size-icon-sm" />)}
        {padButton('cw', t('pose.rotateCw'), <RotateCw className="size-icon-sm" />)}
        {padButton('left', t('pose.moveLeft'), <ArrowLeft className="size-icon-sm" />)}
        <div className="flex items-center justify-center text-text-muted" aria-hidden="true">
          <Move className="size-icon-sm" />
        </div>
        {padButton('right', t('pose.moveRight'), <ArrowRight className="size-icon-sm" />)}
        <div />
        {padButton('down', t('pose.moveDown'), <ArrowDown className="size-icon-sm" />)}
        <div />
      </div>

      <p className="text-center text-caption text-text-muted">{t('pose.keyHint')}</p>
    </div>
  );
}
