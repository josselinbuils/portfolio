import cn from 'classnames';

import { Window } from '@/platform/components/Window/Window';
import { type WindowComponent } from '@/platform/components/Window/WindowComponent';
import { PROD_BASE_URL } from '@/platform/constants';

import { useFrameFocus } from './hooks/useFrameFocus';
import { useWindowColors } from './hooks/useWindowColors';
import classes from './Teravia.module.css';

const Teravia: WindowComponent = ({
  active,
  windowRef,
  ...injectedWindowProps
}) => {
  // The game is paused as long as it does not have the focus
  const iframeRef = useFrameFocus(active);

  useWindowColors(iframeRef);

  return (
    <Window
      active={active}
      className={classes.teraviaWindow}
      keepContentRatio
      // The game is 1365x768, inside a title bar of 30 px and borders of 1 px
      maxHeight={800}
      maxWidth={1367}
      minHeight={481}
      minWidth={800}
      ref={windowRef}
      title="Teravia"
      titleClassName={classes.teraviaTitleBar}
      {...injectedWindowProps}
    >
      <iframe
        allow="fullscreen"
        className={cn(classes.iframe, { [classes.inactive]: !active })}
        height="100%"
        ref={iframeRef}
        src={`${PROD_BASE_URL}/teravia`}
        title="Teravia"
        width="100%"
      />
    </Window>
  );
};

export default Teravia;
