import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { commit } from '@/apps/shared/utils/history';

import { MATERIALS } from '../constants';
import {
  type Feature,
  type FeatureOf,
  type Point2,
  type SeatRef,
  type SketchShape,
} from '../types/Feature';
import { type Body, type Model } from '../types/Model';
import { getBodyLook } from '../utils/features';
import { serialiseDocument } from '../utils/savedDocument';
import {
  addFillet,
  addProjections,
  addShape,
  cancelDraft,
  cleanUp,
  confirmDraft,
  deleteBodies,
  deleteFeature,
  deleteSelected,
  editFeature,
  escape,
  exportDocument,
  groupSelected,
  importFile,
  openDocument,
  openFile,
  previewSizeValue,
  redoLast,
  renameGroup,
  renameItem,
  selectBodies,
  selectConstraint,
  selectEntity,
  selectItem,
  selectSketchTool,
  setBodyLook,
  setPrintFace,
  setSizeValue,
  setSketch,
  startFeature,
  startSketch,
  toggleConstruction,
  togglePainting,
  togglePickingColor,
  togglePrintCheck,
  toggleVisibility,
  trimEdge,
  undoLast,
  ungroup,
  updateDraft,
} from './actions';
import { addSeat } from './createFeature';
import { getDocumentLink } from './documentLinks';
import { useCADStore } from './useCADStore';

const rebuild = vi.hoisted(() =>
  vi.fn<() => Promise<Partial<Model>>>(() => Promise.resolve({ bodies: [] })),
);

const cleanUpFeatures = vi.hoisted(() =>
  vi.fn<(features: Feature[]) => Promise<Feature[]>>(),
);
const exportFile = vi.hoisted(() =>
  vi.fn<(...args: unknown[]) => Promise<{ file: Blob; warning?: string }>>(() =>
    Promise.resolve({ file: new Blob() }),
  ),
);
const stopKernel = vi.hoisted(() => vi.fn<() => void>());

const download = vi.hoisted(() => vi.fn<(filename: string) => void>());

vi.mock('../kernel/kernelClient', () => ({
  kernelClient: {
    cleanUp: cleanUpFeatures,
    exportFile,
    rebuild,
  },
  stopKernel,
}));
vi.mock('@/platform/utils/download', () => ({ download }));

