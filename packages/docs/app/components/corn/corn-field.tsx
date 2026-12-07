import { useCallback, useEffect, useRef, useState } from "react";

import { plant } from "./app";
import { colors, sow } from "./canvas";

const names = Object.keys(colors);
const idleColors = names.filter((name) => name !== "yellow");

type World = {
  corn: ReturnType<typeof sow>;
  field: ReturnType<typeof plant>["field"];
  stop: () => void;
};

/**
 * The whole homepage demo: a field of corn where every kernel is a plain
 * object with one effect, and one line of code that sets one kernel's color.
 */
export function CornField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const fpsRef = useRef<HTMLElement>(null);
  const graphRef = useRef<SVGPolylineElement>(null);
  const world = useRef<World | null>(null);
  const boxed = useRef({ kernel: -1, until: 0 });
  const colorRef = useRef("red");

  const [target, setTarget] = useState(0);
  const [color, setColor] = useState("red");
  const [ran, setRan] = useState(0);
  const [total, setTotal] = useState(0);
  const [noGl, setNoGl] = useState(false);

  // Run line 4 exactly as it reads on the page, and count what ran.
  const write = useCallback((kernel: number, next: string) => {
    const w = world.current;
    if (!w) return;
    const before = w.corn.stats.paints;
    w.field.kernels[kernel].color = next;
    const count = w.corn.stats.paints - before;
    colorRef.current = next;
    setTarget(kernel);
    setColor(next);
    setRan(count);
    boxed.current = { kernel: count ? kernel : -1, until: performance.now() + 2600 };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    let cancelled = false;
    let width = 0;
    let idleTimer = 0;
    let loopId = 0;
    let touched = false;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const teardown = () => {
      world.current?.stop();
      world.current?.corn.stop();
      world.current = null;
    };

    const build = () => {
      teardown();
      width = canvas.clientWidth;
      const corn = sow(canvas);
      if (!corn.start()) setNoGl(true);
      const { field, stop } = plant(corn);
      world.current = { corn, field, stop };
      setTotal(field.kernels.length);
      write(corn.middle(), colorRef.current === "yellow" ? "red" : colorRef.current);
    };

    // Until someone touches the page, it picks the next color by itself.
    const idle = () => {
      if (touched || still || !world.current) return;
      const next = idleColors[(idleColors.indexOf(colorRef.current) + 1) % idleColors.length];
      write(world.current.corn.middle(), next);
      idleTimer = window.setTimeout(idle, 2600);
    };
    const touch = () => {
      touched = true;
      clearTimeout(idleTimer);
    };

    // A phone's address bar changes the height while scrolling; only re-sow
    // when the width changes.
    let resizeTimer = 0;
    const onResize = () => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (canvas.clientWidth !== width) build();
      }, 200);
    };

    // Frames a second, measured every frame and averaged over the last half
    // second, with a graph of the last ten seconds.
    const recent: number[] = [];
    const history: number[] = [];
    let last = performance.now();
    let shown = 0;
    const loop = (now: number) => {
      recent.push(now - last);
      last = now;
      if (recent.length > 30) recent.shift();
      if (now - shown > 250) {
        shown = now;
        const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
        const rate = Math.min(240, 1000 / avg);
        if (fpsRef.current) fpsRef.current.textContent = String(Math.round(rate));
        history.push(rate);
        if (history.length > 40) history.shift();
        const top = Math.max(65, ...history);
        graphRef.current?.setAttribute(
          "points",
          history
            .map(
              (r, k) =>
                `${(((40 - history.length + k) / 39) * 90).toFixed(1)},${(21 - (r / top) * 19).toFixed(1)}`,
            )
            .join(" "),
        );
      }
      const box = boxRef.current;
      const { kernel, until } = boxed.current;
      if (box) {
        box.hidden = !world.current || kernel < 0 || now > until;
        if (!box.hidden) {
          const at = world.current!.corn.where(kernel);
          box.style.transform = `translate(${at.x}px, ${at.y}px)`;
        }
      }
      loopId = requestAnimationFrame(loop);
    };

    const fontReady = document.fonts?.load
      ? document.fonts.load('900 100px "Geist"')
      : Promise.resolve();
    Promise.race([fontReady, new Promise((r) => setTimeout(r, 2500))])
      .catch(() => {})
      .then(() => {
        if (cancelled) return;
        build();
        loopId = requestAnimationFrame(loop);
        idleTimer = window.setTimeout(idle, 1600);
      });

    addEventListener("resize", onResize);
    addEventListener("pointerdown", touch, true);
    addEventListener("keydown", touch, true);
    return () => {
      cancelled = true;
      clearTimeout(idleTimer);
      clearTimeout(resizeTimer);
      cancelAnimationFrame(loopId);
      removeEventListener("resize", onResize);
      removeEventListener("pointerdown", touch, true);
      removeEventListener("keydown", touch, true);
      teardown();
    };
  }, [write]);

  const onCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const w = world.current;
    if (!w) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const kernel = w.corn.nearest(e.clientX - rect.left, e.clientY - rect.top);
    if (kernel >= 0) write(kernel, colorRef.current === "yellow" ? "red" : colorRef.current);
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        className="sg-corn-canvas"
        aria-hidden="true"
        onClick={onCanvasClick}
      />
      <div ref={boxRef} className="sg-corn-box" hidden />
      <section className="sg-corn-card" aria-label="Example">
        <p className="sg-corn-lede">
          Reactive objects for React. Change one property and only the code that read it runs again.
        </p>
        {noGl && <p className="sg-corn-nogl">This browser could not draw the corn.</p>}
        <div className="sg-corn-code">
          <div className="sg-ln">
            <i>1</i>
            <span>
              const field = createReactive({"{ kernels }"}){" "}
              <em>// {total ? total.toLocaleString() : "…"} plain objects</em>
            </span>
          </div>
          <div className="sg-ln">
            <i>2</i>
            <span>field.kernels.forEach((k, i) =&gt; effect(() =&gt; paint(i, k.color)))</span>
          </div>
          <div className="sg-ln">
            <i>3</i>
            <span>
              <em>// pick a color, or click any kernel</em>
            </span>
          </div>
          <div className="sg-ln sg-ln-hot">
            <i>4</i>
            <span>
              field.kernels[<b>{target}</b>].color ={" "}
              <label
                className="sg-pick"
                style={{ "--swatch": colors[color] } as React.CSSProperties}
              >
                <select
                  aria-label="Color"
                  value={color}
                  style={{ width: `calc(${color.length + 2}ch + 46px)` }}
                  onChange={(e) => write(target, e.currentTarget.value)}
                >
                  {names.map((name) => (
                    <option key={name} value={name}>
                      "{name}"
                    </option>
                  ))}
                </select>
              </label>
            </span>
          </div>
        </div>
        <footer className="sg-corn-foot">
          <p aria-live="polite">
            <b>{ran}</b> of {total.toLocaleString()} effects ran
          </p>
          <p className="sg-corn-fps">
            <svg viewBox="0 0 90 22" preserveAspectRatio="none" aria-hidden="true">
              <polyline ref={graphRef} points="" />
            </svg>
            <span>
              <b ref={fpsRef}>0</b> fps
            </span>
          </p>
        </footer>
      </section>
    </>
  );
}
