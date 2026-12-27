import { type AriaRole, createRef, type RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { useEventListener } from '@/platform/hooks/useEventListener';
import { useKeyMap } from '@/platform/hooks/useKeyMap';

export type ToolbarProps = {
  'aria-orientation': 'horizontal' | 'vertical';
  className: string | undefined;
  onBlur: () => void;
  onFocus: () => void;
  role: AriaRole;
};

export type ToolProps<T extends HTMLElement> = {
  ref: RefObject<T | null>;
  tabIndex: number;
};

export function useToolbar(
  orientation: 'horizontal' | 'vertical' = 'horizontal',
): {
  getToolProps: <T extends HTMLElement>(toolId: string) => ToolProps<T>;
  isToolActive: (toolId: string) => boolean;
  toolbarProps: ToolbarProps;
} {
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [toolIds] = useState<string[]>([]);
  const [toolRefs] = useState<Record<string, RefObject<HTMLElement | null>>>(
    {},
  );
  const isKeyboardFocusRef = useRef(false);
  const isHorizontal = orientation === 'horizontal';

  // oxlint-disable-next-line react-hooks/immutability
  toolIds.length = 0;

  // oxlint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (activeIndex >= toolIds.length) {
      setActiveIndex(toolIds.length - 1);
    }
  });

  useKeyMap(
    {
      [isHorizontal ? 'ArrowLeft' : 'ArrowUp']: () =>
        focusTool(activeIndex > 0 ? activeIndex - 1 : toolIds.length - 1),
      [isHorizontal ? 'ArrowRight' : 'ArrowDown']: () =>
        focusTool(activeIndex < toolIds.length - 1 ? activeIndex + 1 : 0),
    },
    focused,
  );

  useEventListener('mousedown', () => {
    isKeyboardFocusRef.current = false;

    if (focused) {
      setFocused(false);
    }
  });

  useEventListener('keydown', () => {
    isKeyboardFocusRef.current = true;
  });

  function addToolId(toolId: string): void {
    if (!Object.hasOwn(toolRefs, toolId)) {
      // Refs are created on demand when tools register themselves during
      // render, so they cannot be created with useRef
      /* oxlint-disable react-hooks/immutability */
      // oxlint-disable-next-line @eslint-react/no-create-ref
      toolRefs[toolId] = createRef();
      /* oxlint-enable react-hooks/immutability */
    }
    if (!toolIds.includes(toolId)) {
      toolIds.push(toolId);
    }
  }

  function focusTool(index: number): void {
    setActiveIndex(index);
    toolRefs[toolIds[index]].current?.focus();
  }

  return {
    getToolProps: <T extends HTMLElement>(toolId: string): ToolProps<T> => {
      addToolId(toolId);

      return {
        ref: toolRefs[toolId] as RefObject<T | null>,
        tabIndex: toolIds.indexOf(toolId) === activeIndex ? 0 : -1,
      };
    },
    isToolActive: (toolId: string): boolean => {
      addToolId(toolId);
      return focused && toolIds.indexOf(toolId) === activeIndex;
    },
    toolbarProps: {
      'aria-orientation': orientation,
      className: focused ? 'keyboardFocused' : undefined,
      onBlur: () => {
        if (focused) {
          setFocused(false);
        }
      },
      onFocus: () => {
        if (isKeyboardFocusRef.current) {
          setFocused(true);
        }
      },
      role: 'toolbar',
    },
  };
}