describe('actions', () => {
  function drawSketch(): void {
    openDocument([]);
    startSketch('XY');
    addShape({ diameter: 10, type: 'circle', x: 0, y: 0 }, []);
  }

  function getSketches(): unknown[] {
    return useCADStore
      .getState()
      .history.present.map((feature) =>
        feature.type === 'sketch' ? feature.shapes : undefined,
      );
  }

  it('replaces the timeline by a shorter one, which can be undone', async () => {
    drawSketch();
    confirmDraft();
    startSketch('XZ');
    addShape({ diameter: 5, type: 'circle', x: 0, y: 0 }, []);
    confirmDraft();
    await vi.waitUntil(() => !useCADStore.getState().isBusy);
    cleanUpFeatures.mockImplementationOnce((features) =>
      Promise.resolve(features.slice(1)),
    );
    await cleanUp();

    expect(getSketches()).toHaveLength(1);
    expect(useCADStore.getState().notice).toContain('From 2 to 1 steps');

    undoLast();
    expect(getSketches()).toHaveLength(2);
    expect(useCADStore.getState().notice).toBeUndefined();
  });

  it('stops the clean-up when the document changes', async () => {
    drawSketch();
    confirmDraft();
    await vi.waitUntil(() => !useCADStore.getState().isBusy);
    const { promise, reject } = Promise.withResolvers<Feature[]>();
    cleanUpFeatures.mockReturnValueOnce(promise);
    stopKernel.mockImplementationOnce(() => reject(new Error('Stopped')));
    const cleaning = cleanUp();

    expect(useCADStore.getState().isCleaningUp).toBe(true);
    renameItem(useCADStore.getState().history.present[0].id, 'Renamed');
    await cleaning;

    expect(stopKernel).toHaveBeenCalledOnce();
    expect(useCADStore.getState()).toMatchObject({
      isCleaningUp: false,
      message: undefined,
    });
    expect(useCADStore.getState().history.present[0].name).toBe('Renamed');
  });

  it('names an exported file after the project, or after its bodies', async () => {
    const box: Feature = {
      depth: 10,
      height: 10,
      id: 'box',
      name: 'Box',
      operation: 'new',
      targetId: '',
      type: 'box',
      width: 10,
      x: 0,
      y: 0,
      z: 0,
    };
    openDocument([box, { ...box, id: 'lid', name: 'Lid' }]);
    await vi.waitUntil(() => !useCADStore.getState().isBusy);
    useCADStore.setState({
      model: { bodies: [{ id: 'box' }, { id: 'lid' }] } as Model,
    });
    download.mockClear();

    await exportDocument('stl', { name: 'Screen case' });
    await exportDocument('step');
    await exportDocument('3mf', { bodyIds: ['lid'] });

    expect(download.mock.calls.map(([filename]) => filename)).toEqual([
      'Screen case.stl',
      'Box + Lid.step',
      'Lid.3mf',
    ]);
  });

  describe('with files', () => {
    const project = new File(
      [
        serialiseDocument({
          features: [
            {
              depth: 10,
              height: 10,
              id: 'box',
              name: 'Box',
              operation: 'new',
              targetId: '',
              type: 'box',
              width: 10,
              x: 0,
              y: 0,
              z: 0,
            },
          ],
          toggledIds: ['box'],
        }),
      ],
      'Part.cad',
    );
    const step = new File(['step'], 'Motor.STP');
    const getNames = () =>
      useCADStore.getState().history.present.map(({ name }) => name);

    beforeEach(() => {
      // Node.js has none
      vi.stubGlobal(
        'FileReader',
        class {
          onload?: () => void;
          result = 'data:,';
          readAsDataURL() {
            queueMicrotask(() => this.onload!());
          }
        },
      );
      // The document is saved without any message
      vi.stubGlobal('localStorage', { setItem: () => {} });
      openDocument([]);
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      openDocument([]);
    });

    it('opens a project, and tells when it is not one', async () => {
      await openFile(project);
      expect(getNames()).toEqual(['Box']);
      expect(useCADStore.getState().toggledIds).toEqual(['box']);

      await openFile(new File(['{}'], 'Other.cad'));
      expect(useCADStore.getState().message).toBe(
        'Other.cad is not a project of this app.',
      );
      expect(getNames()).toEqual(['Box']);
    });

    it('opens any other file alone, or adds it to the project', async () => {
      await openFile(project);
      const link = getDocumentLink(useCADStore.getState().history.present);

      await importFile(step);
      expect(getNames()).toEqual(['Box', 'Motor']);
      expect(useCADStore.getState().history.present[1]).toMatchObject({
        format: 'step',
        type: 'import',
      });
      expect(getDocumentLink(useCADStore.getState().history.present)).toBe(
        link,
      );

      await openFile(step);
      expect(getNames()).toEqual(['Motor']);
      expect(getDocumentLink(useCADStore.getState().history.present)).not.toBe(
        link,
      );

      await openFile(new File([''], 'notes.txt'));
      expect(useCADStore.getState().message).toContain('can be opened');
    });
  });

  it('removes the selected hole, and leaves out a step without holes', () => {
    const face = {
      bodyId: 'box',
      center: [0, 0, 0] as [number, number, number],
      count: 6,
      index: 0,
      normal: [0, 0, 1] as [number, number, number],
    };
    const holes: FeatureOf<'hole'> = {
      depth: 10,
      holes: [
        { face, point: [1, 0] },
        { face, point: [2, 0] },
      ],
      id: 'holes',
      kind: 'plain',
      name: 'Holes',
      play: 0.4,
      screw: 'M3',
      throughAll: true,
      type: 'hole',
    };
    openDocument([holes]);
    editFeature('holes');
    deleteSelected();
    expect(useCADStore.getState().draft?.present).toEqual(holes);

    useCADStore.setState({ selectedHoleIndex: 0 });
    deleteSelected();
    expect(useCADStore.getState()).toMatchObject({
      draft: { present: { holes: [{ point: [2, 0] }] } },
      selectedHoleIndex: undefined,
    });

    useCADStore.setState({ selectedHoleIndex: 0 });
    deleteSelected();
    confirmDraft();
    expect(useCADStore.getState().history.present).toEqual([]);
  });

  it('hides the bodies of a document as soon as another one is opened', async () => {
    const body: Body = {
      edges: [],
      faces: [],
      id: 'body',
      lines: new Float32Array(),
      normals: new Float32Array(),
      triangles: new Uint32Array(),
      vertices: new Float32Array(),
    };
    const model = {
      bodies: [body],
      errors: {},
      importedLabels: {},
      movedSketches: {},
      sketchPlanes: {},
    };
    const getBodies = () => useCADStore.getState().model?.bodies;

    drawSketch();
    confirmDraft();
    await vi.waitUntil(() => !useCADStore.getState().isBusy);
    useCADStore.setState({ model });

    // The same document
    renameItem(useCADStore.getState().history.present[0].id, 'Outline');
    expect(getBodies()).toEqual([body]);

    rebuild.mockClear();
    openDocument([...useCADStore.getState().history.present]);
    expect(getBodies()).toEqual([]);
    // Even though it has the same features
    expect(rebuild).toHaveBeenCalled();
  });

  it('brings a cancelled sketch back when undoing', () => {
    drawSketch();
    cancelDraft();
    expect(getSketches()).toEqual([]);

    undoLast();
    expect(getSketches()).toEqual([
      [{ diameter: 10, type: 'circle', x: 0, y: 0 }],
    ]);

    undoLast();
    expect(getSketches()).toEqual([]);
  });

  it('keeps nothing of a cancelled sketch without shapes', () => {
    openDocument([]);
    const { history } = useCADStore.getState();

    startSketch('XY');
    cancelDraft();
    expect(useCADStore.getState().history).toBe(history);
  });

  it('never goes back to the previous document', () => {
    drawSketch();
    confirmDraft();
    openDocument([]);
    undoLast();
    expect(getSketches()).toEqual([]);
    redoLast();
    expect(getSketches()).toEqual([]);
  });

  describe('with several sketches', () => {
    const sketches = ['first', 'second', 'third'].map((id): Feature => ({
      id,
      name: id,
      offset: 0,
      plane: 'XY',
      shapes: [{ diameter: 10, type: 'circle', x: 0, y: 0 }],
      type: 'sketch',
    }));
    const click = (sketchId: string, isAdding: boolean) =>
      selectItem({ index: 0, kind: 'profile', sketchId }, isAdding);
    const getDraft = () => useCADStore.getState().draft?.present;

    it('extrudes the ones that are selected', () => {
      openDocument(sketches);
      click('second', false);
      click('first', true);
      startFeature('extrude');

      expect(getDraft()).toMatchObject({
        otherProfiles: [{ profiles: [0], sketchId: 'first' }],
        profiles: [0],
        sketchId: 'second',
      });
    });

    it('adds one with the keys that select several items', () => {
      openDocument(sketches);
      click('first', false);
      startFeature('extrude');
      click('second', true);

      expect(getDraft()).toMatchObject({
        otherProfiles: [{ profiles: [0], sketchId: 'second' }],
        sketchId: 'first',
      });

      setSketch('second');
      expect(getDraft()).toMatchObject({
        otherProfiles: [],
        sketchId: 'second',
      });

      click('first', true);
      click('third', false);
      expect(getDraft()).toMatchObject({
        otherProfiles: undefined,
        sketchId: 'third',
      });
    });

    it('leaves the document as it was as long as something is missing', () => {
      openDocument(sketches);
      startFeature('extrude');
      confirmDraft();
      const { history } = useCADStore.getState();

      editFeature(history.present.at(-1)!.id);
      updateDraft({ ...getDraft()!, end: { offset: 0 } } as Feature);
      confirmDraft();

      expect(useCADStore.getState().history).toBe(history);
    });
  });

  it('chooses the side a body is printed on, which can be undone', async () => {
    const createBody = (id: string): Body => ({
      edges: [],
      // Its bottom, then a step above it
      faces: [0, 5].map((height, index) => ({
        center: [0, 0, height],
        count: 0,
        edges: [],
        hashCode: index,
        normal: [0, 0, index === 0 ? -1 : 1],
        start: 0,
      })),
      id,
      lines: new Float32Array(),
      normals: new Float32Array(),
      triangles: new Uint32Array(),
      vertices: new Float32Array([0, 0, 0, 0, 0, 9]),
    });
    const file: Feature = {
      data: '',
      format: 'step',
      id: 'file',
      name: 'Box',
      type: 'import',
    };
    const getFile = () => useCADStore.getState().history.present[0];
    openDocument([file]);
    await vi.waitUntil(() => !useCADStore.getState().isBusy);
    useCADStore.setState({
      model: { bodies: [createBody('file'), createBody('file/2')] } as Model,
      selection: [{ bodyId: 'file/2', index: 0, kind: 'face' }],
    });
    rebuild.mockClear();

    togglePrintCheck();
    expect(useCADStore.getState().printedBodyId).toBe('file/2');
    expect(getFile().printFaces).toMatchObject({ 'file/2': { index: 0 } });

    // Another part of it would be under the bed
    selectItem({ bodyId: 'file/2', index: 1, kind: 'face' }, false);
    expect(useCADStore.getState().message).toContain('lower');
    expect(getFile().printFaces).toMatchObject({ 'file/2': { index: 0 } });

    exportFile.mockClear();
    exportFile.mockResolvedValueOnce({ file: new Blob(), warning: 'Holes' });
    await exportDocument('stl');
    expect(exportFile.mock.lastCall?.[1]).toMatchObject([
      { down: undefined, id: 'file' },
      { down: [0, 0, -1], id: 'file/2' },
    ]);
    expect(useCADStore.getState().message).toBe('Holes');

    setPrintFace('file/2');
    expect(JSON.stringify(getFile())).toBe(JSON.stringify(file));
    undoLast();
    expect(getFile().printFaces).toBeDefined();
    undoLast();
    expect(getFile()).toBe(file);

    selectItem({ bodyId: 'file', kind: 'body' }, false);
    expect(useCADStore.getState().printedBodyId).toBe('file');
    escape();
    expect(useCADStore.getState().printedBodyId).toBeUndefined();
    expect(rebuild).not.toHaveBeenCalled();
  });

  describe('looks', () => {
    const file: Feature = {
      data: '',
      format: 'step',
      id: 'file',
      name: 'Box.step',
      type: 'import',
    };
    const getFile = () => useCADStore.getState().history.present[0];

    const waitForModel = async () =>
      vi.waitFor(() => expect(useCADStore.getState().isBusy).toBe(false));

    it('undoes and redoes the look of a body, which computes nothing', async () => {
      openDocument([file]);
      await waitForModel();
      rebuild.mockClear();

      setBodyLook('file/2', { material: 'steel' });
      renameItem('file', 'Lid');
      expect(getFile()).toEqual({
        ...file,
        bodyLooks: { 'file/2': { material: 'steel' } },
        bodyNames: { file: 'Lid' },
      });

      undoLast();
      undoLast();
      expect(getFile()).toEqual(file);

      redoLast();
      expect(getFile().bodyLooks).toEqual({ 'file/2': { material: 'steel' } });
      expect(rebuild).not.toHaveBeenCalled();
    });

    it('undoes at once the colors that were tried in the picker', () => {
      openDocument([file]);
      setBodyLook('file', { color: '#111111' });
      setBodyLook('file', { color: '#222222' }, true);
      setBodyLook('file', { color: '#333333' }, true);
      expect(getFile().bodyLooks).toEqual({ file: { color: '#333333' } });

      undoLast();
      expect(getFile()).toEqual(file);
    });

    it('changes the look of the body that is clicked', () => {
      openDocument([file]);
      useCADStore.setState({ selection: [{ bodyId: 'file/2', kind: 'body' }] });
      togglePainting('file/2');
      expect(useCADStore.getState()).toMatchObject({
        paintedBodyId: 'file/2',
        selection: [],
      });

      selectItem({ bodyId: 'file', kind: 'body' }, false);
      selectItem(undefined, false);
      expect(useCADStore.getState()).toMatchObject({
        paintedBodyId: 'file',
        selection: [],
      });

      togglePainting('file');
      expect(useCADStore.getState().paintedBodyId).toBeUndefined();
    });

    it('takes the color of the body that is clicked, without its material', () => {
      const getState = () => useCADStore.getState();
      openDocument([
        { ...file, bodyLooks: { file: { material: 'matte' } } },
        { ...file, bodyLooks: { other: { material: 'brass' } }, id: 'other' },
      ]);
      useCADStore.setState({
        model: { bodies: [{ id: 'file' }, { id: 'other' }] } as Model,
      });
      togglePainting('file');
      togglePickingColor();
      selectItem(undefined, false);
      expect(getState().isPickingColor).toBe(true);

      selectItem({ bodyId: 'other', kind: 'body' }, false);
      expect(getFile().bodyLooks).toEqual({
        file: { color: MATERIALS.brass.color, material: 'matte' },
      });
      expect(getState()).toMatchObject({
        isPickingColor: false,
        paintedBodyId: 'file',
      });

      // One step at a time
      togglePickingColor();
      escape();
      expect(getState()).toMatchObject({
        isPickingColor: false,
        paintedBodyId: 'file',
      });
      escape();
      expect(getState().paintedBodyId).toBeUndefined();
    });

    describe('deletion', () => {
      const other: Feature = { ...file, id: 'other', name: 'Other' };
      const getFeatures = () => useCADStore.getState().history.present;
      const getIds = () => getFeatures().map(({ id }) => id);
      const getDeletion = () => {
        const last = getFeatures().at(-1);
        return last?.type === 'deleteBody' ? last.bodyIds : undefined;
      };
      const setBodies = (...ids: string[]) =>
        useCADStore.setState({
          model: { bodies: ids.map((id) => ({ id })) } as Model,
        });

      beforeEach(async () => {
        openDocument([file, other]);
        await vi.waitUntil(() => !useCADStore.getState().isBusy);
        setBodies('file', 'file/2', 'file/3', 'other');
      });

      it('deletes the selected bodies with a step, then others with the same one', () => {
        useCADStore.setState({
          selection: [
            { bodyId: 'file/2', index: 0, kind: 'face' },
            { bodyId: 'file/2', index: 1, kind: 'face' },
          ],
        });
        deleteSelected();
        expect(getDeletion()).toEqual(['file/2']);
        expect(getFeatures().at(-1)?.name).toBe('Delete body 1');
        expect(useCADStore.getState().selection).toEqual([]);

        setBodies('file', 'file/3', 'other');
        deleteBodies(['file/3']);
        expect(getFeatures()).toHaveLength(3);
        expect(getDeletion()).toEqual(['file/2', 'file/3']);

        undoLast();
        expect(getDeletion()).toEqual(['file/2']);
      });

      it('deletes nothing for an edge', () => {
        useCADStore.setState({
          selection: [{ bodyId: 'file', index: 0, kind: 'edge' }],
        });
        deleteSelected();
        expect(getIds()).toEqual(['file', 'other']);
      });

      it('deletes a file with the last of its bodies', () => {
        deleteBodies(['file', 'other']);
        expect(getIds()).toEqual(['file', expect.any(String)]);
        expect(getDeletion()).toEqual(['file']);

        setBodies('file/2', 'file/3');
        deleteBodies(['file/2', 'file/3']);
        expect(getIds()).toEqual([]);

        undoLast();
        undoLast();
        expect(getIds()).toEqual(['file', 'other']);
      });

      it('forgets the deleted bodies of a deleted file', () => {
        deleteBodies(['file/2']);
        deleteFeature('file');
        expect(getIds()).toEqual(['other']);
      });

      it('keeps the colors of the other bodies', () => {
        const getColors = (...ids: string[]) =>
          ids.map((id, index) => getBodyLook(getFeatures(), id, index).color);
        const [first, , third, fourth] = getColors(
          'file',
          'file/2',
          'file/3',
          'other',
        );

        deleteBodies(['file/2']);
        expect(getColors('file', 'file/3', 'other')).toEqual([
          first,
          third,
          fourth,
        ]);
        expect(getFeatures()[0].bodyLooks).toEqual({
          'file/3': { color: third },
        });
      });

      it('keeps again some of the deleted bodies, or all of them', () => {
        deleteBodies(['file/2', 'file/3']);
        const deletion = getFeatures()[2] as FeatureOf<'deleteBody'>;

        editFeature(deletion.id);
        updateDraft({ ...deletion, bodyIds: ['file/3'] });
        confirmDraft();
        expect(getDeletion()).toEqual(['file/3']);

        editFeature(deletion.id);
        updateDraft({ ...deletion, bodyIds: [] });
        confirmDraft();
        expect(getIds()).toEqual(['file', 'other']);
      });

      it('renames a file, but not its first body', () => {
        renameItem('file', 'Shaft');
        renameGroup('file', 'Motor');
        expect(getFeatures()[0]).toMatchObject({
          bodyNames: { file: 'Shaft' },
          name: 'Motor',
        });
      });
    });

    it('moves and assembles an imported file as a whole', () => {
      const other: Feature = { ...file, id: 'other' };
      const bodies = ['file', 'file/2', 'other', 'other/2'].map((id) => ({
        edges: [],
        faces: [
          {
            center: [0, 0, 0],
            count: 0,
            edges: [],
            hashCode: 0,
            normal: [0, 0, 1],
            start: 0,
          },
        ],
        id,
      })) as unknown as Body[];
      const getDraft = () => useCADStore.getState().draft?.present;
      const click = (bodyId: string) =>
        selectItem({ bodyId, index: 0, kind: 'face' }, false);

      openDocument([file, other]);
      useCADStore.setState({
        model: { bodies, pickableBodies: bodies } as Model,
        selectedFeatureId: 'file',
      });
      startFeature('move');
      expect(getDraft()).toMatchObject({ bodyId: 'file', isWhole: true });
      cancelDraft();

      startFeature('scale');
      expect(getDraft()).toMatchObject({ factor: 1, isWhole: true });
      click('other/2');
      expect(getDraft()).toMatchObject({ bodyId: 'other/2' });
      cancelDraft();

      startFeature('assemble');
      click('file');
      click('file/2');
      expect(getDraft()).toMatchObject({ from: { bodyId: 'file/2' } });
      expect(getDraft()).not.toHaveProperty('to');
      click('other');
      expect(getDraft()).toMatchObject({
        from: { bodyId: 'file/2' },
        to: { bodyId: 'other' },
      });

      // Its parts can still be assembled together
      updateDraft({ ...getDraft()!, isWhole: false } as Feature);
      click('file');
      expect(getDraft()).toMatchObject({
        from: { bodyId: 'file/2' },
        to: { bodyId: 'file' },
      });
      cancelDraft();
    });

    const WHEELS = { id: 'wheels', name: 'Wheels' };

    it('groups the selected bodies, then moves them together', () => {
      const bodies = ['file', 'file/2', 'file/3'].map((id) => ({
        id,
      })) as Body[];
      const getState = () => useCADStore.getState();
      const getGroups = () => getState().history.present[0].bodyGroups;

      openDocument([file]);
      useCADStore.setState({ model: { bodies } as Model });
      selectBodies(['file/2', 'file/3']);
      groupSelected();
      const id = getState().newGroupId!;
      expect(getGroups()?.['file/2']).toEqual([
        { id: 'file', name: file.name },
        { id, name: 'Group 1' },
      ]);

      renameGroup(id, 'Wheels');
      expect(getGroups()?.['file/3'].at(-1)).toEqual({ id, name: 'Wheels' });
      expect(getState().newGroupId).toBeUndefined();

      startFeature('move');
      expect(getState().draft?.present).toMatchObject({
        bodyId: 'file/2',
        otherBodyIds: ['file/3'],
      });
      cancelDraft();

      ungroup('file');
      expect(getGroups()).toEqual({
        file: [],
        'file/2': [{ id, name: 'Wheels' }],
        'file/3': [{ id, name: 'Wheels' }],
      });
      undoLast();
      undoLast();
      undoLast();
      expect(getGroups()).toBeUndefined();
    });

    it('keeps what is assembled when its face changes', () => {
      const features = [
        { ...file, bodyGroups: { 'file/2': [WHEELS], 'file/3': [WHEELS] } },
      ];
      const bodyIds = ['file', 'file/2', 'file/3'];
      const pick = (feature: FeatureOf<'assemble'>, bodyId: string) =>
        addSeat(feature, { bodyId } as SeatRef, features, bodyIds);
      const empty: FeatureOf<'assemble'> = {
        angle: 0,
        distance: 0,
        id: 'assembly',
        isFlipped: false,
        isWhole: true,
        name: 'Assembly',
        type: 'assemble',
      };
      const first = pick(empty, 'file/2');

      expect(first).toMatchObject({
        from: { bodyId: 'file/2' },
        otherBodyIds: ['file/3'],
      });
      expect(pick(first, 'file/3')).toMatchObject({
        from: { bodyId: 'file/3' },
        otherBodyIds: ['file/2'],
      });
      expect(pick(first, 'file')).toMatchObject({
        from: { bodyId: 'file/2' },
        to: { bodyId: 'file' },
      });
    });

    it('selects bodies with the other ones, or leaves them out', () => {
      const getIds = () =>
        useCADStore
          .getState()
          .selection.map((item) => 'bodyId' in item && item.bodyId);

      selectItem({ bodyId: 'file', kind: 'body' }, false);
      selectBodies(['file', 'file/2']);
      expect(getIds()).toEqual(['file', 'file/2']);
      selectBodies(['file', 'file/2']);
      expect(getIds()).toEqual([]);
    });

    it('hides several bodies together', () => {
      const getHidden = () => useCADStore.getState().toggledIds;

      openDocument([file], ['file']);
      toggleVisibility(['file', 'file/2']);
      expect(getHidden()).toEqual(['file', 'file/2']);
      toggleVisibility(['file', 'file/2']);
      expect(getHidden()).toEqual([]);
    });

    it('takes the names and the looks of an imported file once', async () => {
      const labels = {
        bodyLooks: { file: { color: '#111111' } },
        bodyNames: { file: 'Lid' },
      };
      openDocument([]);
      await waitForModel();
      rebuild.mockResolvedValue({
        bodies: [],
        importedLabels: { file: labels },
      });

      useCADStore.setState(({ history }) => ({
        history: commit(history, [file]),
      }));
      await waitForModel();
      expect(getFile()).toEqual({ ...file, ...labels });

      // The names are part of the import
      undoLast();
      expect(useCADStore.getState().history.present).toEqual([]);
      redoLast();
      expect(getFile()).toEqual({ ...file, ...labels });

      setBodyLook('file', {});
      startSketch('XY');
      cancelDraft();
      await waitForModel();
      expect(getFile().bodyLooks).toEqual({ file: {} });
    });
  });

  describe('with screws', () => {
    const newScrew: FeatureOf<'screw'> = {
      hasWasher: false,
      holes: [
        { bodyId: 'box', center: [0, 0, 0], count: 7, index: 6, kind: 'face' },
      ],
      id: 'screw',
      ignoredIds: [],
      isAll: true,
      isFlipped: false,
      name: 'Screw 1',
      type: 'screw',
    };
    const getFeatures = () => useCADStore.getState().history.present;

    it('names them after the last sizes, as a part of the same change', async () => {
      const name = (length: number) =>
        rebuild.mockResolvedValue({
          bodies: [],
          importedLabels: {
            screw: { bodyNames: { screw: `ISO 4762 M3 × ${length}` } },
          },
        });
      const getName = () => getFeatures()[0]?.bodyNames?.screw;

      openDocument([]);
      name(12);
      useCADStore.setState(({ history }) => ({
        history: commit(history, [newScrew]),
      }));
      await vi.waitUntil(() => getName() === 'ISO 4762 M3 × 12');

      name(16);
      editFeature('screw');
      updateDraft({ ...getFeatures()[0], length: 16 } as Feature);
      confirmDraft();
      await vi.waitUntil(() => getName() === 'ISO 4762 M3 × 16');

      undoLast();
      undoLast();
      expect(getFeatures()).toEqual([]);
    });

    it('leaves out a step without holes', () => {
      openDocument([newScrew]);
      editFeature('screw');
      updateDraft({ ...newScrew, holes: [] });
      confirmDraft();
      expect(getFeatures()).toEqual([]);

      undoLast();
      expect(getFeatures()).toEqual([newScrew]);
    });
  });

  it('changes the faces that an older document deletes', () => {
    const body: Body = {
      edges: [],
      faces: [0, 5].map((center) => ({
        center: [center, 0, 0],
        count: 0,
        edges: [],
        hashCode: center,
        start: 0,
      })),
      id: 'body',
      lines: new Float32Array(),
      normals: new Float32Array(),
      triangles: new Uint32Array(),
      vertices: new Float32Array(),
    };
    const getFaces = () => {
      const feature = useCADStore.getState().draft?.present;
      return feature?.type === 'deleteFace'
        ? feature.faces.map(({ index }) => index)
        : undefined;
    };
    const click = (index: number) =>
      selectItem({ bodyId: 'body', index, kind: 'face' }, false);

    openDocument([
      { faces: [], id: 'deletion', name: 'Delete face 1', type: 'deleteFace' },
    ]);
    useCADStore.setState({
      model: {
        bodies: [body],
        errors: {},
        importedLabels: {},
        movedSketches: {},
        pickableBodies: [body],
        sketchPlanes: {},
      },
    });
    editFeature('deletion');
    click(1);
    click(0);
    expect(getFaces()).toEqual([1, 0]);

    click(1);
    expect(getFaces()).toEqual([0]);

    confirmDraft();
    expect(useCADStore.getState().history.present).toMatchObject([
      { faces: [{ index: 0 }], name: 'Delete face 1', type: 'deleteFace' },
    ]);
  });

  describe('with edges of a body', () => {
    const createEdge = (y: number, isReversed = false): SketchShape => ({
      points: isReversed
        ? [
            [10, y],
            [0, y],
          ]
        : [
            [0, y],
            [10, y],
          ],
      source: { bodyId: 'body', center: [5, y, 0], count: 4, index: y },
      type: 'line',
    });
    const getShapes = () => {
      const feature = useCADStore.getState().draft?.present;
      return feature?.type === 'sketch' ? feature.shapes : [];
    };

    it('draws each one once, even the ones already measured from', () => {
      openDocument([]);
      startSketch('XY');
      addShape(createEdge(0), []);
      addProjections([createEdge(0, true), createEdge(1), createEdge(1, true)]);

      const shapes = getShapes();
      expect(shapes).toEqual([
        { ...createEdge(0), isDrawn: true },
        { ...createEdge(1), isDrawn: true },
      ]);

      addProjections([createEdge(1)]);
      expect(getShapes()).toBe(shapes);
    });

    it('draws the one that a line starts from, in a single step', () => {
      openDocument([]);
      startSketch('XY');
      const points: Point2[] = [
        [4, 0],
        [4, 7],
      ];
      const edge = { ...createEdge(0), isDrawn: true };
      addShape({ points, type: 'line' }, points, [edge]);

      expect(getShapes()).toEqual([edge, { points, type: 'line' }]);
      expect(useCADStore.getState().draft?.present).toMatchObject({
        constraints: [{ type: 'coincident' }, { type: 'vertical' }],
      });
      undoLast();
      expect(getShapes()).toEqual([]);
    });

    it('only keeps the ones that bound the profile', () => {
      openDocument([]);
      startSketch('XY');
      addProjections([createEdge(0), createEdge(1)]);
      selectEntity({ index: 0, kind: 'edge', shape: 0 });
      toggleConstruction();
      expect(getShapes().map(({ isDrawn }) => isDrawn)).toEqual([false, true]);

      confirmDraft();
      expect(getSketches()).toEqual([[{ ...createEdge(1), isDrawn: true }]]);
    });
  });

  it('leaves a drawing tool with a single Escape once the shape is drawn', () => {
    openDocument([]);
    startSketch('XY');
    selectSketchTool('rectangle');
    addShape({ height: 10, type: 'rectangle', width: 20, x: 0, y: 0 }, []);
    expect(useCADStore.getState().selectedEntities).toEqual([]);

    escape();
    expect(useCADStore.getState().sketchTool).toBe('select');

    selectSketchTool('fillet');
    addFillet([{ index: 0, kind: 'point', shape: 0 }], 5);
    setSizeValue(3);
    expect(useCADStore.getState().draft?.present).toMatchObject({
      constraints: [{ type: 'size', value: 3 }],
    });

    escape();
    expect(useCADStore.getState().sketchTool).toBe('select');
  });

  it('shows the size being typed, and only keeps the last value', () => {
    const getRadius = (sketch?: Feature) =>
      sketch?.type === 'sketch' &&
      sketch.constraints?.map((size) => 'value' in size && size.value);
    const getShown = () =>
      getRadius(useCADStore.getState().editedSize?.preview);
    const getKept = () => getRadius(useCADStore.getState().draft?.present);

    openDocument([]);
    startSketch('XY');
    addShape({ height: 10, type: 'rectangle', width: 20, x: 0, y: 0 }, []);
    addFillet([{ index: 0, kind: 'point', shape: 0 }], 5);
    setSizeValue(2);
    selectConstraint(0);

    [3, 4, 400].forEach(previewSizeValue);
    expect(getShown()).toEqual([4]);
    expect(getKept()).toEqual([2]);

    escape();
    expect(getShown()).toBe(false);
    expect(getKept()).toEqual([2]);

    selectConstraint(0);
    [3, 4].forEach(previewSizeValue);
    setSizeValue(4);
    expect(getKept()).toEqual([4]);
    undoLast();
    expect(getKept()).toEqual([2]);
  });

  it('explains why a spline cannot be trimmed', () => {
    openDocument([]);
    startSketch('XY');
    addShape(
      {
        points: [
          [0, 0],
          [5, 5],
          [10, 0],
        ],
        type: 'spline',
      },
      [],
    );
    trimEdge({ index: 0, kind: 'edge', shape: 0 }, [5, 5]);

    expect(useCADStore.getState().message).toContain('cannot be trimmed');
  });
});
