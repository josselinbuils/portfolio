// A type-only import, otherwise the page loads the compiler
import type { QuickInfo, SymbolDisplayPart } from 'typescript';

import { type JSX } from 'preact';

import { highlightCode } from '@/apps/Code/utils/highlightCode/highlightCode';

export function renderQuickInfo(quickInfo: QuickInfo): JSX.Element {
  const { displayParts, documentation } = quickInfo;
  const body = mergeParts(documentation);

  return (
    <>
      <section>
        {highlightCode(mergeParts(displayParts), 'typescript', 'react')}
      </section>
      {body && (
        <section style={{ marginTop: '1.2rem' }}>
          {renderMarkdownLinks(body)}
        </section>
      )}
    </>
  );
}

function mergeParts(parts: SymbolDisplayPart[] | undefined) {
  return parts?.map((part) => part.text).join('') ?? '';
}

function renderMarkdownLinks(input: string): JSX.Element {
  const markdownLinkSplitRegex = /(\[[^\]]+]\([^)]+\))/; // Parentheses are necessary for the split to keep delimiters
  // Anyone can write in the shared file: the other addresses could run code
  const markdownLinkPartsRegex = /\[([^\]]+)]\((https?:\/\/[^)]+)\)/;

  return (
    <>
      {input.split(markdownLinkSplitRegex).map((part, index) => {
        const match = part.match(markdownLinkPartsRegex);
        return match !== null ? (
          // Parts of a static string, never reordered
          // oxlint-disable-next-line react/no-array-index-key
          <a href={match[2]} key={index} rel="noreferrer" target="_blank">
            {match[1]}
          </a>
        ) : (
          part
        );
      })}
    </>
  );
}
