import {
  html,
  LitElement,
  unsafeCSS,
  type CSSResultGroup,
  type PropertyValues,
  type TemplateResult,
} from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

import { actionHandler } from '../action-handler-directive.js';
import type { CameraManager } from '../camera-manager/manager.js';
import type { FoldersManager } from '../card-controller/folders/manager.js';
import type { ViewItemManager } from '../card-controller/view/item-manager.js';
import { RemoveContextViewModifier } from '../card-controller/view/modifiers/remove-context.js';
import type { ViewManagerEpoch } from '../card-controller/view/types.js';
import {
  getUpFolderItem,
  navigateDownIntoFolder,
  navigateToMedia,
  navigateUp,
  type FolderNavigationParamaters,
} from '../components-lib/navigation.js';
import { setThumbnailDimensionsStyle } from '../components-lib/thumbnail/dimensions.js';
import {
  resolveThumbnailStyle,
  type ResolvedThumbnailStyle,
} from '../components-lib/thumbnail/resolve-style.js';
import { RecordingEventsController } from '../components-lib/thumbnail/recording-events-controller.js';
import type { ThumbnailsControlConfig } from '../config/schema/common/controls/thumbnails.js';
import type { CardWideConfig } from '../config/schema/types.js';
import type { HomeAssistant } from '../ha/types.js';
import thumbnailCarouselStyle from '../scss/thumbnail-carousel.scss?inline';
import type { Interaction } from '../types.js';
import { stopEventFromActivatingCardWideActions } from '../utils/action.js';
import type { CarouselDirection } from '../utils/embla/carousel-controller.js';
import { fireAdvancedCameraCardEvent } from '../utils/fire-advanced-camera-card-event.js';
import { showMediaInfoNotification } from '../utils/media-actions.js';
import { ViewItemClassifier } from '../view/item-classifier.js';
import type { ViewItem, ViewMedia } from '../view/item.js';
import { UnifiedQueryBuilder } from '../view/unified-query-builder.js';
import { getBooleanQueryFilter } from '../view/utils/query-filter.js';

import './carousel.js';
import './thumbnail/thumbnail.js';

interface ThumbnailMediaSelect {
  media: ViewMedia;
}

@customElement('advanced-camera-card-thumbnail-carousel')
export class AdvancedCameraCardThumbnailCarousel extends LitElement {
  @property({ attribute: false })
  public hass?: HomeAssistant;

  @property({ attribute: false })
  public viewManagerEpoch?: ViewManagerEpoch;

  @property({ attribute: false })
  public cameraManager?: CameraManager;

  @property({ attribute: false })
  public foldersManager?: FoldersManager;

  @property({ attribute: false })
  public viewItemManager?: ViewItemManager;

  @property({ attribute: false })
  public config?: ThumbnailsControlConfig;

  @property({ attribute: false })
  public cardWideConfig?: CardWideConfig;

  @property({ attribute: false })
  public fadeThumbnails = false;

  @property({ type: Boolean, reflect: true })
  public locked?: boolean;

  private _thumbnails: TemplateResult[] = [];
  private _builder: UnifiedQueryBuilder | null = null;
  private _scrolledToSlide: number | null = null;
  private _recordingEvents = new RecordingEventsController(() => {
    this._thumbnails = this._renderThumbnails();
    this.requestUpdate();
  });

  private _getFolderNavOptions(): FolderNavigationParamaters | undefined {
    return this.viewManagerEpoch && this.foldersManager && this._builder
      ? {
          viewManagerEpoch: this.viewManagerEpoch,
          foldersManager: this.foldersManager,
          builder: this._builder,
        }
      : undefined;
  }

