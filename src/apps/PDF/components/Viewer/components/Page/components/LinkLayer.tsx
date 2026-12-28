import { type FunctionComponent } from 'preact';
import { useEffect } from 'preact/hooks';

import { usePDFApp } from '../../../../../store/PDFApp';
import { followLink, followPageLink } from '../../../../../store/viewActions';
import { type LinkTarget, type PageLink } from '../../../../../types/Outline';
import { type PageId } from '../../../../../types/Page';
import { getFrameStyle } from '../helpers/getFrameStyle';
import classes from '../Page.module.css';

export type LinkLayerProps = { links: PageLink[]; pageId: PageId };

export const LinkLayer: FunctionComponent<LinkLayerProps> = ({
  links,
  pageId,
}) => {
  const app = usePDFApp();

  function getLabel(target: LinkTarget): string {
    return target.type === 'address'
      ? target.url
      : `Page ${app.getState().pages.findIndex(({ id }) => id === target.pageId) + 1}`;
  }

  // The pointer does not leave the links that are no longer there
  useEffect(() => () => app.setState({ hint: undefined }), [app, links]);

  /** The addresses are only opened with a key held while editing, as the text under them can be changed. */
  function handleClick(
    event: MouseEvent,
    target: LinkTarget,
    index: number,
  ): void {
    const isFromKeyboard = event.detail === 0;
    const { tool } = app.getState();

    event.preventDefault();

    if (
      !isFromKeyboard &&
      (!['read', 'select'].includes(tool) || event.shiftKey)
    ) {
      return;
    }
    if (
      target.type === 'page' ||
      tool === 'read' ||
      isFromKeyboard ||
      event.ctrlKey ||
      event.metaKey
    ) {
      event.stopPropagation();

      if (target.type === 'page') {
        void followPageLink(app, pageId, index);
      } else {
        followLink(app, target);
      }
    } else {
      app.setState({
        message: { isError: false, text: target.url, url: target.url },
      });
    }
  }

  return (
    <>
      {links.map(({ box, target }, index) => {
        const label = getLabel(target);
        const showHint = () =>
          app.setState(({ tool }) => ({
            hint:
              target.type === 'page' && tool !== 'read'
                ? `${label}. Its text is changed with the text tool.`
                : label,
          }));
        const hideHint = () => app.setState({ hint: undefined });

        return (
          <a
            aria-label={label}
            className={classes.link}
            draggable={false}
            href={target.type === 'address' ? target.url : '#'}
            // oxlint-disable-next-line react/no-array-index-key -- They have nothing else
            key={index}
            onBlur={hideHint}
            onClick={(event) => handleClick(event, target, index)}
            onFocus={showHint}
            onPointerEnter={showHint}
            onPointerLeave={hideHint}
            style={getFrameStyle(box)}
          />
        );
      })}
    </>
  );
};
