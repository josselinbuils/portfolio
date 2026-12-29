import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type MouseTool } from '../interfaces/MouseTool';
import { type ViewType } from '../interfaces/ViewType';
import { Dataset } from '../models/Dataset';
import { DicomFrame } from '../models/DicomFrame';
import { Viewport } from '../models/Viewport';
import { getSlices, moveToSlice } from './slices';
import { startTool } from './startTool';
import { switchViewType } from './switchViewType';

describe('startTool', () => {
  function createViewport(viewType: ViewType): Viewport {
    const frames = Array.from(
      { length: 40 },
      (_, index) =>
        new DicomFrame({
          bitsAllocated: 16,
          columns: 40,
          imageOrientation: [
            [1, 0, 0],
            [0, 1, 0],
          ],
          imagePosition: [0, 0, index],
          photometricInterpretation: 'MONOCHROME2',
          pixelData: new Uint8Array(40 * 40 * 2),
          pixelRepresentation: 1,
          pixelSpacing: [1, 1],
          rows: 40,
          sopInstanceUID: `${index}`,
          windowCenter: 128,
          windowWidth: 256,
        }),
    );
    return Viewport.create(Dataset.create('tools', frames), viewType).clone({
      height: 300,
      width: 400,
    });
  }

  function createEvent(type: string, properties: object): PointerEvent {
    const event = new Event(type);

    for (const [key, value] of Object.entries(properties)) {
      Object.defineProperty(event, key, { value });
    }
    return event as PointerEvent;
  }

  function putFinger(position: number, properties = {}): PointerEvent {
    return createEvent('pointerdown', {
      clientX: position,
      clientY: position,
      isPrimary: true,
      offsetX: position,
      offsetY: position,
      pointerId: 1,
      timeStamp: 1000,
      ...properties,
    });
  }

  function moveFinger(position: number, pointerId = 1): void {
    window.dispatchEvent(
      createEvent('pointermove', {
        clientX: position,
        clientY: position,
        pointerId,
      }),
    );
  }

  function putSecondFinger(timeStamp: number): void {
    window.dispatchEvent(
      createEvent('touchstart', { timeStamp, touches: [{}, {}] }),
    );
  }

  function getState({ camera, dataset, viewType, ...viewport }: Viewport) {
    const { baseFieldOfView, eyePoint, fieldOfView, lookPoint, upVector } =
      camera;
    const { windowCenter, windowWidth } = viewport;

    return structuredClone({
      baseFieldOfView,
      eyePoint: [...eyePoint],
      fieldOfView,
      lookPoint: [...lookPoint],
      measures: dataset.measures,
      selectedMeasure: dataset.selectedMeasure,
      upVector: [...upVector],
      viewType,
      windowCenter,
      windowWidth,
    });
  }

  beforeEach(() => {
    vi.stubGlobal('window', new EventTarget());
  });

  it.each([
    'measure',
    'paging',
    'pan',
    'rotate',
    'windowing',
    'zoom',
  ] satisfies MouseTool[])(
    'undoes what the first finger of a pinch did with the tool %s',
    (tool) => {
      const viewport = createViewport('axial');
      startTool(putFinger(100), viewport, 'measure');
      moveFinger(120);
      window.dispatchEvent(createEvent('pointerup', { pointerId: 1 }));
      const state = getState(viewport);

      startTool(putFinger(150), viewport, tool);
      moveFinger(180);
      expect(getState(viewport)).not.toEqual(state);

      putSecondFinger(1100);
      expect(getState(viewport)).toEqual(state);

      moveFinger(200);
      expect(getState(viewport)).toEqual(state);
    },
  );

  describe('when a slice is rotated', () => {
    it.each(['native', 'axial', 'coronal', 'sagittal'] satisfies ViewType[])(
      'tilts the %s view until it is asked again',
      (viewType) => {
        const viewport = createViewport(viewType);
        const direction = [...viewport.camera.getDirection()];
        const zoom = viewport.getImageZoom();
        const state = getState(viewport);

        startTool(putFinger(150), viewport, 'rotate');
        moveFinger(153);

        expect(viewport.viewType).toBe(viewType);
        expect(viewport.camera.getDirection()).not.toEqual(direction);
        expect(viewport.getImageZoom()).toBeCloseTo(zoom, 1);
        expect(viewport.showsFrame()).toBe(false);
        expect(getState(switchViewType(viewport, viewType))).toEqual(state);

        putSecondFinger(1100);
        expect(viewport.showsFrame()).toBe(viewType === 'native');
      },
    );

    it('stays in the dataset', () => {
      const viewport = createViewport('native');
      startTool(putFinger(150), viewport, 'rotate');
      moveFinger(180);
      window.dispatchEvent(createEvent('pointerup', { pointerId: 1 }));
      moveToSlice(viewport, Infinity);
      expect(getSlices(viewport).index).toBe(getSlices(viewport).count - 1);

      startTool(putFinger(180), viewport, 'rotate');
      moveFinger(150);

      const { count, index } = getSlices(viewport);
      expect(index).toBeLessThan(count);
    });
  });

  it('keeps what the first finger did long before the second one', () => {
    const viewport = createViewport('axial');
    startTool(putFinger(150), viewport, 'paging');
    moveFinger(180);
    const state = getState(viewport);

    putSecondFinger(2000);
    moveFinger(200);

    expect(getState(viewport)).toEqual(state);
  });

  it('follows only the finger that started the tool', () => {
    const viewport = createViewport('axial');
    const state = getState(viewport);

    startTool(putFinger(150), viewport, 'paging');
    moveFinger(180, 2);
    startTool(
      putFinger(150, { isPrimary: false, pointerId: 2 }),
      viewport,
      'pan',
    );
    moveFinger(180, 2);

    expect(getState(viewport)).toEqual(state);
  });
});
