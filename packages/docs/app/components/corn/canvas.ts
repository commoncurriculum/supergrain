// Draws the corn. It never touches the store: the app tells it what color each
// kernel is (paint). Each kernel's small movement lives here, in one WebGL loop.

const ripe = ["#ffd23f", "#ffdc5e", "#f7c531", "#ffe27a", "#f2b928"];
const dry = ["#8a5a1f", "#7b4e1a", "#94622a", "#6f4517", "#83561f"];

export const colors: Record<string, string> = {
  red: "#e8432a",
  blue: "#3a52e0",
  purple: "#8a3fb0",
  white: "#fff6dc",
  yellow: "#ffd23f",
};

const VERTEX = `
attribute vec2 a_pos; attribute float a_size; attribute float a_ang; attribute vec3 a_col;
uniform vec2 u_view; uniform float u_dpr;
varying float v_ang; varying vec3 v_col; varying float v_px;
void main() {
  gl_Position = vec4(a_pos.x / u_view.x * 2.0 - 1.0, 1.0 - a_pos.y / u_view.y * 2.0, 0.0, 1.0);
  gl_PointSize = a_size * u_dpr;
  v_px = 2.0 / (a_size * u_dpr);
  v_ang = a_ang; v_col = a_col;
}`;

const FRAGMENT = `
precision mediump float;
varying float v_ang; varying vec3 v_col; varying float v_px;
// A kernel of corn: a wide round crown at one end, narrowing to a pale tip.
float kernel(vec2 q, out float w) {
  float t = clamp(q.x / 0.80, -1.0, 1.0);
  w = 0.60 * pow(max(0.0, 1.0 - t * t), 0.42) * (0.46 + 0.54 * smoothstep(-1.0, 0.45, t));
  return abs(q.y) - w + step(0.80, abs(q.x));
}
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float c = cos(v_ang), s = sin(v_ang);
  vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  float w;
  float body = 1.0 - smoothstep(-v_px, v_px, kernel(q, w));
  float ny = clamp(q.y / max(w, 0.03), -1.0, 1.0);
  float lit = dot(vec2(-s, c) * ny, normalize(vec2(-0.5, -0.86)));
  float t = q.x / 0.80;
  float dent = 1.0 - 0.17 * exp(-(pow(q.x - 0.30, 2.0) / 0.05 + q.y * q.y / 0.035));
  vec3 base = mix(v_col, vec3(1.0, 0.95, 0.80) * max(v_col.r, 0.55), 0.7 * smoothstep(-0.30, -0.85, t));
  vec3 col = base * (0.84 + 0.28 * lit) * dent + vec3(1.0, 0.98, 0.9) * pow(max(lit, 0.0), 3.0) * 0.2;
  gl_FragColor = vec4(col * body, body);
}`;

const STRIDE = 7;

export type Corn = ReturnType<typeof sow>;

