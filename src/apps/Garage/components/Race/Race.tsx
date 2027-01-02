import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { Spinner } from '@/platform/components/Spinner/Spinner';
import { useElementSize } from '@/platform/hooks/useElementSize';
import { useEventListener } from '@/platform/hooks/useEventListener';
import { useKeyMap } from '@/platform/hooks/useKeyMap';
import { useStoredState } from '@/platform/hooks/useStoredState';

import garageClasses from '../../Garage.module.css';
import { type Vehicle } from '../../vehicles';
import { CircuitMap } from './components/CircuitMap';
import { Pedals } from './components/Pedals';
import { type Controls } from './engine/drive';
import { LAP_COUNT } from './engine/Game';
import { formatTime } from './helpers/formatTime';
import { getMessage } from './helpers/getMessage';
import { getRank } from './helpers/getRank';
import { type RaceView } from './helpers/RaceSession';
import { useHasVr } from './hooks/useHasVr';
import { useRaceSession } from './hooks/useRaceSession';
import classes from './Race.module.css';

export type RaceProps = {
  active: boolean;
  onLeave: () => void;
  /** The one of the visitor. */
  vehicle: Vehicle;
};

type Phase = 'parked' | 'paused' | 'racing' | 'vr';

/** By place on the keyboard, whatever its language. */
const KEYS: Partial<Record<string, [keyof Controls, number]>> = {
  ArrowDown: ['brake', 1],
  ArrowLeft: ['steer', -1],
  ArrowRight: ['steer', 1],
  ArrowUp: ['gas', 1],
  KeyA: ['steer', -1],
  KeyD: ['steer', 1],
  KeyS: ['brake', 1],
  KeyW: ['gas', 1],
  Space: ['brake', 1],
};

