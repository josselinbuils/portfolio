import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useId } from 'preact/hooks';

import { type CarMode } from '../../utils/describeNow';
import classes from './CarScene.module.css';

const FRONT_WHEEL_X = 363;
const REAR_WHEEL_X = 1562;
const SPOKE_ANGLES = Array.from({ length: 10 }, (_, index) => 18 + index * 36);
const WIRE = 'M119 112C119 196 150 218 178 192C207 165 186 62 238 62';

export type CarSceneProps = {
  isPlugged: boolean;
  label: string;
  mode: CarMode;
};

/** The Honda e at its charger. Its port is on the bonnet, so its nose is on the side of the charger. */
export const CarScene: FunctionComponent<CarSceneProps> = ({
  isPlugged,
  label,
  mode,
}) => (
  <svg
    aria-label={label}
    className={cn(classes.scene, classes[mode])}
    role="img"
    viewBox="0 0 800 250"
  >
    <ellipse className={classes.glow} cx="496" cy="236" rx="290" ry="9" />
    <path className={classes.ground} d="M30 236H780" />
    <Car />
    <rect
      className={classes.charger}
      height="92"
      rx="16"
      width="74"
      x="82"
      y="30"
    />
    <rect
      className={classes.light}
      height="5"
      rx="2.5"
      width="50"
      x="94"
      y="42"
    />
    <path className={classes.light} d="M122 58l-14 20h10l-4 16 16-22h-11z" />
    {isPlugged ? (
      <>
        <path className={cn(classes.cable, classes.flap)} d="M287 99L303 79" />
        <path className={classes.cable} d={WIRE} />
        {mode === 'charging' && <path className={classes.flow} d={WIRE} />}
        <path
          className={cn(classes.cable, classes.handle)}
          d="M238 62Q254 64 269 88"
        />
        <circle className={classes.port} cx="275" cy="98" r="8" />
      </>
    ) : (
      <path className={classes.cable} d="M105 112C101 172 137 172 133 112" />
    )}
  </svg>
);

/** In the pixels of a picture of the side of the model of the Garage app. */
const Car: FunctionComponent = () => {
  const paintId = useId();

  return (
    <g className={classes.car} transform="translate(213 11.9) scale(0.296)">
      <defs>
        <linearGradient id={paintId} x1="0" x2="0" y1="0" y2="1">
          <stop className={classes.paint} offset="0.5" />
          <stop className={classes.shade} offset="0.9" />
        </linearGradient>
      </defs>
      <WheelArch x={FRONT_WHEEL_X} />
      <WheelArch x={REAR_WHEEL_X} />
      <path
        className={classes.body}
        d="M38 597L31 520Q31 498 36 489L52 474C66 446 74 410 78 362Q82 350 92 345C140 318 200 299 250 292C310 281 350 277 388 276L456 274C560 200 680 130 765 88Q800 71 830 64C900 47 1000 42 1115 42C1300 45 1480 52 1630 68L1606 100C1680 150 1735 198 1770 238C1800 268 1828 296 1833 318C1836 360 1842 400 1852 434Q1868 444 1870 460Q1874 490 1868 512L1858 517L1850 558L1860 612L1855 638L1735 639A175 175 0 1 0 1389 639L1387 673L543 673L536 640A174 174 0 1 0 190 640L190 663L48 663L40 640Z"
        fill={`url(#${paintId})`}
      />
      {/* Windscreen and roof */}
      <path
        className={classes.glass}
        d="M456 274C560 200 680 130 765 88L783 98C700 155 615 225 530 274Q495 283 456 274Z"
      />
      <path
        className={classes.black}
        d="M388 277L456 274Q500 284 530 272C615 225 700 155 783 98L765 88Q800 71 830 64C900 47 1000 42 1115 42C1300 45 1480 52 1630 68L1607 99Q1588 118 1557 118L1533 104C1490 95 1450 93 1415 93L1455 152L1512 250Q1514 264 1500 268C1200 269 800 279 590 286C520 290 430 288 388 277Z"
      />
      {/* Windows */}
      <path
        className={classes.glass}
        d="M605 272L676 207C760 140 815 108 870 97C940 85 1020 81 1115 81L1078 266Z"
      />
      <path className={classes.pillar} d="M676 207L660 272" />
      <path
        className={classes.darkGlass}
        d="M1184 83L1410 91L1453 151L1440 261L1161 265ZM1560 120L1607 100C1680 150 1735 198 1770 238L1786 258C1750 258 1720 248 1700 234C1660 195 1632 168 1604 150Q1580 140 1560 120Z"
      />
      {/* Sills */}
      <path
        className={classes.black}
        d="M38 597H189L190 663H48L40 640ZM537 597H1387V673H543L537 663ZM1732 566L1850 558L1860 612L1855 638L1735 639A175 175 0 0 0 1732 566Z"
      />
      {/* Doors, bonnet, handle and mirror */}
      <path
        className={classes.seam}
        d="M588 288C565 340 558 420 563 470C566 530 572 570 577 594M1125 274C1105 330 1098 420 1099 490L1102 594M1512 262C1530 280 1532 310 1524 335C1515 370 1495 405 1475 425C1440 455 1420 465 1400 495C1375 530 1364 560 1363 594M162 373C280 355 420 350 566 348M130 448L155 451C190 462 215 475 238 488M1620 445L1662 412C1700 397 1730 387 1758 382"
      />
      <rect
        className={classes.seam}
        height="22"
        rx="11"
        width="91"
        x="991"
        y="348"
      />
      <rect
        className={classes.black}
        height="27"
        rx="9"
        width="98"
        x="592"
        y="302"
      />
      {/* Lights */}
      <path
        className={classes.black}
        d="M78 361Q112 357 124 380C130 400 121 415 126 435C126 462 105 471 52 475C66 446 74 410 78 361ZM1833 317C1790 318 1768 340 1768 365C1770 400 1800 420 1816 433L1852 434C1842 400 1836 360 1833 317Z"
      />
      <ellipse
        className={classes.frontLight}
        cx="91"
        cy="418"
        rx="17"
        ry="47"
        transform="rotate(14 91 418)"
      />
      <ellipse
        className={classes.rearLight}
        cx="1814"
        cy="376"
        rx="16"
        ry="45"
        transform="rotate(-14 1814 376)"
      />
      <Wheel x={FRONT_WHEEL_X} />
      <Wheel x={REAR_WHEEL_X} />
    </g>
  );
};

const Wheel: FunctionComponent<{ x: number }> = ({ x }) => (
  <g transform={`translate(${x} 613)`}>
    <circle className={classes.tyre} r="144" />
    <circle className={classes.rim} r="104" />
    {SPOKE_ANGLES.map((angle) => (
      <path
        className={classes.spoke}
        d="M0 -36V-98"
        key={angle}
        transform={`rotate(${angle})`}
      />
    ))}
    <circle className={classes.black} r="41" />
    <circle className={classes.hub} r="15" />
  </g>
);

const WheelArch: FunctionComponent<{ x: number }> = ({ x }) => (
  <path
    className={classes.arch}
    d={`M${x - 174} 646V613A174 174 0 0 1 ${x + 174} 613V646Z`}
  />
);
