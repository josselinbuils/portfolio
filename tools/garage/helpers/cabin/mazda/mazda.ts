import { Vector3 } from 'three';

import { type VehicleNode } from '../../createGlb';
import { type NamedBody } from '../../createRaceNodes';
import { LabelSheet } from '../LabelSheet';
import { createConsole } from './createConsole';
import { createControls } from './createControls';
import { createDashboard } from './createDashboard';
import { createDials } from './createDials';
import { createDoors } from './createDoors';
import { createFrame } from './createFrame';
import { createOutside, prepare } from './createOutside';
import { createRear } from './createRear';
import { createScreen } from './createScreen';
import { createSeams } from './createSeams';
import { createSteeringWheel } from './createSteeringWheel';

/** What is made better than in the CAD project of the Mazda MX-5 RF. */
export const MAZDA = {
  createNodes: (bodies: NamedBody[]): VehicleNode[] => {
    const labels = new LabelSheet();

    return [
      ...createDashboard(),
      ...createDials(),
      ...createFrame(labels),
      ...createScreen(),
      ...createSteeringWheel(labels),
      {
        name: 'body',
        parts: [
          ...createConsole(labels),
          ...createControls(labels),
          ...createDoors(labels),
          ...createOutside(),
          ...createRear(),
          ...createSeams(bodies),
          // Once all of them are drawn
          labels.getPart(),
        ],
        position: new Vector3(),
      },
    ];
  },
  prepare,
  /** The bodies that are taken away. */
  replaced:
    /^(dashboard|dash (band|middle|seam.*)|vent .*|middle vent .*|hazard panel|(display|rev counter|speedometer) .*|demister|dial housing|screen.*|steering wheel|wheel (middle|buttons.*|emblem)|spoke.*|column cover|lever.*|inside mirror.*|roof lining|sun visor.*|windscreen frame|door (top|handle cup|opener|seam) .*|window switch.*|mirror (switch|frame.*)|speaker.*|cowl|wiper.*|heating .*|start (button|ring)|switch panel|seat heating .*|usb panel|gear .*|command .*|volume knob|handbrake.*|console leg .*|cup holder ring.*|(cushion|headrest|seat back) .*seam.*|wind net.*|sail window.*)$/i,
};
