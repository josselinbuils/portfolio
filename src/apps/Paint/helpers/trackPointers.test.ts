import { describe, expect, it, vi } from 'vitest';

import { type Gesture } from '../types/ToolDescriptor';
import { type Pinch, trackPointers } from './trackPointers';

describe('trackPointers', () => {
  let time = 0;

  function setUp(startsAtOnce = true) {
    const gesture = {
      cancel: vi.fn<() => void>(),
      end: vi.fn<(event: PointerEvent) => void>(),
      move: vi.fn<(event: PointerEvent) => void>(),
    };
    const onPinch = vi.fn<(pinch: Pinch) => void>();
    const onStart = vi.fn<(event: PointerEvent) => Gesture>(() => gesture);
    const tracker = trackPointers({
      onPinch,
      onStart,
      startsAtOnce: () => startsAtOnce,
    });

    return { gesture, onPinch, onStart, ...tracker };
  }

  /** `wait` is the time since the last event. */
  function at(
    clientX: number,
    { pointerId = 1, pointerType = 'touch', wait = 16 } = {},
  ): PointerEvent {
    time += wait;

    return {
      clientX,
      clientY: 0,
      isPrimary: pointerId === 1,
      pointerId,
      pointerType,
      timeStamp: time,
    } as PointerEvent;
  }

  it('gives a finger to the tool', () => {
    const { down, gesture, move, onStart, up } = setUp();

    down(at(0), true);
    expect(onStart).toHaveBeenCalledOnce();

    move(at(5));
    move(at(50));
    up(at(50));
    expect(gesture.move).toHaveBeenCalledTimes(2);
    expect(gesture.end).toHaveBeenCalledOnce();
  });

  it('does nothing out of the image', () => {
    const { down, move, onStart, up } = setUp();

    down(at(0), false);
    move(at(50));
    up(at(50));
    expect(onStart).not.toHaveBeenCalled();
  });

  it('waits for a move or for a tap when the tool asks for it', () => {
    const { down, gesture, move, onStart, up } = setUp(false);
    const first = at(0);
    const second = at(100);

    down(first, true);
    move(at(9));
    expect(onStart).not.toHaveBeenCalled();
    move(at(20));
    expect(onStart).toHaveBeenLastCalledWith(first);
    expect(gesture.move).toHaveBeenCalledOnce();
    up(at(20));

    down(second, true);
    up(at(104));
    expect(onStart).toHaveBeenLastCalledWith(second);
    expect(gesture.end).toHaveBeenLastCalledWith(second);
  });

  it('drops what the first finger began when a second one lands', () => {
    const { down, gesture, move, onPinch, onStart, up } = setUp();

    down(at(0), true);
    move(at(20));
    down(at(120, { pointerId: 2 }), true);
    expect(gesture.cancel).toHaveBeenCalledOnce();

    move(at(220, { pointerId: 2 }));
    expect(onPinch).toHaveBeenLastCalledWith({
      from: { x: 70, y: 0 },
      ratio: 2,
      to: { x: 120, y: 0 },
    });

    // The finger that stays does not draw
    up(at(220, { pointerId: 2 }));
    move(at(60));
    up(at(60));
    expect(onStart).toHaveBeenCalledOnce();
    expect(gesture.end).not.toHaveBeenCalled();
  });

  it('keeps a stroke when another finger lands long after', () => {
    const { down, gesture, move, onPinch, up } = setUp();

    down(at(0), true);
    move(at(50));
    down(at(120, { pointerId: 2, wait: 400 }), true);
    move(at(140, { pointerId: 2 }));
    move(at(80));
    up(at(80));
    expect(onPinch).not.toHaveBeenCalled();
    expect(gesture.cancel).not.toHaveBeenCalled();
    expect(gesture.end).toHaveBeenCalledOnce();
  });

  it('ignores the hand while a stylus draws, and drops what it began before', () => {
    const { down, gesture, move, onStart, up } = setUp();
    const pen = { pointerId: 9, pointerType: 'pen' };

    down(at(300), true);
    down(at(0, pen), true);
    expect(gesture.cancel).toHaveBeenCalledOnce();
    expect(onStart).toHaveBeenCalledTimes(2);

    down(at(320, { pointerId: 2, wait: 2000 }), true);
    move(at(340, { pointerId: 2 }));
    expect(gesture.move).not.toHaveBeenCalled();

    up(at(0, { ...pen, wait: 2000 }));
    down(at(320), true);
    expect(onStart).toHaveBeenCalledTimes(2);
    expect(gesture.end).toHaveBeenCalledOnce();
  });

  it('draws again after a release that was missed', () => {
    const { down, gesture, onStart } = setUp();

    down(at(0), true);
    down(at(50), true);
    expect(gesture.cancel).toHaveBeenCalledOnce();
    expect(onStart).toHaveBeenCalledTimes(2);
  });

  it('drops what the system takes back', () => {
    const { cancel, down, gesture, up } = setUp();

    down(at(0), true);
    cancel(at(0));
    up(at(0));
    expect(gesture.cancel).toHaveBeenCalledOnce();
    expect(gesture.end).not.toHaveBeenCalled();
  });
});
