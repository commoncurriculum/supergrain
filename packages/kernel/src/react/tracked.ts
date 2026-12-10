import type { Link, ReactiveNode } from "alien-signals/system";

import { effect } from "@supergrain/kernel";
import { getActiveSub, setActiveSub } from "@supergrain/kernel/internal";

/** An effect's node: alien-signals sets `depsTail` to undefined when a run starts. */
type EffectNode = Omit<ReactiveNode, "depsTail"> & { depsTail: Link | undefined };
import { type FC, memo, useEffect, useReducer } from "react";

import { type Disposer, scheduleDisposal } from "./disposal-queue";

/**
 * Wraps a React component with per-component signal scoping.
 *
 * All reactive proxy reads during the component's render are tracked to
 * that component's own alien-signals effect. When any tracked signal
 * changes, only this component re-renders — not the parent.
 *
 * Also wraps the component in React.memo for standard memoization.
 *
 * Safe on non-reactive components: if no reactive proxies are read,
 * the effect has zero dependencies and never fires. The component
 * behaves identically to memo().
 *
 * @example
 * ```tsx
 * // <Provider initial={{ selected: null as number | null }}>...
 *
 * const Row = tracked(({ item }) => {
 *   const store = useStore()
 *   // item.label read is scoped to this Row's effect.
 *   // A label change on this item re-renders only this Row.
 *   const isSelected = useComputed(() => store.selected === item.id)
 *   return (
 *     <tr className={isSelected ? 'danger' : ''}>
 *       <td>{item.id}</td>
 *       <td>{item.label}</td>
 *     </tr>
 *   )
 * })
 *
 * const App = tracked(() => {
 *   const store = Store.useStore()
 *   return (
 *     <For each={store.data}>
 *       {(item) => <Row key={item.id} item={item} />}
 *     </For>
 *   )
 * })
 * ```
 */
export function tracked<P extends object>(Component: FC<P>) {
  const Tracked: FC<P> = (props: P) => {
    const [, update] = useReducer(increment, 0);
    // The tracker lives on the dispatch function, which is stable per
    // component instance, so it takes no extra hook.
    const holder = update as unknown as { __sg?: Tracker };
    const tracker = (holder.__sg ??= new Tracker(update));
    useEffect(tracker.mount, NO_DEPS);
    const node = tracker.node ?? tracker.start();

    // Track from the start of the effect's dependency list, reusing its links
    // in order, so a re-render doesn't add a second link per read.
    node.depsTail = undefined;
    const outer = setActiveSub(node as ReactiveNode);
    let rendered = false;
    try {
      const result = Component(props); // eslint-disable-line new-cap -- React function component call
      rendered = true;
      return result;
    } finally {
      // Restored even when Component(props) throws (Suspense throws a
      // Promise): otherwise every later signal read in the app would
      // subscribe to this component's effect.
      setActiveSub(outer);
      // A render that threw never shows: keep following what the shown one read.
      if (rendered) tracker.shownTail = node.depsTail;
      else node.depsTail = tracker.shownTail;
    }
  };

  return memo(Tracked);
}

const increment = (n: number): number => n + 1;
const NO_DEPS: ReadonlyArray<unknown> = [];

/**
 * One component instance's effect, made once and kept until it truly
 * unmounts. Renders track into its node; when a read changes, it re-renders.
 *
 * An effect run drops every dependency the run didn't read, and this one
 * reads nothing: it only asks React to re-render. Left alone, that would
 * leave each computed the component read without a subscriber, so it drops
 * its cached state, and a re-render that suspends would follow nothing. So
 * the run keeps the dependencies the shown render read, by ending its
 * dependency list where that render's ended (`shownTail`); only links past
 * it, left over from older renders, are dropped.
 */
class Tracker implements Disposer {
  /** The effect's node, which renders track into. Undefined before the first render and after disposal. */
  node: EffectNode | undefined = undefined;
  /** The last link the shown render tracked, or undefined if it read nothing. */
  shownTail: Link | undefined = undefined;
  /** Disposes the effect. */
  stop: (() => void) | undefined = undefined;
  mounted = false;

  /** The effect's body: its first run only records the node; later runs re-render. */
  readonly run: () => void;
  /** The mount effect. */
  readonly mount: () => () => void;
  /** The mount effect's cleanup. */
  readonly unmount: () => void;

  constructor(update: () => void) {
    this.run = () => {
      // Inside an effect's run, the active subscriber is that effect.
      const node = getActiveSub() as EffectNode;
      if (this.node === undefined) {
        this.node = node;
        return;
      }
      const tail = this.shownTail;
      // A link the run already unlinked (one to an effect made during a
      // render) can't end the list: then nothing is kept.
      if (tail !== undefined && (tail.prevDep?.nextDep ?? node.deps) === tail) {
        node.depsTail = tail;
      }
      update();
    };
    this.mount = () => {
      this.mounted = true;
      // Shown again after its effect was disposed (an <Activity> hid it):
      // render again, to track into a new one.
      if (this.stop === undefined) update();
      return this.unmount;
    };
    // Disposal waits until after the next paint. Unlinking is pure
    // bookkeeping with no observable output; running 1,000 of them inside
    // React's unmount commit blocks presentation of the frame that removes
    // the rows. An effect firing before then only calls `update` on an
    // unmounted component, a no-op in React.
    this.unmount = () => {
      this.mounted = false;
      scheduleDisposal(this);
    };
  }

  /** Make the effect, outside any active subscriber so whatever effect is running doesn't own it. */
  start(): EffectNode {
    const outer = setActiveSub(undefined);
    try {
      this.stop = effect(this.run);
    } finally {
      setActiveSub(outer);
    }
    return this.node!;
  }

  /**
   * Dispose the effect, unless the component mounted again meanwhile:
   * StrictMode in development unmounts and remounts every component once.
   * Each unmount queues it, so it may run twice.
   */
  dispose(): void {
    if (this.mounted || this.stop === undefined) return;
    this.stop();
    this.stop = undefined;
    this.node = undefined;
    this.shownTail = undefined;
  }
}
