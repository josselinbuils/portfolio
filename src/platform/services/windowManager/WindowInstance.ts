import { type RefObject } from 'preact';

import { type Window } from '@/platform/components/Window/Window';
import {
  type InjectedWindowProps,
  type WindowComponent,
} from '@/platform/components/Window/WindowComponent';
import { type AppDescriptor } from '@/platform/interfaces/AppDescriptor';

export type WindowInstance = Partial<InjectedWindowProps> & {
  active: boolean;
  appDescriptor: AppDescriptor;
  id: number;
  minimizedTopPosition?: number;
  path: string;
  windowComponent: WindowComponent;
  windowRef: RefObject<Window | null>;
  zIndex: number;
};
