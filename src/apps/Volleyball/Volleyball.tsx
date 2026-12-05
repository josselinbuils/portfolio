import cn from 'classnames';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { PROD_BASE_URL } from '@/platform/constants';

import classes from './Volleyball.module.css';

const Volleyball: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => (
  <Window
    active={active}
    className={classes.volleyballWindow}
    minHeight={700}
    minWidth={1000}
    ref={windowRef}
    title="Volleyball"
    titleClassName={classes.volleyballTitleBar}
    {...injectedWindowProps}
  >
    <iframe
      allow="fullscreen"
      className={cn(classes.iframe, { [classes.inactive]: !active })}
      height="100%"
      src={`${PROD_BASE_URL}/volleyball/`}
      title="Volleyball"
      width="100%"
    />
  </Window>
);

export default Volleyball;