/** A race of a vehicle against the other ones. */
export const Race: FunctionComponent<RaceProps> = ({
  active,
  onLeave,
  vehicle,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, height] = useElementSize(containerRef);
  const [phase, setPhase] = useState<Phase>('parked');
  const hasVr = useHasVr();
  const pressedKeysRef = useRef(new Set<string>());
  const [storedLap, setStoredLap] = useStoredState(
    `garage-best-lap-${vehicle.id}`,
  );
  const record = Number(storedLap) || Infinity;
  const [storedView, setStoredView] = useStoredState('garage-race-view');
  const [storedSound, setStoredSound] = useStoredState('garage-race-sound');
  const isMuted = storedSound === 'off';
  const isInside = vehicle.cabin !== undefined && storedView === 'inside';
  const { hasFailed, session, view } = useRaceSession(
    containerRef,
    vehicle,
    isInside,
    width,
    height,
  );
  const isDriving = phase === 'racing' || phase === 'vr';
  const bestLap = view?.bestLap;
  const isFinished =
    view?.ranking.some(
      (racer) => racer.vehicle === vehicle && racer.finishTime !== undefined,
    ) ?? false;

  const readKeys = () => {
    const controls: Controls = { brake: 0, gas: 0, steer: 0 };

    for (const key of pressedKeysRef.current) {
      const [control, value] = KEYS[key]!;
      controls[control] = Math.min(controls[control] + value, 1);
    }
    session?.setControls(controls);
  };

  const releaseKeys = () => {
    pressedKeysRef.current.clear();
    readKeys();
  };

  const hasViewButton = phase === 'parked' || phase === 'racing';

  const changeView = () => setStoredView(isInside ? 'behind' : 'inside');

  const changeSound = () => setStoredSound(isMuted ? 'on' : 'off');

  const start = () => {
    releaseKeys();
    session?.start();
    setPhase('racing');
  };

  const playInVr = async () => {
    releaseKeys();
    await session?.playInVr(() => setPhase('parked'));
    setPhase('vr');
  };

  useKeyMap(
    {
      ...(vehicle.cabin && { C: changeView }),
      '*': (event) => {
        const isKnown = KEYS[event.code] !== undefined;

        if (phase === 'parked' && session && !isCommand(event)) {
          start();
        } else if (!isKnown || !isDriving || isCommand(event)) {
          return false;
        }
        if (isKnown) {
          pressedKeysRef.current.add(event.code);
          readKeys();
        }
      },
      Escape: () => {
        if (phase === 'vr') {
          session?.leaveVr();
        } else if (phase === 'parked' || isFinished) {
          onLeave();
        } else {
          setPhase(phase === 'paused' ? 'racing' : 'paused');
        }
      },
      M: changeSound,
    },
    active,
  );
  useEventListener('keyup', ({ code }) => {
    if (pressedKeysRef.current.delete(code)) {
      readKeys();
    }
  });
  useEventListener('blur', () => {
    if (phase === 'racing' && !isFinished) {
      setPhase('paused');
    }
  });

  useEffect(() => {
    if (!active && phase === 'racing') {
      setPhase('paused');
    }
  }, [active, phase]);

  useEffect(() => {
    if (phase !== 'vr' && (phase === 'paused' || !active)) {
      session?.pause();
    } else {
      session?.resume();
    }
  }, [active, phase, session]);

  useEffect(() => {
    void session?.setInside(isInside);
  }, [isInside, session]);

  useEffect(() => session?.setMuted(isMuted), [isMuted, session]);

  useEffect(() => {
    if (bestLap !== undefined && bestLap < record) {
      setStoredLap(String(bestLap));
    }
  }, [bestLap, record, setStoredLap]);

  return (
    <div className={classes.race}>
      <div
        aria-label={`The ${vehicle.name} on a track in the countryside`}
        className={classes.scene}
        ref={containerRef}
        role="img"
      />
      {!session && !hasFailed && <Spinner color="#f3e9d2" />}
      {hasFailed && (
        <Card title="No race here">
          <p>This browser cannot show the track in 3D.</p>
          <button onClick={onLeave} type="button">
            Back to the garage
          </button>
        </Card>
      )}
      {session && phase === 'parked' && (
        <Card isLow title={vehicle.name}>
          <p>
            {LAP_COUNT} laps against the three others. The slower ones start
            ahead of you, the faster ones behind.
          </p>
          <p className={classes.keys}>
            <kbd>↑</kbd> go <kbd>↓</kbd> brake <kbd>←</kbd>
            <kbd>→</kbd> turn <kbd>Esc</kbd> pause
          </p>
          {record < Infinity && <p>Your best lap: {formatTime(record)}</p>}
          <button onClick={start} type="button">
            <span className={classes.forKeys}>Press any key to start</span>
            <span className={classes.forFingers}>Start</span>
          </button>
          {hasVr && (
            <button
              onClick={() => playInVr().catch(console.error)}
              type="button"
            >
              Play in VR
            </button>
          )}
        </Card>
      )}
      {phase === 'vr' && (
        <Card title="In your headset">
          <button onClick={() => session?.leaveVr()} type="button">
            Leave VR
          </button>
        </Card>
      )}
      {view && (phase === 'racing' || phase === 'paused') && !isFinished && (
        <Dashboard record={record} vehicle={vehicle} view={view} />
      )}
      {session && phase === 'racing' && !isFinished && (
        <>
          <Pedals onControl={(controls) => session.setControls(controls)} />
          <button
            aria-label="Pause"
            className={cn(garageClasses.enamel, classes.pause)}
            onClick={() => setPhase('paused')}
            type="button"
          />
        </>
      )}
      {session && phase !== 'vr' && (
        <div className={classes.options}>
          <button
            className={garageClasses.enamel}
            onClick={changeSound}
            type="button"
          >
            {isMuted ? 'Sound on' : 'Sound off'} <kbd>M</kbd>
          </button>
          {vehicle.cabin && hasViewButton && !isFinished && (
            <button
              className={garageClasses.enamel}
              onClick={changeView}
              type="button"
            >
              {isInside ? 'From behind' : 'From inside'} <kbd>C</kbd>
            </button>
          )}
        </div>
      )}
      {phase === 'paused' && (
        <Card title="Paused">
          <button onClick={() => setPhase('racing')} type="button">
            Resume
          </button>
          <button onClick={start} type="button">
            Start again
          </button>
          <button onClick={onLeave} type="button">
            Back to the garage
          </button>
        </Card>
      )}
      {view && isFinished && phase === 'racing' && (
        <Card isAside title={`You finish ${getRank(view, vehicle)}`}>
          <ol>
            {view.ranking.map(({ finishTime, vehicle: other }) => (
              <li
                className={cn({ [classes.isMine]: other === vehicle })}
                key={other.id}
              >
                <span>{other.name}</span>
                <span>
                  {finishTime === undefined
                    ? 'still racing'
                    : formatTime(finishTime)}
                </span>
              </li>
            ))}
          </ol>
          {bestLap !== undefined && (
            <p>
              Your best lap: {formatTime(bestLap)}
              {bestLap <= record
                ? ', a record for this vehicle'
                : `, your record is ${formatTime(record)}`}
            </p>
          )}
          <button onClick={start} type="button">
            Race again
          </button>
          <button onClick={onLeave} type="button">
            Back to the garage
          </button>
        </Card>
      )}
    </div>
  );
};

