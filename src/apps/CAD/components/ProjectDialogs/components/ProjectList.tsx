import { type FunctionComponent } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

import { getCurrentProject, moveProject } from '../../../store/projectActions';
import { type Project } from '../../../types/Project';
import { type Task } from '../useTask';
import { ProjectCard } from './ProjectCard';
import classes from './ProjectsDialog.module.css';

export type ProjectListProps = {
  onClose: () => void;
  projects: Project[];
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

/** The cards can be dragged to change their order. */
export const ProjectList: FunctionComponent<ProjectListProps> = ({
  onClose,
  projects,
  task,
}) => {
  const listRef = useRef<HTMLUListElement>(null);
  const pressRef = useRef<Press>(undefined);
  const [drag, setDrag] = useState<Drag>();
  const isDragging = drag !== undefined;
  const { isRunning, run } = task;

  const currentId = getCurrentProject()?.id;
  const shownProjects = drag ? place(projects, drag.id, drag.index) : projects;
  const defaultId = shownProjects.find(
    ({ sampleVersion }) => sampleVersion !== undefined,
  )?.id;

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

    // A finger scrolls the list, and moves the projects with their menu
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
    if (drag && projects[drag.index].id !== drag.id) {
      move(drag.id, drag.index);
    }
    setDrag(undefined);
  }

  function move(id: string, index: number): void {
    const nextProject = place(projects, id, index).at(index + 1);
    void run(async () => moveProject(id, nextProject?.id));
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The menu of each project also moves it
    <ul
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
      {shownProjects.map((project, index) => (
        <ProjectCard
          dragOffset={project.id === drag?.id ? drag.offset : undefined}
          isCurrent={project.id === currentId}
          isDefault={project.id === defaultId}
          key={project.id}
          onClose={onClose}
          onMoveLeft={index > 0 ? () => move(project.id, index - 1) : undefined}
          onMoveRight={
            index < projects.length - 1
              ? () => move(project.id, index + 1)
              : undefined
          }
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

function place(projects: Project[], id: string, index: number): Project[] {
  const project = projects.find((other) => other.id === id);

  return project
    ? projects.filter((other) => other !== project).toSpliced(index, 0, project)
    : projects;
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
