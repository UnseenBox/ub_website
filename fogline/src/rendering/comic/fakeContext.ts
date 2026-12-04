// A canvas stand-in for tests: accepts any drawing call and records it, so painters run
// without a browser and tests can check what was drawn where.

export interface Call {
  name: string;
  args: unknown[];
}

export function fakeContext(): { g: CanvasRenderingContext2D; calls: Call[] } {
  const calls: Call[] = [];
  const stub = { addColorStop(): void {} };
  const props: Record<string, unknown> = {};
  const g = new Proxy(props, {
    get(target, p) {
      if (typeof p !== 'string') return undefined;
      if (p in target) return target[p];
      if (p === 'createLinearGradient' || p === 'createRadialGradient' || p === 'createPattern') {
        return (...args: unknown[]) => {
          calls.push({ name: p, args });
          return stub;
        };
      }
      if (p === 'measureText') return (t: string) => ({ width: t.length * 8 });
      return (...args: unknown[]) => {
        calls.push({ name: p, args });
      };
    },
    set(target, p, v) {
      target[p as string] = v;
      return true;
    },
  });
  return { g: g as unknown as CanvasRenderingContext2D, calls };
}
