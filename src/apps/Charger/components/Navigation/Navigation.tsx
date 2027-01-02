import { type FunctionComponent } from 'preact';

import { Icon, type IconName } from '../Icon/Icon';
import classes from './Navigation.module.css';

export type Screen = 'dashboard' | 'log' | 'weeks';

const SCREENS: { icon: IconName; label: string; screen: Screen }[] = [
  { icon: 'dashboard', label: 'Dashboard', screen: 'dashboard' },
  { icon: 'weeks', label: 'Two weeks', screen: 'weeks' },
  { icon: 'log', label: 'Log', screen: 'log' },
];

export type NavigationProps = {
  currentScreen: Screen;
  onChange: (screen: Screen) => void;
};

export const Navigation: FunctionComponent<NavigationProps> = ({
  currentScreen,
  onChange,
}) => (
  <nav aria-label="Screens" className={classes.navigation}>
    {SCREENS.map(({ icon, label, screen }) => (
      <button
        aria-current={screen === currentScreen ? 'page' : undefined}
        key={screen}
        onClick={() => onChange(screen)}
        type="button"
      >
        <Icon name={icon} />
        {label}
      </button>
    ))}
  </nav>
);
