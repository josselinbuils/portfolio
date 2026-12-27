import cn from 'classnames';
import { type FunctionComponent } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

import { useDynamicRef } from '@/platform/hooks/useDynamicRef';

import {
  type PopoverName,
  usePDFApp,
  usePDFState,
} from '../../../../store/PDFApp';
import { getSelectedArea } from './helpers/getSelectedArea';
import { placePopover } from './helpers/placePopover';
import classes from './Popover.module.css';

export type PopoverProps = {
  className?: string;
  label: string;
  name: PopoverName;
  /** Which side of its parent it follows. */
  side?: 'left' | 'right';
};

/** As in the styles. */
const SHEET_QUERY = '(max-width: 600px)';

/** Under its parent, in front of the pages, that keep the focus. */
export const Popover: FunctionComponent<PopoverProps> = ({
  children,
  className,
  label,
  name,
  side = 'right',
}) => {
  const app = usePDFApp();
  const elementRef = useRef<HTMLDivElement>(null);
  const content = usePDFState(
    ({ contents, selection }) => selection && contents[selection.pageId],
  );
  const lines = usePDFState(({ typing }) => typing?.edit.lines);
  const selection = usePDFState((state) => state.selection);
  const placeRef = useRef<ReturnType<typeof placePopover>>(undefined);

  const updatePlaceRef = useDynamicRef(() => {
    const element = elementRef.current;
    const anchor = element?.parentElement?.getBoundingClientRect();

    if (!element || !anchor) {
      return;
    }
    if (matchMedia(SHEET_QUERY).matches) {
      const { bottom = 0 } =
        app.viewer.current?.element.getBoundingClientRect() ?? {};
      const { top } = element.getBoundingClientRect();

      app.setState({ bottomInset: Math.max(Math.round(bottom - top), 0) });
      return;
    }
    placeRef.current = placePopover({
      anchor,
      avoided: getSelectedArea(app),
      current: placeRef.current,
      side,
      size: { height: element.offsetHeight, width: element.offsetWidth },
      viewport: { height: window.innerHeight, width: window.innerWidth },
    });
    element.style.left = `${placeRef.current.left}px`;
    element.style.top = `${placeRef.current.top}px`;
  });

  useLayoutEffect(() => {
    const element = elementRef.current;

    if (!element) {
      return;
    }
    const { viewer } = app;
    const button = document.activeElement;
    const isFromKeyboard =
      button?.matches(':focus-visible') === true &&
      element.parentElement?.contains(button) === true;
    const observer = new ResizeObserver(() => updatePlaceRef.current());

    element.showPopover();
    observer.observe(element);
    observer.observe(document.documentElement);

    if (isFromKeyboard) {
      element.querySelector<HTMLElement>('button, input, select')?.focus();
    }

    return () => {
      observer.disconnect();

      if (element.contains(document.activeElement)) {
        if (isFromKeyboard) {
          (button as HTMLElement).focus();
        } else {
          viewer.current?.focus();
        }
      }
      app.setState(({ popover }) => ({
        bottomInset: 0,
        ...(popover === name && { popover: undefined }),
      }));
    };
  }, [app, name, updatePlaceRef]);

  useLayoutEffect(
    () => updatePlaceRef.current(),
    [content, lines, selection, updatePlaceRef],
  );

  useEffect(() => {
    const closeOutside = ({ target }: PointerEvent) => {
      if (!elementRef.current?.parentElement?.contains(target as Node)) {
        app.setState({ popover: undefined });
      }
    };

    document.addEventListener('pointerdown', closeOutside, true);
    return () =>
      document.removeEventListener('pointerdown', closeOutside, true);
  }, [app]);

  return (
    <div
      aria-label={label}
      className={cn(classes.popover, className)}
      popover="manual"
      ref={elementRef}
      role="group"
    >
      {children}
    </div>
  );
};