/** Lays kernels over the whole canvas, with the name picked out in ripe ones. */
export function sow(canvas: HTMLCanvasElement) {
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  const narrow = W < 900;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const step = narrow ? 6 : 12;
  const rowH = step * 0.82;
  const cols = Math.ceil(W / step) + 1;
  const rows = Math.ceil(H / rowH) + 1;
  const N = cols * rows;

  const px = new Float32Array(N);
  const py = new Float32Array(N);
  const ang = new Float32Array(N);
  const size = new Float32Array(N);
  const drawnX = new Float32Array(N);
  const drawnY = new Float32Array(N);
  const cr = new Float32Array(N);
  const cg = new Float32Array(N);
  const cb = new Float32Array(N);
  const pulse = new Float32Array(N);
  const push = new Float32Array(N);
  const big = new Uint8Array(N);
  const inWord = new Uint8Array(N);
  const vertices = new Float32Array(N * STRIDE);

  // Draw the name once, off screen, to find which kernels are in it.
  const ink = document.createElement("canvas");
  ink.width = W;
  ink.height = H;
  const ctx = ink.getContext("2d", { willReadFrequently: true })!;
  const lines = narrow ? ["super", "grain"] : ["supergrain"];
  const face = (px: number) => `900 ${px}px Geist, "Arial Black", system-ui, sans-serif`;
  ctx.font = face(100);
  const fit = Math.min(
    ...lines.map((l) => ((W * (narrow ? 0.92 : 0.86)) / ctx.measureText(l).width) * 100),
  );
  const fontSize = Math.min(fit, narrow ? H * 0.2 : H * 0.3);
  const wordY = narrow ? H * 0.27 : H * 0.34;
  ctx.font = face(fontSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((l, k) =>
    ctx.fillText(l, W / 2, wordY + (k - (lines.length - 1) / 2) * fontSize * 0.92),
  );
  const alpha = ctx.getImageData(0, 0, W, H).data;

  let i = 0;
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++, i++) {
      const x = q * step + (r % 2) * step * 0.5 + (Math.random() - 0.5) * step * 0.3;
      const y = r * rowH + (Math.random() - 0.5) * rowH * 0.3;
      px[i] = x;
      py[i] = y;
      drawnX[i] = x;
      drawnY[i] = y;
      ang[i] = -Math.PI / 2 + (Math.random() - 0.5) * 0.9 + (Math.random() < 0.5 ? 0 : Math.PI);
      size[i] = 0.9 + Math.random() * 0.25;
      const xi = Math.min(W - 1, Math.max(0, x | 0));
      const yi = Math.min(H - 1, Math.max(0, y | 0));
      inWord[i] = alpha[(yi * W + xi) * 4 + 3] > 128 ? 1 : 0;
    }
  }

  const rgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  const stats = { paints: 0 };
  let last = -1;
  let frameId = 0;
  const pointer = { x: -999, y: -999 };
  const onMove = (e: PointerEvent) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  };
  const onLeave = () => {
    pointer.x = -999;
    pointer.y = -999;
  };

  return {
    count: N,
    stats,

    /** Called by one effect per kernel, whenever that kernel's color changes. */
    paint(k: number, color: string) {
      stats.paints++;
      const base = inWord[k] ? ripe : dry;
      const c = rgb(color === "yellow" ? base[k % base.length] : (colors[color] ?? colors.red));
      big[k] = color === "yellow" ? 0 : 1;
      if (cr[k] !== 0 || cg[k] !== 0) {
        pulse[k] = 1;
        last = k;
      }
      cr[k] = c[0];
      cg[k] = c[1];
      cb[k] = c[2];
    },

    /** A kernel near the middle of the name. */
    middle() {
      let best = 0;
      let bestD = Infinity;
      for (let k = 0; k < N; k++) {
        if (!inWord[k]) continue;
        const d = (px[k] - W * 0.5) ** 2 + (py[k] - wordY) ** 2 * 4;
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      return best;
    },

    /** Where a kernel is drawn right now, in canvas pixels. */
    where(k: number) {
      return { x: drawnX[k], y: drawnY[k] };
    },

    /** The kernel nearest a point, or -1. */
    nearest(x: number, y: number) {
      let best = -1;
      let bestD = 14 * 14;
      for (let k = 0; k < N; k++) {
        const d = (drawnX[k] - x) ** 2 + (drawnY[k] - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      return best;
    },

    /** Starts drawing. Returns false if the browser has no WebGL. */
    start() {
      const gl = canvas.getContext("webgl", {
        premultipliedAlpha: true,
        alpha: true,
        antialias: false,
      });
      if (!gl) return false;
      const shader = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAGMENT));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
      const attr = (name: string, n: number, off: number) => {
        const at = gl.getAttribLocation(prog, name);
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, n, gl.FLOAT, false, STRIDE * 4, off * 4);
      };
      attr("a_pos", 2, 0);
      attr("a_size", 1, 2);
      attr("a_ang", 1, 3);
      attr("a_col", 3, 4);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(gl.getUniformLocation(prog, "u_view"), W, H);
      gl.uniform1f(gl.getUniformLocation(prog, "u_dpr"), dpr);

      addEventListener("pointermove", onMove);
      document.addEventListener("pointerleave", onLeave);

      const len = (narrow ? 6.5 : 12.5) / 0.8;
      const sway = still ? 0 : 1;
      const t0 = performance.now();
      const frame = (now: number) => {
        const t = (now - t0) / 1000;
        for (let k = 0; k < N; k++) {
          // Every kernel moves a little, all the time, like cells.
          const a = t * 0.9 + px[k] * 0.011 + py[k] * 0.017;
          let x = px[k] + Math.sin(a + k) * 1.3 * sway;
          let y = py[k] + Math.cos(a * 1.3 + k * 0.7) * 1.1 * sway;
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const d2 = dx * dx + dy * dy;
          const want = d2 < 6400 ? 1 - Math.sqrt(d2) / 80 : 0;
          push[k] += (want - push[k]) * 0.12;
          if (push[k] > 0.002) {
            const d = Math.sqrt(d2) + 0.01;
            x += (dx / d) * push[k] * 14;
            y += (dy / d) * push[k] * 14;
          }
          if (pulse[k] > 0.003) pulse[k] *= 0.965;
          drawnX[k] = x;
          drawnY[k] = y;
          const o = k * STRIDE;
          vertices[o] = x;
          vertices[o + 1] = y;
          vertices[o + 2] = len * size[k] * (1 + big[k] * 1.1 + pulse[k] * 2.4);
          vertices[o + 3] = ang[k] + Math.sin(a * 0.7) * 0.12 * sway;
          vertices[o + 4] = cr[k];
          vertices[o + 5] = cg[k];
          vertices[o + 6] = cb[k];
        }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.POINTS, 0, N);
        // Draw the kernel that last changed on top.
        if (last >= 0 && pulse[last] > 0.003) gl.drawArrays(gl.POINTS, last, 1);
        frameId = requestAnimationFrame(frame);
      };
      frameId = requestAnimationFrame(frame);
      return true;
    },

    stop() {
      cancelAnimationFrame(frameId);
      removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    },
  };
}
