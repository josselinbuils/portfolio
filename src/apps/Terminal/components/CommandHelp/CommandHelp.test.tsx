import { renderToString } from 'preact-render-to-string';
import { describe, expect, it } from 'vitest';

import { CommandHelp } from './CommandHelp';

describe('CommandHelp', () => {
  function getCommands(values: string[]): string[] {
    const html = renderToString(
      <CommandHelp
        command="bm"
        parameters={[
          { name: 'values', values: values.map((value) => ({ value })) },
        ]}
      />,
    );
    return [...html.matchAll(/<button[^>]* value="([^"]*)"/g)].map(
      ([, command]) => command,
    );
  }

  it('gives the commands that can be run', () => {
    expect(getCommands(['build', 'logs'])).toEqual(['bm build', 'bm logs']);
  });

  it('keeps the options as a text', () => {
    expect(getCommands(['-f, --follow'])).toEqual([]);
  });
});
