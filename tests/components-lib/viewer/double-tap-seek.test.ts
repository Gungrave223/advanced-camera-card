import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock } from 'vitest-mock-extended';

import {
  DOUBLE_TAP_WINDOW_SECONDS,
  DoubleTapSeekController,
  SEEK_CHAIN_WINDOW_SECONDS,
  seekBy,
} from '../../../src/components-lib/viewer/double-tap-seek';
import type { MediaPlayerController } from '../../../src/types';

// @vitest-environment jsdom

const WIDTH = 400;
const left = (x = 50, y = 100) => ({ x, y, width: WIDTH });
const right = (x = 350, y = 100) => ({ x, y, width: WIDTH });

const createController = () => {
  const onSingleTap = vi.fn();
  const onSeek = vi.fn();
  return {
    onSingleTap,
    onSeek,
    controller: new DoubleTapSeekController({ onSingleTap, onSeek }),
  };
};

describe('DoubleTapSeekController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should report a lone tap as a single tap once the window passes', () => {
    const { controller, onSingleTap, onSeek } = createController();
    controller.handleTap(left());
    expect(onSingleTap).not.toHaveBeenCalled();

    vi.advanceTimersByTime(DOUBLE_TAP_WINDOW_SECONDS * 1000);
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('should skip back on a double tap on the left', () => {
    const { controller, onSingleTap, onSeek } = createController();
    controller.handleTap(left());
    controller.handleTap(left(55, 105));

    expect(onSeek).toHaveBeenCalledWith('left');
    vi.advanceTimersByTime(5000);
    expect(onSingleTap).not.toHaveBeenCalled();
  });

  it('should skip ahead on a double tap on the right', () => {
    const { controller, onSeek } = createController();
    controller.handleTap(right());
    controller.handleTap(right());
    expect(onSeek).toHaveBeenCalledWith('right');
  });

  it('should keep skipping on further taps on the same side', () => {
    const { controller, onSeek, onSingleTap } = createController();
    controller.handleTap(right());
    controller.handleTap(right());
    vi.advanceTimersByTime(SEEK_CHAIN_WINDOW_SECONDS * 1000 - 100);
    controller.handleTap(right(300, 150));

    expect(onSeek).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(5000);
    expect(onSingleTap).not.toHaveBeenCalled();
  });

  it('should treat a tap after the chain window as a new tap', () => {
    const { controller, onSeek, onSingleTap } = createController();
    controller.handleTap(right());
    controller.handleTap(right());
    vi.advanceTimersByTime(SEEK_CHAIN_WINDOW_SECONDS * 1000);
    controller.handleTap(right());

    expect(onSeek).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DOUBLE_TAP_WINDOW_SECONDS * 1000);
    expect(onSingleTap).toHaveBeenCalledTimes(1);
  });

  it('should not pair taps on different sides', () => {
    const { controller, onSeek, onSingleTap } = createController();
    controller.handleTap(left());
    controller.handleTap(right());

    expect(onSeek).not.toHaveBeenCalled();
    expect(onSingleTap).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(DOUBLE_TAP_WINDOW_SECONDS * 1000);
    expect(onSingleTap).toHaveBeenCalledTimes(2);
  });

  it('should not pair taps far apart on the same side', () => {
    const { controller, onSeek, onSingleTap } = createController();
    controller.handleTap(left(20, 20));
    controller.handleTap(left(150, 300));

    expect(onSeek).not.toHaveBeenCalled();
    expect(onSingleTap).toHaveBeenCalledTimes(1);
  });

  it('should not pair taps too far apart in time', () => {
    const { controller, onSeek, onSingleTap } = createController();
    controller.handleTap(left());
    vi.advanceTimersByTime(DOUBLE_TAP_WINDOW_SECONDS * 1000);
    controller.handleTap(left());

    expect(onSeek).not.toHaveBeenCalled();
    expect(onSingleTap).toHaveBeenCalledTimes(1);
  });

  it('should start over after a tap on the other side during a chain', () => {
    const { controller, onSeek, onSingleTap } = createController();
    controller.handleTap(right());
    controller.handleTap(right());
    controller.handleTap(left());

    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSingleTap).not.toHaveBeenCalled();

    controller.handleTap(left());
    expect(onSeek).toHaveBeenLastCalledWith('left');
  });

  it('should report nothing after destroy', () => {
    const { controller, onSingleTap } = createController();
    controller.handleTap(left());
    controller.destroy();
    vi.advanceTimersByTime(5000);
    expect(onSingleTap).not.toHaveBeenCalled();
  });
});

const createPlayer = (position: number | null) => {
  const seek = vi.fn();
  return {
    seek,
    player: mock<MediaPlayerController>({ getCurrentTime: () => position, seek }),
  };
};

describe('seekBy', () => {
  it('should seek relative to the current position', async () => {
    const { player, seek } = createPlayer(30);

    expect(await seekBy(player, 10)).toBe(true);
    expect(seek).toHaveBeenCalledWith(40);
  });

  it('should not seek before the start', async () => {
    const { player, seek } = createPlayer(4);

    expect(await seekBy(player, -10)).toBe(true);
    expect(seek).toHaveBeenCalledWith(0);
  });

  it('should do nothing without a position', async () => {
    const { player, seek } = createPlayer(null);

    expect(await seekBy(player, 10)).toBe(false);
    expect(seek).not.toHaveBeenCalled();
  });

  it('should do nothing without a player', async () => {
    expect(await seekBy(null, 10)).toBe(false);
  });

  it('should do nothing for players that cannot seek', async () => {
    const player = mock<MediaPlayerController>({ getCurrentTime: () => 30 });
    player.seek = undefined;

    expect(await seekBy(player, 10)).toBe(false);
  });
});
