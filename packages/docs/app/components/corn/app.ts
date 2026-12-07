import type { Corn } from "./canvas";

import { createReactive, effect } from "@supergrain/kernel";

// The code on the homepage, for real: one plain object per kernel, and one
// effect per kernel that repaints it when its color changes.
export function plant(corn: Corn) {
  const field = createReactive({
    kernels: Array.from({ length: corn.count }, () => ({ color: "yellow" })),
  });
  const stops = field.kernels.map((kernel, i) => effect(() => corn.paint(i, kernel.color)));
  return { field, stop: () => stops.forEach((stop) => stop()) };
}
