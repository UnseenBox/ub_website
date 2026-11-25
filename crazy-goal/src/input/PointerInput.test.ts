import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InputSink } from './InputSink';
import { PointerInput } from './PointerInput';

describe('user gestures from a drag', () => {
  afterEach(() => vi.unstubAllGlobals());

  // A new player's first gesture is the drag itself, and on a touch screen browsers let sound start from the
  // finger lifting, not from the finger landing.
  it('reports one when the finger lands and again when it lifts, before the shot is released', () => {
    vi.stubGlobal('window', new EventTarget());
    const target = Object.assign(new EventTarget(), { getBoundingClientRect: () => ({ left: 0, top: 0 }) });
    const seen: string[] = [];
    const note = (name: string) => () => void seen.push(name);
    const sink: InputSink = {
      pointerDown: note('down'),
      pointerMove: note('move'),
      pointerUp: note('up'),
      pointerCancel: note('cancel'),
      command: note('command'),
      gesture: note('gesture'),
    };
    new PointerInput(target as unknown as HTMLElement, sink);
    const touch = (type: string) => Object.assign(new Event(type), { pointerId: 1, pointerType: 'touch', button: 0, clientX: 10, clientY: 20 });

    target.dispatchEvent(touch('pointerdown'));
    target.dispatchEvent(touch('pointerup'));

    expect(seen).toEqual(['gesture', 'down', 'gesture', 'up']);
  });
});