  protected willUpdate(changedProps: PropertyValues): void {
    if (
      (changedProps.has('cameraManager') || changedProps.has('foldersManager')) &&
      this.cameraManager &&
      this.foldersManager
    ) {
      this._builder = new UnifiedQueryBuilder(this.cameraManager, this.foldersManager);
    }

    if (changedProps.has('config')) {
      setThumbnailDimensionsStyle(this, this.config ?? null);
      this.style.setProperty(
        '--advanced-camera-card-thumbnails-start-offset',
        String(this.config?.start_offset ?? 2),
      );
      const direction = this._getDirection();
      if (direction) {
        this.setAttribute('direction', direction);
      } else {
        this.removeAttribute('direction');
      }
    }

    const renderProperties = [
      'cameraManager',
      'config',
      'transitionEffect',
      'viewManagerEpoch',
    ] as const;
    if (renderProperties.some((prop) => changedProps.has(prop))) {
      this._thumbnails = this._renderThumbnails();
    }

    if (changedProps.has('viewManagerEpoch')) {
      void this._recordingEvents.update(
        this.viewManagerEpoch?.manager.getView(),
        this._builder,
        this.cameraManager,
        this.cardWideConfig?.performance?.features.media_chunk_size,
      );
      this.style.setProperty(
        '--advanced-camera-card-carousel-thumbnail-opacity',
        !this.fadeThumbnails || this._getSelectedSlide() === null ? '1.0' : '0.4',
      );
    }
  }

  private _getSelectedSlide(): number | null {
    const view = this.viewManagerEpoch?.manager.getView();
    const selectedIndex = view?.queryResults?.getSelectedIndex() ?? null;
    // The recording that is playing is not one of the events on show.
    if (selectedIndex === null || this._recordingEvents.getEvents(view)) {
      return null;
    }
    const hasUpFolder = !!getUpFolderItem(this._getFolderNavOptions());
    const resultCount = view?.queryResults?.getResults()?.length ?? 0;
    const displayIndex =
      this.config?.order === 'oldest_first'
        ? selectedIndex
        : resultCount - 1 - selectedIndex;
    return hasUpFolder ? displayIndex + 1 : displayIndex;
  }

  private _fireMediaSelect(item: ViewMedia): void {
    fireAdvancedCameraCardEvent<ThumbnailMediaSelect>(
      this,
      'thumbnails-carousel:media-select',
      { media: item },
    );
  }

  private _handleMediaClick(item: ViewMedia): void {
    this._fireMediaSelect(item);
    if (this.viewManagerEpoch) {
      navigateToMedia(item, {
        viewManagerEpoch: this.viewManagerEpoch,
        modifiers: [new RemoveContextViewModifier(['timeline', 'mediaViewer'])],
      });
    }
  }

  private _renderThumbnail(
    item: ViewItem,
    selected: boolean,
    clickCallback: (item: ViewItem, ev: Event) => void,
    seekTarget?: Date,
    filterFavorite?: boolean,
  ): TemplateResult {
    const classes = {
      embla__slide: true,
      'slide-selected': selected,
    };

    return html` <advanced-camera-card-thumbnail
      clickable
      class="${classMap(classes)}"
      .cameraManager=${this.cameraManager}
      .hass=${this.hass}
      .filterFavorite=${filterFavorite}
      .item=${item}
      .viewManagerEpoch=${this.viewManagerEpoch}
      .viewItemManager=${this.viewItemManager}
      .seek=${seekTarget &&
      ViewItemClassifier.isMedia(item) &&
      item.includesTime(seekTarget)
        ? seekTarget
        : undefined}
      .thumbnailStyle=${this._getResolvedThumbnailStyle() ?? undefined}
      .size=${this.config?.size}
      .aspectRatio=${this.config?.aspect_ratio}
      ?show_favorite_control=${this.config?.show_favorite_control}
      ?show_timeline_control=${this.config?.show_timeline_control}
      ?show_download_control=${this.config?.show_download_control}
      ?show_info_control=${this.config?.show_info_control}
      ?show_duration=${this.config?.show_duration}
      .actionHandler=${actionHandler({ hasHold: true })}
      @action=${(ev: CustomEvent<Interaction>) => {
        stopEventFromActivatingCardWideActions(ev);

        if (ev.detail.action === 'tap') {
          clickCallback(item, ev);
        } else if (ev.detail.action === 'hold') {
          showMediaInfoNotification(this, item, {
            hass: this.hass,
            cameraManager: this.cameraManager,
            viewItemManager: this.viewItemManager,
            viewManagerEpoch: this.viewManagerEpoch,
            filterFavorite,
          });
        }
      }}
    >
    </advanced-camera-card-thumbnail>`;
  }

