import { type FunctionComponent } from 'preact';

import { type PDFApp, usePDFApp } from '../../../store/PDFApp';
import { followLink } from '../../../store/viewActions';
import { type OutlineItem } from '../../../types/Outline';
import { useDocumentData } from '../hooks/useDocumentData';
import classes from '../SidePanel.module.css';

const readOutline = async (engine: PDFApp['engine']) => engine.getOutline();

export const Outline: FunctionComponent = () => {
  const items = useDocumentData(readOutline);

  return items?.length === 0 ? (
    <p className={classes.empty}>This file has no outline.</p>
  ) : (
    <Items className={classes.list} items={items ?? []} />
  );
};

const Items: FunctionComponent<{
  className?: string;
  items: OutlineItem[];
}> = ({ className, items }) => {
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
                <Items items={children} />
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