const Card: FunctionComponent<{
  isAside?: boolean;
  isLow?: boolean;
  title: string;
}> = ({ children, isAside = false, isLow = false, title }) => {
  const ref = useRef<HTMLDivElement>(null);

  // Enter or the space bar then do what is expected
  useEffect(() => ref.current?.querySelector('button')?.focus(), []);

  return (
    <div
      className={cn(classes.veil, {
        [classes.isAside]: isAside,
        [classes.isLow]: isLow,
      })}
    >
      <section
        aria-label={title}
        className={cn(garageClasses.enamel, classes.card)}
        ref={ref}
        role="dialog"
      >
        <h3>{title}</h3>
        {children}
      </section>
    </div>
  );
};

const Dashboard: FunctionComponent<{
  record: number;
  vehicle: Vehicle;
  view: RaceView;
}> = ({ record, vehicle, view }) => {
  const { laps, lapStart, ranking, speed, time } = view;
  const message = getMessage(view);

  return (
    <>
      <div className={cn(garageClasses.enamel, classes.ranking)}>
        <p>
          <strong>{getRank(view, vehicle)}</strong> Lap{' '}
          {Math.min(Math.max(laps, 0) + 1, LAP_COUNT)} of {LAP_COUNT}
        </p>
        <ol>
          {ranking.map(({ lead, vehicle: other }) => (
            <li
              className={cn({ [classes.isMine]: other === vehicle })}
              key={other.id}
            >
              <span>{other.shortName}</span>
              <span>
                {other !== vehicle &&
                  `${lead > 0 ? '+' : '−'}${Math.abs(lead).toFixed()} m`}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <dl className={cn(garageClasses.enamel, classes.times)}>
        <dt>Lap</dt>
        <dd>{lapStart === undefined ? '–' : formatTime(time - lapStart)}</dd>
        <dt>Best</dt>
        <dd>{record < Infinity ? formatTime(record) : '–'}</dd>
      </dl>
      <CircuitMap className={classes.map} ranking={ranking} vehicle={vehicle} />
      <p className={classes.speed}>
        <strong>{speed.toFixed()}</strong> km/h
      </p>
      {message && (
        <p aria-live="assertive" className={classes.message} key={message}>
          {message}
        </p>
      )}
    </>
  );
};

/** Whether it is for the browser, or only the start of another one. */
function isCommand({ altKey, ctrlKey, key, metaKey }: KeyboardEvent): boolean {
  return (
    altKey || ctrlKey || metaKey || key === 'Shift' || /^F\d|Tab/.test(key)
  );
}