  private _renderThumbnails(): TemplateResult[] {
    const upFolderItem = getUpFolderItem(this._getFolderNavOptions());
    const thumbnails: TemplateResult[] = upFolderItem
      ? [
          this._renderThumbnail(upFolderItem, false, (_item: ViewItem, ev: Event) => {
            stopEventFromActivatingCardWideActions(ev);
            navigateUp(this._getFolderNavOptions());
          }),
        ]
      : [];
    const view = this.viewManagerEpoch?.manager.getView();
    const selectedIndex = this._getSelectedSlide();

    const events = this._recordingEvents.getEvents(view);

    // By default the thumbnails show the most recent media first (the query
    // results place the most recent media at the end for use in the viewer).
    const items = events ?? view?.queryResults?.getResults() ?? [];
    const ordered = this.config?.order === 'oldest_first' ? items : [...items].reverse();
    for (const item of ordered) {
      const clickHandler = (item: ViewItem, ev: Event) => {
        stopEventFromActivatingCardWideActions(ev);
        if (events && ViewItemClassifier.isMedia(item)) {
          this._fireMediaSelect(item);
          this._recordingEvents.select(item, this.viewManagerEpoch, [
            new RemoveContextViewModifier(['timeline', 'mediaViewer']),
          ]);
        } else if (ViewItemClassifier.isMedia(item)) {
          this._handleMediaClick(item);
        } else if (ViewItemClassifier.isFolder(item)) {
          navigateDownIntoFolder(item, this._getFolderNavOptions());
        }
      };
      thumbnails.push(
        this._renderThumbnail(
          item,
          selectedIndex === thumbnails.length,
          clickHandler,
          view?.context?.mediaViewer?.seek,
          getBooleanQueryFilter('favorite', view?.query, item) ?? undefined,
        ),
      );
    }

    return thumbnails;
  }

  private _getDirection(): CarouselDirection | null {
    if (this.config?.mode === 'left' || this.config?.mode === 'right') {
      return 'vertical';
    } else if (this.config?.mode === 'above' || this.config?.mode === 'below') {
      return 'horizontal';
    }
    return null;
  }

  private _getResolvedThumbnailStyle(): ResolvedThumbnailStyle | null {
    if (!this.config) {
      return null;
    }
    return resolveThumbnailStyle(this.config, {
      placement:
        this._getDirection() === 'vertical'
          ? 'surround-vertical'
          : 'surround-horizontal',
    });
  }

  protected updated(changedProps: PropertyValues): void {
    super.updated(changedProps);

    // The native list scrolls the selected thumbnail into view itself (the
    // carousel does this for horizontal thumbnails).
    const selected = this._getSelectedSlide();
    if (this._getDirection() === 'vertical' && selected !== this._scrolledToSlide) {
      this._scrolledToSlide = selected;
      this._scrollListToSelected();
    }
  }

  // Scroll only the list. Not scrollIntoView(), which also scrolls every
  // ancestor, including the one that hides a closed drawer, so selecting a clip
  // elsewhere would pull the drawer open.
  private _scrollListToSelected(): void {
    const list = this.renderRoot.querySelector<HTMLElement>('.native-list');
    const slide = list?.querySelector<HTMLElement>('.slide-selected');
    if (!list || !slide) {
      return;
    }
    const listBox = list.getBoundingClientRect();
    const slideBox = slide.getBoundingClientRect();
    const delta =
      slideBox.top < listBox.top
        ? slideBox.top - listBox.top
        : slideBox.bottom > listBox.bottom
          ? slideBox.bottom - listBox.bottom
          : 0;
    if (delta) {
      list.scrollBy({ top: delta, behavior: 'smooth' });
    }
  }

  protected render(): TemplateResult | void {
    if (!this._thumbnails.length || !this.config?.mode || this.config.mode === 'none') {
      return;
    }

    // A vertical (left or right drawer) list scrolls natively: smoother on
    // touch screens than dragging a carousel, especially with many thumbnails.
    if (this._getDirection() === 'vertical') {
      return html`<div class="native-list ${classMap({ fade: this.fadeThumbnails })}">
        ${this._thumbnails}
      </div>`;
    }

    return html`<advanced-camera-card-carousel
      class="${classMap({ fade: this.fadeThumbnails })}"
      direction=${this._getDirection() ?? 'horizontal'}
      .selected=${this._getSelectedSlide()}
      .dragFree=${true}
    >
      ${this._thumbnails}
    </advanced-camera-card-carousel> `;
  }

  static get styles(): CSSResultGroup {
    return unsafeCSS(thumbnailCarouselStyle);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'advanced-camera-card-thumbnail-carousel': AdvancedCameraCardThumbnailCarousel;
  }
}
