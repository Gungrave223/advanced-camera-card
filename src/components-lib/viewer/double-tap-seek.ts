import type { MediaPlayerController } from '../../types.js';
import { Timer } from '../../utils/timer.js';

export type SeekSide = 'left' | 'right';

export interface TapPoint {
  // Position of the tap within the tapped element, in pixels.
  x: number;
  y: number;
  // Width of the tapped element, in pixels.
  width: number;
}

interface DoubleTapSeekOptions {
  // A tap that did not turn out to be part of a double tap.
  onSingleTap: () => void;

  // A double tap, and each further tap on the same side right after one.
  onSeek: (side: SeekSide) => void;
}

// How long to wait for a second tap before treating a tap as a single tap.
export const DOUBLE_TAP_WINDOW_SECONDS = 0.3;

// How long after a double tap further taps on the same side keep seeking.
export const SEEK_CHAIN_WINDOW_SECONDS = 0.6;

// Two taps further apart than this (in pixels) are not a double tap.
export const DOUBLE_TAP_MAX_DISTANCE = 60;

export const SEEK_STEP_SECONDS = 10;

/**
 * Tells single taps on a video from double taps. Double tapping the left half
 * skips back and the right half skips ahead, like most phone video players.
 * Each further tap on that side straight after keeps skipping.
 *
 * A single tap is only reported once the double-tap window has passed, so a
 * double tap never also pauses and resumes the video.
 */
export class DoubleTapSeekController {
  private _timer = new Timer();
  private _lastTap: { x: number; y: number; side: SeekSide } | null = null;
  private _seekingSide: SeekSide | null = null;

  private _options: DoubleTapSeekOptions;

  constructor(options: DoubleTapSeekOptions) {
    this._options = options;
  }

  public handleTap(tap: TapPoint): void {
    const side: SeekSide = tap.x < tap.width / 2 ? 'left' : 'right';
    const waiting = this._timer.isRunning();

    if (waiting && this._seekingSide === side) {
      this._seek(side, tap);
      return;
    }

    const last = this._lastTap;
    if (
      waiting &&
      !this._seekingSide &&
      last &&
      last.side === side &&
      Math.hypot(tap.x - last.x, tap.y - last.y) <= DOUBLE_TAP_MAX_DISTANCE
    ) {
      this._seek(side, tap);
      return;
    }

    // A first tap was waiting but this one does not pair with it: the first
    // was a single tap after all.
    if (waiting && !this._seekingSide) {
      this._timer.stop();
      this._options.onSingleTap();
    }

    this._seekingSide = null;
    this._lastTap = { x: tap.x, y: tap.y, side };
    this._timer.start(DOUBLE_TAP_WINDOW_SECONDS, () => {
      this._lastTap = null;
      this._options.onSingleTap();
    });
  }

  public destroy(): void {
    this._timer.stop();
    this._lastTap = null;
    this._seekingSide = null;
  }

  private _seek(side: SeekSide, tap: TapPoint): void {
    this._seekingSide = side;
    this._lastTap = { x: tap.x, y: tap.y, side };
    this._options.onSeek(side);
    this._timer.start(SEEK_CHAIN_WINDOW_SECONDS, () => {
      this._seekingSide = null;
      this._lastTap = null;
    });
  }
}

/**
 * Moves the player by `seconds` (negative skips back), never before the start.
 * Returns whether the player could seek.
 */
export const seekBy = async (
  controller: MediaPlayerController | null,
  seconds: number,
): Promise<boolean> => {
  const current = controller?.getCurrentTime?.() ?? null;
  if (!controller?.seek || current === null) {
    return false;
  }
  await controller.seek(Math.max(0, current + seconds));
  return true;
};
