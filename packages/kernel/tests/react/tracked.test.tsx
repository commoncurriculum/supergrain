import { computed, createReactive, computedList } from "@supergrain/kernel";
import { tracked, For, useComputed } from "@supergrain/kernel/react";
import { render, cleanup, act } from "@testing-library/react";
import { Suspense, startTransition } from "react";
import { describe, it, expect, afterEach } from "vitest";

afterEach(() => cleanup());

interface RowData {
  id: number;
  label: string;
}
interface AppState {
  data: RowData[];
  selected: number | null;
}

function getRows(container: HTMLElement) {
  return Array.from(container.querySelectorAll("tr")).map((tr) => {
    const tds = tr.querySelectorAll("td");
    return {
      id: tds[0]?.textContent ?? "",
      label: tds[1]?.textContent ?? "",
      className: tr.className,
    };
  });
}

describe("tracked()", () => {
  describe("per-component scoping", () => {
    it("label change re-renders only the affected Row, not App", async () => {
      const store = createReactive<AppState>({ data: [], selected: null });
      let appRenders = 0;
      let row1Renders = 0;
      let row2Renders = 0;

      const Row = tracked(({ item }: { item: RowData; label: string }) => {
        if (item.id === 1) row1Renders++;
        if (item.id === 2) row2Renders++;
        return (
          <tr>
            <td>{item.id}</td>
            <td>{item.label}</td>
          </tr>
        );
      });

      const App = tracked(() => {
        appRenders++;
        return (
          <For each={store.data}>
            {(item: RowData) => <Row key={item.id} item={item} label={item.label} />}
          </For>
        );
      });

      const { container } = render(
        <table>
          <tbody>
            <App />
          </tbody>
        </table>,
      );
      await act(async () => {
        store.data = [
          { id: 1, label: "one" },
          { id: 2, label: "two" },
        ];
      });

      const appAfter = appRenders;
      const row1After = row1Renders;
      const row2After = row2Renders;

      // Change only row 1's label
      await act(async () => {
        store.data[0]!.label = "ONE UPDATED";
      });

      expect(row1Renders).toBe(row1After + 1); // Row 1 re-rendered exactly once
      expect(row2Renders).toBe(row2After); // Row 2 did NOT
      expect(appRenders).toBe(appAfter); // App did NOT

      const rows = getRows(container.querySelector("tbody")!);
      expect(rows[0]!.label).toBe("ONE UPDATED");
      expect(rows[1]!.label).toBe("two");
    });

    it("selection change re-renders App (reads selected) but only affected Rows via memo", async () => {
      const store = createReactive<AppState>({ data: [], selected: null });
      let appRenders = 0;

      const Row = tracked(({ item, isSelected }: { item: RowData; isSelected: boolean }) => {
        return (
          <tr className={isSelected ? "danger" : ""}>
            <td>{item.id}</td>
            <td>{item.label}</td>
          </tr>
        );
      });

      const App = tracked(() => {
        appRenders++;
        const selected = store.selected;
        return (
          <For each={store.data}>
            {(item: RowData) => <Row key={item.id} item={item} isSelected={selected === item.id} />}
          </For>
        );
      });

      const { container } = render(
        <table>
          <tbody>
            <App />
          </tbody>
        </table>,
      );
      await act(async () => {
        store.data = [
          { id: 1, label: "one" },
          { id: 2, label: "two" },
          { id: 3, label: "three" },
        ];
      });

      await act(async () => {
        store.selected = 2;
      });

      const rows = getRows(container.querySelector("tbody")!);
      expect(rows[0]!.className).toBe("");
      expect(rows[1]!.className).toBe("danger");
      expect(rows[2]!.className).toBe("");
    });
  });

  describe("structural operations", () => {
    let store: any;
    let container: HTMLElement;

    function setup() {
      const s = createReactive<AppState>({ data: [], selected: null });
      store = s;

      const Row = tracked(({ item, isSelected }: { item: RowData; isSelected: boolean }) => {
        return (
          <tr className={isSelected ? "danger" : ""}>
            <td>{item.id}</td>
            <td>{item.label}</td>
          </tr>
        );
      });

      const App = tracked(() => {
        const selected = store.selected;
        return (
          <For each={store.data}>
            {(item: RowData) => <Row key={item.id} item={item} isSelected={selected === item.id} />}
          </For>
        );
      });

      const result = render(
        <table>
          <tbody>
            <App />
          </tbody>
        </table>,
      );
      container = result.container.querySelector("tbody")!;
    }

    it("create rows", async () => {
      setup();
      await act(async () => {
        store.data = [
          { id: 1, label: "a" },
          { id: 2, label: "b" },
        ];
      });
      expect(getRows(container)).toHaveLength(2);
      expect(getRows(container)[0]).toEqual({ id: "1", label: "a", className: "" });
    });

    it("replace all rows", async () => {
      setup();
      await act(async () => {
        store.data = [{ id: 1, label: "a" }];
      });
      await act(async () => {
        store.data = [{ id: 10, label: "x" }];
      });
      const rows = getRows(container);
      expect(rows).toHaveLength(1);
      expect(rows[0]!.id).toBe("10");
    });

    it("partial update modifies every 10th row", async () => {
      setup();
      await act(async () => {
        store.data = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, label: `item ${i + 1}` }));
      });
      await act(async () => {
        for (let i = 0; i < store.data.length; i += 10) {
          store.data[i].label += " !!!";
        }
      });
      const rows = getRows(container);
      expect(rows[0]!.label).toBe("item 1 !!!");
      expect(rows[1]!.label).toBe("item 2");
      expect(rows[10]!.label).toBe("item 11 !!!");
    });

    it("swap rows", async () => {
      setup();
      await act(async () => {
        store.data = Array.from({ length: 1000 }, (_, i) => ({
          id: i + 1,
          label: `item ${i + 1}`,
        }));
      });
      await act(async () => {
        const a = store.data[1];
        const b = store.data[998];
        store.data[1] = b;
        store.data[998] = a;
      });
      const rows = getRows(container);
      expect(rows[1]!.id).toBe("999");
      expect(rows[998]!.id).toBe("2");
      expect(rows[0]!.id).toBe("1");
    });

    it("remove row via splice", async () => {
      setup();
      await act(async () => {
        store.data = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, label: `item ${i + 1}` }));
      });
      await act(async () => {
        const idx = store.data.findIndex((d: any) => d.id === 3);
        store.data.splice(idx, 1);
      });
      const rows = getRows(container);
      expect(rows).toHaveLength(9);
      expect(rows[2]!.id).toBe("4"); // id=3 removed, id=4 shifted up
    });

    it("append rows via push", async () => {
      setup();
      await act(async () => {
        store.data = [{ id: 1, label: "a" }];
      });
      await act(async () => {
        store.data.push({ id: 2, label: "b" }, { id: 3, label: "c" });
      });
      expect(getRows(container)).toHaveLength(3);
    });

    it("clear all rows", async () => {
      setup();
      await act(async () => {
        store.data = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, label: `item ${i + 1}` }));
      });
      expect(getRows(container)).toHaveLength(100);
      await act(async () => {
        store.data = [];
        store.selected = null;
      });
      expect(getRows(container)).toHaveLength(0);
    });
  });

  describe("safe on non-reactive components", () => {
    it("works as memo() when no reactive proxies are read", async () => {
      let renders = 0;
      const Static = tracked(({ text }: { text: string }) => {
        renders++;
        return <div>{text}</div>;
      });

      const { rerender } = render(<Static text="hello" />);
      expect(renders).toBe(1);

      // Same props → memo skips
      rerender(<Static text="hello" />);
      expect(renders).toBe(1);

      // Different props → re-renders
      rerender(<Static text="world" />);
      expect(renders).toBe(2);
    });
  });

  describe("nested tracked components", () => {
    it("parent and child have independent subscriptions", async () => {
      const store = createReactive({ parent: "p", child: "c" });
      let parentRenders = 0;
      let childRenders = 0;

      const Child = tracked(() => {
        childRenders++;
        return <span>{store.child}</span>;
      });

      const Parent = tracked(() => {
        parentRenders++;
        return (
          <div>
            <span>{store.parent}</span>
            <Child />
          </div>
        );
      });

      render(<Parent />);
      const pAfter = parentRenders;
      const cAfter = childRenders;

      // Change only child property
      await act(async () => {
        store.child = "C UPDATED";
      });
      expect(childRenders).toBe(cAfter + 1); // Child re-rendered exactly once
      expect(parentRenders).toBe(pAfter); // Parent did NOT re-render

      // Change only parent property
      const cAfter2 = childRenders;
      await act(async () => {
        store.parent = "P UPDATED";
      });
      expect(parentRenders).toBe(pAfter + 1); // Parent re-rendered exactly once
      expect(childRenders).toBe(cAfter2); // Child did NOT re-render
    });
  });
  describe("computeds read during render", () => {
    it("keep their cached state across re-renders", async () => {
      const store = createReactive({ shown: "a", heavy: 1 });
      let heavyRuns = 0;

      const View = tracked(() => {
        const heavy = useComputed(() => {
          heavyRuns++;
          return store.heavy * 2;
        });
        return (
          <span>
            {store.shown} {heavy}
          </span>
        );
      });

      const { container } = render(<View />);
      expect(heavyRuns).toBe(1);

      // Re-renders View, but `heavy` didn't change: it must not recompute.
      await act(async () => {
        store.shown = "b";
      });
      expect(container.textContent).toBe("b 2");
      expect(heavyRuns).toBe(1);

      await act(async () => {
        store.heavy = 2;
      });
      expect(container.textContent).toBe("b 4");
      expect(heavyRuns).toBe(2);
    });

    it("keep a plain computed's cached value across re-renders", async () => {
      const store = createReactive({ shown: "a", heavy: 1 });
      let heavyRuns = 0;
      const heavy = computed(() => {
        heavyRuns++;
        return store.heavy * 2;
      });

      const View = tracked(() => (
        <span>
          {store.shown} {heavy()}
        </span>
      ));

      const { container } = render(<View />);
      expect(heavyRuns).toBe(1);

      // Re-renders View, but `heavy` didn't change: it must not recompute.
      await act(async () => {
        store.shown = "b";
      });
      expect(container.textContent).toBe("b 2");
      expect(heavyRuns).toBe(1);

      await act(async () => {
        store.heavy = 2;
      });
      expect(container.textContent).toBe("b 4");
      expect(heavyRuns).toBe(2);
    });

    it("let a computedList update one row per change", async () => {
      const store = createReactive({
        tasks: Array.from({ length: 100 }, (_, id) => ({ id, done: false })),
      });
      let filterCalls = 0;
      const firstThree = computedList(() => store.tasks)
        .filter((task) => (filterCalls++, !task.done))
        .limit(3);

      const List = tracked(() => (
        <span>
          {firstThree()
            .map((task) => task.id)
            .join(",")}
        </span>
      ));

      const { container } = render(<List />);
      expect(container.textContent).toBe("0,1,2");

      filterCalls = 0;
      await act(async () => {
        store.tasks[1]!.done = true;
      });
      expect(container.textContent).toBe("0,2,3");
      expect(filterCalls).toBe(1);
    });

    it("keep a computedList the render reads twice", async () => {
      const store = createReactive({
        shown: "a",
        tasks: Array.from({ length: 10 }, (_, id) => ({ id })),
      });
      let filterCalls = 0;
      const tasks = computedList(() => store.tasks).filter(() => (filterCalls++, true));

      const List = tracked(() => (
        <span>
          {store.shown} {tasks().length} {tasks()[0]!.id}
        </span>
      ));

      const { container } = render(<List />);
      expect(container.textContent).toBe("a 10 0");

      // Re-renders List, but the list didn't change: it must not run again.
      filterCalls = 0;
      await act(async () => {
        store.shown = "b";
      });
      expect(container.textContent).toBe("b 10 0");
      expect(filterCalls).toBe(0);
    });

    it("are released by the first change after no render reads them any more", async () => {
      const store = createReactive({ useHeavy: true, heavy: 1 });
      let heavyRuns = 0;
      const heavy = computed(() => {
        heavyRuns++;
        return store.heavy;
      });

      const View = tracked(() => <span>{store.useHeavy ? heavy() : "none"}</span>);

      const { container } = render(<View />);
      await act(async () => {
        store.useHeavy = false;
      });
      expect(container.textContent).toBe("none");

      // The effect still links `heavy` until it next runs: the first change
      // may recompute it once, and the run lets it go.
      const runs = heavyRuns;
      await act(async () => {
        store.heavy = 2;
      });
      expect(heavyRuns - runs).toBeLessThanOrEqual(1);
      // Nothing reads it now: changing its input neither recomputes it nor
      // re-renders View.
      const released = heavyRuns;
      await act(async () => {
        store.heavy = 3;
      });
      expect(heavyRuns).toBe(released);
      expect(container.textContent).toBe("none");
    });
  });

  describe("a render that suspends", () => {
    it("keeps following what the shown render read", async () => {
      const store = createReactive({ waiting: false, count: 0 });
      const never = new Promise<never>(() => {});
      const Counter = tracked(() => {
        // Throws before reading `count`, so this render's effect never sees it.
        if (store.waiting) throw never;
        return <span>{store.count}</span>;
      });
      const { container } = render(
        <Suspense fallback={<i>loading</i>}>
          <Counter />
        </Suspense>,
      );
      expect(container.textContent).toBe("0");
      // A transition keeps the shown screen while the new render suspends.
      await act(async () => {
        startTransition(() => {
          store.waiting = true;
        });
      });
      expect(container.textContent).toBe("0");
      // The shown screen read `count`, so a change to it renders again
      // (an urgent render, which suspends to the fallback).
      await act(async () => {
        store.count = 1;
      });
      expect(container.textContent).toContain("loading");
    });
  });
});
