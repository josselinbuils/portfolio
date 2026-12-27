import { type FunctionComponent } from 'preact';

import { usePDFApp } from '../../../store/PDFApp';
import { followLink } from '../../../store/viewActions';
import { type OutlineItem } from '../../../types/Outline';

export type OutlineProps = { className?: string; items: OutlineItem[] };

export const Outline: FunctionComponent<OutlineProps> = ({
  className,
  items,
}) => {
  const app = usePDFApp();

  return (
    <ul className={className}>
      {items.map(({ children, isOpen, target, title }, index) => {
        const button = (
          <button
            disabled={!target}
            onClick={() => target && followLink(app, target)}
            title={target?.type === 'address' ? target.url : undefined}
            type="button"
          >
            {title}
          </button>
        );

        return (
          // oxlint-disable-next-line react/no-array-index-key -- The same title can come several times
          <li key={`${index} ${title}`}>
            {children.length > 0 ? (
              <details open={isOpen}>
                <summary>{button}</summary>
                <Outline items={children} />
              </details>
            ) : (
              button
            )}
          </li>
        );
      })}
    </ul>
  );
};
