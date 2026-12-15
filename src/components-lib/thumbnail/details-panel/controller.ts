import { isToday, isYesterday } from 'date-fns';

import type { CameraManager } from '../../../camera-manager/manager';
import { localize } from '../../../localize/localize';
import { isTruthy } from '../../../utils/basic';
import {
  formatShortDate,
  formatTime,
  formatTimeToParts,
} from '../../../utils/date/localized';
import type { ViewItem } from '../../../view/item';
import { ViewItemClassifier } from '../../../view/item-classifier';
import {
  getMediaCameraTitle,
  getMediaDuration,
  getMediaLabel,
  getMediaTags,
  getMediaWhere,
  joinValues,
} from '../../media/format';
import { THUMBNAIL_TIER_DEFAULT, type ThumbnailTier } from '../tier';

// The lines the panel show, always smaller than the actual thumbnail.
const LINES_BY_TIER: Record<ThumbnailTier, number> = {
  compact: 3,
  standard: 4,
  comfortable: 7,
  poster: 7,
};

// Today and yesterday are named. Anything older needs its date.
const formatDay = (startTime: Date): string =>
  isToday(startTime)
    ? localize('common.today')
    : isYesterday(startTime)
      ? localize('common.yesterday')
      : formatShortDate(startTime, new Date());

export interface ThumbnailDetailsPanelOptions {
  cameraManager?: CameraManager;
  item?: ViewItem;
  seek?: Date;
  tier?: ThumbnailTier;

  // Whether to show how long the media lasted (on the line after the time).
  showDuration?: boolean;
}

export class ThumbnailDetailsPanelController {
  private _tier: ThumbnailTier = THUMBNAIL_TIER_DEFAULT;
  private _label: string | null = null;
  private _day: string | null = null;
  private _timeParts: Intl.DateTimeFormatPart[] | null = null;
  private _isInProgress = false;
  private _details: string[] = [];
  private _seekTime: string | null = null;
  private _hiddenDetailCount = 0;

  public calculate(options: ThumbnailDetailsPanelOptions): void {
    this._tier = options.tier ?? THUMBNAIL_TIER_DEFAULT;
    this._label = getMediaLabel(options.cameraManager, options.item);
    this._isInProgress =
      ViewItemClassifier.isMedia(options.item) && options.item.inProgress() === true;
    this._seekTime = options.seek ? formatTime(options.seek, { seconds: true }) : null;

    const startTime = ViewItemClassifier.isMedia(options.item)
      ? options.item.getStartTime()
      : null;
    this._day = startTime ? formatDay(startTime) : null;
    this._timeParts = startTime ? formatTimeToParts(startTime, { seconds: true }) : null;

    const cameraTitle = getMediaCameraTitle(options.cameraManager, options.item);

    this._fitLines(
      this._groupLines({
        duration: options.showDuration
          ? getMediaDuration(options.item, { excludeInProgress: true })
          : null,
        camera: cameraTitle === this._label ? null : cameraTitle,
        where: getMediaWhere(options.item),
        tags: getMediaTags(options.item),
      }),
    );
  }

  // One value per line, below the heading (the label) and the day and time
  // line: how long the media lasted (only when asked for), the camera, where it
  // happened, then any tags.
  private _groupLines(values: {
    duration: string | null;
    camera: string | null;
    where: string | null;
    tags: string | null;
  }): string[][] {
    const { duration, camera, where, tags } = values;
    return [[duration], [camera], [where], [tags]]
      .map((line) => line.filter(isTruthy))
      .filter((line) => line.length);
  }

  private _fitLines(lines: string[][]): void {
    const available =
      LINES_BY_TIER[this._tier] -
      (this._label ? 1 : 0) -
      (this._timeParts ? 1 : 0) -
      (this._isInProgress ? 1 : 0) -
      (this._seekTime ? 1 : 0);

    // The "More details" chip takes a line of its own.
    const kept =
      lines.length <= available ? lines : lines.slice(0, Math.max(available - 1, 0));

    this._details = kept.map((line) => joinValues(...line)).filter(isTruthy);

    // The chip counts the values the reader cannot see (not the lines they
    // would have taken).
    this._hiddenDetailCount = lines.slice(kept.length).flat().length;
  }

  public getTier(): ThumbnailTier {
    return this._tier;
  }

  public getLabel(): string | null {
    return this._label;
  }

  public isInProgress(): boolean {
    return this._isInProgress;
  }

  // Today, Yesterday or the date, shown before the time.
  public getDay(): string | null {
    return this._day;
  }

  public getTimeParts(): Intl.DateTimeFormatPart[] | null {
    return this._timeParts;
  }

  public getDetails(): string[] {
    return this._details;
  }

  // Kept separate from the details so it avoids truncation.
  public getSeekTime(): string | null {
    return this._seekTime;
  }

  /**
   * @returns How many values the panel had no room for, or `0` if they all
   * fit.
   */
  public getHiddenDetailCount(): number {
    return this._hiddenDetailCount;
  }
}
