/**
 * Runs a measure the observers call for. At once by default; React passes `flushSync`, so the state
 * the measure sets is painted in the same frame as the layout that called for it.
 */
export type MeasureScheduler = (measure: () => void) => void;

export interface LayoutWatcherOptions {
  /** Element whose children are watched coming and going: the targets are then read anew. */
  root: Element;
  /** Elements whose size is watched, as they are now. */
  targets: () => Iterable<Element>;
  /** Reads the layout and reports it. */
  measure: () => void;
  /** How a measure called by the observers runs; `update` measures at once. */
  schedule?: MeasureScheduler;
}

const runAtOnce: MeasureScheduler = (measure) => measure();

/**
 * Measures again whenever one of the targets is resized or `root`'s children change. Without
 * `ResizeObserver` or `MutationObserver` (on the server, say) it measures only on `update`.
 */
export default class LayoutWatcher {
  private _options: LayoutWatcherOptions;
  private _resizeObserver: ResizeObserver | null;
  private _mutationObserver: MutationObserver | null;

  constructor(options: LayoutWatcherOptions) {
    this._options = options;
    const schedule = options.schedule ?? runAtOnce;
    this._resizeObserver =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => schedule(options.measure));
    this._mutationObserver =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(() => {
            this._observe();
            schedule(options.measure);
          });
    this._mutationObserver?.observe(options.root, { childList: true });
  }

  /** Watches the targets as they are now, and measures at once. */
  update(): void {
    this._observe();
    this._options.measure();
  }

  /** Stops watching. */
  disconnect(): void {
    this._resizeObserver?.disconnect();
    this._mutationObserver?.disconnect();
  }

  private _observe(): void {
    const resizeObserver = this._resizeObserver;
    if (!resizeObserver) return;
    resizeObserver.disconnect();
    for (const target of this._options.targets()) resizeObserver.observe(target);
  }
}
