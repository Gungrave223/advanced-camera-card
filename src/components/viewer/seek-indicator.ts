import { css, html, LitElement, type CSSResultGroup, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';

import type { SeekSide } from '../../components-lib/viewer/double-tap-seek.js';
import { Timer } from '../../utils/timer.js';

import '../icon.js';

const VISIBLE_SECONDS = 0.8;

/**
 * Briefly shows how far a double tap skipped, on the side that was tapped.
 * Repeated skips on the same side add up while it is on screen.
 */
@customElement('advanced-camera-card-viewer-seek-indicator')
export class AdvancedCameraCardViewerSeekIndicator extends LitElement {
  @state()
  private _side: SeekSide | null = null;

  @state()
  private _seconds = 0;

  private _timer = new Timer();

  public show(side: SeekSide, seconds: number): void {
    this._seconds = this._side === side ? this._seconds + seconds : seconds;
    this._side = side;
    this._timer.start(VISIBLE_SECONDS, () => {
      this._side = null;
      this._seconds = 0;
    });
  }

  disconnectedCallback(): void {
    this._timer.stop();
    this._side = null;
    this._seconds = 0;
    super.disconnectedCallback();
  }

  protected render(): TemplateResult | void {
    if (!this._side) {
      return;
    }
    const back = this._side === 'left';
    return html`<div class=${classMap({ indicator: true, left: back, right: !back })}>
      <advanced-camera-card-icon
        .icon=${{ icon: back ? 'mdi:rewind' : 'mdi:fast-forward' }}
      ></advanced-camera-card-icon>
      <span>${back ? '−' : '+'}${this._seconds}s</span>
    </div>`;
  }

  static get styles(): CSSResultGroup {
    return css`
      :host {
        position: absolute;
        inset: 0;
        z-index: 3;
        /* Taps must still reach the video underneath. */
        pointer-events: none;
      }
      .indicator {
        position: absolute;
        top: 50%;
        transform: translateY(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 14px 16px;
        border-radius: 32px;
        background: rgba(0, 0, 0, 0.55);
        color: white;
        font-size: 14px;
        font-weight: 500;
        --mdc-icon-size: 36px;
      }
      .left {
        left: 12%;
      }
      .right {
        right: 12%;
      }
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'advanced-camera-card-viewer-seek-indicator': AdvancedCameraCardViewerSeekIndicator;
  }
}
