import { type FunctionComponent } from 'preact';

import { type MinitelText } from '../../../interfaces/MinitelText';

type RichTextProps = { text: MinitelText };

export const RichText: FunctionComponent<RichTextProps> = ({ text }) => (
  <p>
    {text.map((part, index) => {
      if (typeof part === 'string') {
        return part;
      }
      if ('label' in part) {
        return (
          <a
            href={part.url}
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            rel="noopener noreferrer"
            target="_blank"
          >
            {part.label}
          </a>
        );
      }
      return (
        // oxlint-disable-next-line react/no-array-index-key
        <picture key={index}>
          {part.stillUrl && (
            <source
              media="(prefers-reduced-motion: reduce)"
              srcset={part.stillUrl}
            />
          )}
          <img
            alt={part.stillUrl ? 'GIF' : 'Picture'}
            height={part.height}
            loading="lazy"
            src={part.url}
            width={part.width}
          />
        </picture>
      );
    })}
  </p>
);
