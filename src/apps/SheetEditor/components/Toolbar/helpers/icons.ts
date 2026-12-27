import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

/** The ones that FontAwesome does not have. */
export const faAlignBottom = createIcon(
  'align-bottom',
  'M64 432h384v48H64zM256 384l112-128h-80V48h-64v208h-80z',
);
export const faAlignMiddle = createIcon(
  'align-middle',
  'M64 232h384v48H64zM256 200l84-88h-56V32h-56v80h-56zM256 312l84 88h-56v80h-56v-80h-56z',
);
export const faAlignTop = createIcon(
  'align-top',
  'M64 32h384v48H64zM256 128l112 128h-80v208h-64V256h-80z',
);
export const faFreeze = createIcon(
  'freeze',
  'M32 64h448v384H32zM192 208v192h240V208z',
);
export const faMerge = createIcon(
  'merge',
  'M32 96h448v320H32zM76 140v232h360V140zM116 256l76-64v42h48v44h-48v42zM396 256l-76-64v42h-48v44h48v42z',
);
export const faSum = createIcon(
  'sum',
  'M80 48h352v72H200l136 136-136 136h232v72H80v-60l152-148L80 108z',
);
export const faWrap = createIcon(
  'wrap',
  'M48 72h416v48H48zM48 392h144v48H48zM48 232h312a80 80 0 0 1 0 208h-24v56l-104-80 104-80v56h24a32 32 0 0 0 0-112H48z',
);

function createIcon(iconName: string, path: string): IconDefinition {
  return {
    icon: [512, 512, [], '', path],
    iconName,
    prefix: 'fas',
  } as unknown as IconDefinition;
}
