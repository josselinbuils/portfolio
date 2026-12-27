import { type IconDefinition } from '@fortawesome/fontawesome-svg-core';

/** The ones that FontAwesome does not have. */
export const faAlignBottom = createIcon(
  'align-bottom',
  'M32 432h448v48H32zM256 384l112-128h-80V32h-64v224h-80z',
);
export const faAlignMiddle = createIcon(
  'align-middle',
  'M32 232h448v48H32zM256 200l84-88h-56V32h-56v80h-56zM256 312l84 88h-56v80h-56v-80h-56z',
);
export const faAlignTop = createIcon(
  'align-top',
  'M32 32h448v48H32zM256 128l112 128h-80v224h-64V256h-80z',
);
export const faFreeze = createIcon(
  'freeze',
  'M32 64h448v384H32zM192 208v192h240V208z',
);
export const faMerge = createIcon(
  'merge',
  'M32 64h448v384H32zM76 108v296h360V108zM116 256l76-64v42h48v44h-48v42zM396 256l-76-64v42h-48v44h48v42z',
);
export const faSum = createIcon(
  'sum',
  'M64 32h384v78H195l147 146-147 146h253v78H64v-65l166-159L64 97z',
);
export const faWrap = createIcon(
  'wrap',
  'M32 44h448v48H32zM32 364h160v48H32zM32 204h344a80 80 0 0 1 0 208h-24v56l-104-80 104-80v56h24a32 32 0 0 0 0-112H32z',
);

function createIcon(iconName: string, path: string): IconDefinition {
  return {
    icon: [512, 512, [], '', path],
    iconName,
    prefix: 'fas',
  } as unknown as IconDefinition;
}
