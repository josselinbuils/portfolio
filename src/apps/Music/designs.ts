import candy from './designs/Candy.module.css';
import chrome from './designs/Chrome.module.css';
import headUnit from './designs/HeadUnit.module.css';
import rack from './designs/Rack.module.css';
import { type Design } from './interfaces/Design';

/** The first one is the default. */
export const designs: Design[] = [
  {
    classes: chrome,
    id: 'chrome',
    minHeight: 640,
    minWidth: 950,
    name: 'Liquid chrome',
    skins: [
      { id: 'mercury', name: 'Mercury', swatch: '#9fb0c2' },
      { id: 'blackIce', name: 'Black ice', swatch: '#1c4a48' },
      { id: 'roseGold', name: 'Rose gold', swatch: '#d9947c' },
      {
        id: 'oilSlick',
        name: 'Oil slick',
        swatch: 'linear-gradient(120deg, #ff3cbe, #5078ff, #00f0dc, #beff3c)',
      },
    ],
  },
  {
    classes: rack,
    id: 'rack',
    minHeight: 800,
    minWidth: 660,
    name: 'Rack',
    skins: [
      { id: 'gunmetal', name: 'Gunmetal', swatch: '#8a8fa6' },
      { id: 'brass', name: 'Brass', swatch: '#e0b04a' },
      { id: 'cobalt', name: 'Cobalt', swatch: '#2f6af0' },
      { id: 'cherry', name: 'Cherry', swatch: '#d0113a' },
    ],
  },
  {
    classes: candy,
    id: 'candy',
    minHeight: 640,
    minWidth: 950,
    name: 'Candy gel',
    skins: [
      { id: 'lagoon', name: 'Lagoon', swatch: '#00a6c0' },
      { id: 'tangerine', name: 'Tangerine', swatch: '#ff7a0f' },
      { id: 'grape', name: 'Grape', swatch: '#8a48e6' },
      { id: 'strawberry', name: 'Strawberry', swatch: '#f5306f' },
    ],
  },
  {
    classes: headUnit,
    hasVolumeKnob: true,
    id: 'headUnit',
    minHeight: 640,
    minWidth: 950,
    name: 'Head unit',
    skins: [
      { id: 'pianoBlack', name: 'Piano black', swatch: '#26262b' },
      { id: 'titanium', name: 'Titanium', swatch: '#c3c9d1' },
      { id: 'carbonRed', name: 'Carbon red', swatch: '#a8181d' },
      { id: 'limeLacquer', name: 'Lime lacquer', swatch: '#8fe000' },
    ],
  },
];
