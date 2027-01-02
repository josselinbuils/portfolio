import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { type Task } from '@/platform/hooks/useTask';

import { getCurrentProject, moveProject } from '../../../store/projectActions';
import { type Project } from '../../../types/Project';
import { ProjectCard } from './ProjectCard';
import classes from './ProjectsDialog.module.css';

export type SampleListProps = {
  onClose: () => void;
  samples: Project[];
  task: Task;
};

type Drag = {
  id: string;
  /** Place where the project would go. */
  index: number;
  /** From this place to the pointer. */
  offset: { x: number; y: number };
};

/** What is held, which is only dragged once it has moved enough. */
type Press = {
  id: string;
  isCanceled: boolean;
  isDragging: boolean;
  startX: number;
  startY: number;
  /** From the corner of the card to the pointer. */
  x: number;
  y: number;
};

const DRAG_DISTANCE = 5;
const SCROLL_MARGIN = 40;

/** The cards can be dragged to change their order, which is the one of the visitors. */
export const SampleList: FunctionComponent<SampleListProps> = ({
  onClose,
  samples,
  task,
}) => {
  const listRef = useRef<HTMLUListElement>(null);
  const pressRef = useRef<Press>(undefined);
  const [drag, setDrag] = useState<Drag>();
  const isDragging = drag !== undefined;
  const { isRunning, run } = task;

  const currentId = getCurrentProject()?.id;
  const shownSamples = drag ? place(samples, drag.id, drag.index) : samples;

  useEffect(() => {
    if (!isDragging) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        // The dialog stays open
        event.preventDefault();
        event.stopPropagation();
        pressRef.current!.isCanceled = true;
        setDrag(undefined);
      }
    }
    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [isDragging]);

  function handlePointerDown(event: PointerEvent): void {
    const target = event.target as Element;
    const card = target.closest<HTMLElement>('[data-project]');

    pressRef.current = undefined;

    // A finger scrolls the list
    if (
      card &&
      event.button === 0 &&
      event.pointerType !== 'touch' &&
      !isRunning &&
      !target.closest('[popover]')
    ) {
      const { left, top } = card.getBoundingClientRect();

      pressRef.current = {
        id: card.dataset.project!,
        isCanceled: false,
        isDragging: false,
        startX: event.clientX,
        startY: event.clientY,
        x: event.clientX - left,
        y: event.clientY - top,
      };
    }
  }

  function handlePointerMove(event: PointerEvent): void {
    const list = listRef.current;
    const press = pressRef.current;
    const { clientX, clientY } = event;

    if (!list || !press || press.isCanceled || event.buttons === 0) {
      return;
    }
    if (!press.isDragging) {
      const distance = Math.hypot(
        clientX - press.startX,
        clientY - press.startY,
      );

      if (distance < DRAG_DISTANCE) {
        return;
      }
      press.isDragging = true;
      list.setPointerCapture(event.pointerId);
    }
    scroll(list.parentElement!, clientY);

    const { left, top } = list.getBoundingClientRect();
    const x = clientX - left;
    const y = clientY - top;
    const cards = [...list.children] as HTMLElement[];
    // The places do not depend on what is dragged
    const distances = cards.map((card) =>
      Math.hypot(
        card.offsetLeft + card.offsetWidth / 2 - x,
        card.offsetTop + card.offsetHeight / 2 - y,
      ),
    );
    const index = distances.indexOf(Math.min(...distances));
    const { offsetHeight, offsetLeft, offsetTop, offsetWidth } = cards[index];

    setDrag({
      id: press.id,
      index,
      // It stays in the list, which would otherwise scroll without any end
      offset: {
        x: clamp(x - press.x, list.offsetWidth - offsetWidth) - offsetLeft,
        y: clamp(y - press.y, list.offsetHeight - offsetHeight) - offsetTop,
      },
    });
  }

  function handlePointerUp(): void {
    if (drag && samples[drag.index].id !== drag.id) {
      const nextSample = shownSamples.at(drag.index + 1);
      void run(async () => moveProject(drag.id, nextSample?.id));
    }
    setDrag(undefined);
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Their order is only for the owner
    <ul
      aria-label="Samples"
      className={classes.projects}
      onClickCapture={(event) => {
        // The end of a drag is not a click, unlike the keys
        if (pressRef.current?.isDragging && event.detail > 0) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      // The one of the browser would only take the picture
      onDragStart={(event) => event.preventDefault()}
      onLostPointerCapture={() => setDrag(undefined)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      ref={listRef}
    >
      {shownSamples.map((project, index) => (
        <ProjectCard
          dragOffset={project.id === drag?.id ? drag.offset : undefined}
          isCurrent={project.id === currentId}
          isDefault={index === 0}
          key={project.id}
          onClose={onClose}
          project={project}
          task={task}
        />
      ))}
    </ul>
  );
};

function clamp(value: number, max: number): number {
  return Math.min(Math.max(value, 0), max);
}

function place(samples: Project[], id: string, index: number): Project[] {
  const sample = samples.find((other) => other.id === id);

  return sample
    ? samples.filter((other) => other !== sample).toSpliced(index, 0, sample)
    : samples;
}

/** When the pointer is near one of the ends. */
function scroll(container: HTMLElement, clientY: number): void {
  const { bottom, top } = container.getBoundingClientRect();

  if (clientY < top + SCROLL_MARGIN) {
    container.scrollBy(0, -SCROLL_MARGIN / 4);
  } else if (clientY > bottom - SCROLL_MARGIN) {
    container.scrollBy(0, SCROLL_MARGIN / 4);
  }
}
