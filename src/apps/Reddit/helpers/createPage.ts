import { type RedditPost } from '../interfaces/RedditPost';
import { subreddits } from '../subreddits';
import {
  type ScreenButton,
  type ScreenPage,
  type ScreenText,
} from '../types/ScreenPage';
import {
  type FunctionKey,
  type Grid,
  type TerminalData,
  type TerminalState,
} from '../types/Terminal';
import {
  countFittingPosts,
  getCommentsPages,
  getListPages,
  getPostHeight,
  getTitleLines,
  isNarrow,
} from './layout';
import { CODE_MAX_LENGTH, POST_NUMBER_MAX_LENGTH } from './reduceTerminal';
import { formatNumber, getCode, toScreenText, wrapText } from './text';

const COMMAND_MAX_GAP = 3;
const LARGE_PICTURE = { columns: 27, rows: 16 };
const SMALL_PICTURE = { columns: 20, rows: 12 };
const NOISE = '{~x"#^|}\\§a;°%J[&=u]\'*£K<+~?y$';

const HELP: [name: string, computerKey: string, description: string][] = [
  ['SOMMAIRE', 'Esc', 'list, then kiosk'],
  ['RETOUR', '← ↑', 'previous'],
  ['SUITE', '→ ↓', 'next'],
  ['ENVOI', 'Enter', 'open the number'],
  ['LOUPE', 'L', 'the real photo'],
  ['REPETITION', 'R', 'dial again'],
  ['CORRECTION', 'Backspace', 'one back'],
  ['ANNULATION', 'Delete', 'clear the line'],
  ['GUIDE', '?', 'this page'],
  ['CONNEXION', 'End', 'hang up'],
];

type PageData = TerminalData & { grid: Grid; state: TerminalState };

/** Lays out the current page of the terminal. */
export function createPage(
  state: TerminalState,
  data: TerminalData,
  grid: Grid,
): ScreenPage {
  const isKiosk = state.page === 'kiosk';
  const isCut = !isKiosk && state.page !== 'guide' && data.error !== undefined;
  const createContent = isCut ? createCutPage : PAGES[state.page];
  const page = createContent({ ...data, grid, state });

  return {
    ...page,
    texts: [
      {
        color: state.message ? 'yellow' : 'white',
        text: state.message || (isCut ? 'Line cut' : getStatus(state, data)),
        x: 1,
        y: 0,
      },
      {
        background: 'white',
        color: 'black',
        isBlinking: true,
        text: isCut || isKiosk ? 'F' : 'C',
        x: grid.columns - 2,
        y: 0,
      },
      ...page.texts,
    ],
  };
}

const PAGES = {
  comments: createCommentsPage,
  guide: createGuidePage,
  kiosk: createKioskPage,
  list: createListPage,
  post: createPostPage,
};

function createCommands(
  y: number,
  columns: number,
  commands: [key: FunctionKey, description: string][],
): ScreenButton[] {
  const widths = commands.map(
    ([key, description]) => key.length + 1 + description.length,
  );
  const free = columns - 2 - widths.reduce((sum, width) => sum + width, 0);
  const gap = Math.max(
    1,
    Math.min(COMMAND_MAX_GAP, Math.floor(free / (commands.length - 1))),
  );
  let x = 1;

  return commands.map(([key, description], index) => {
    const button = createKeyButton(key, description, x, y);

    x += widths[index] + gap;
    return button;
  });
}

function createCommentsPage({
  comments,
  grid,
  posts = [],
  state,
}: PageData): ScreenPage {
  const { columns, rows } = grid;
  const post = posts.at(state.postIndex);
  const pages =
    post && comments ? getCommentsPages(post, comments, grid) : undefined;
  const [title, ...otherLines] = wrapText(post?.title ?? '', columns - 5);

  return {
    buttons: [
      ...createCommands(rows - 2, columns, [['envoi', 'read on Reddit']]),
      ...createNavigation(rows - 1, columns, 'more', 'post'),
    ],
    texts: [
      createThinHeader(
        state.subreddit,
        pages ? `${state.commentsPage + 1}/${pages.length}` : '',
        columns,
      ),
      {
        color: 'yellow',
        isHeading: true,
        text: otherLines.length > 0 ? `${title}...` : title,
        x: 1,
        y: 2,
      },
      ...(pages?.[state.commentsPage] ?? []).map((line, index) => ({
        ...line,
        y: 4 + index,
      })),
    ],
  };
}

function createCutPage({
  error,
  grid: { columns, rows },
  state,
}: PageData): ScreenPage {
  const narrow = isNarrow(columns);
  const code = getCode(state.subreddit);
  const phone = narrow ? { x: 3, y: 10 } : { x: 15, y: 4 };
  const titleY = phone.y + 11;
  const reason =
    error === 'missing'
      ? `${code} does not exist, or is private.`
      : `${code} does not answer.`;

  return {
    buttons: [
      createKeyButton('repetition', 'dial again', 1, rows - 2),
      createKeyButton('sommaire', 'back', 1, rows - 1),
    ],
    phone,
    texts: [
      ...createTallHeader(state.subreddit, '', columns),
      ...Array.from({ length: narrow ? 6 : 10 }, (_, row) => ({
        color: (['white', 'green', 'cyan', 'yellow'] as const)[row % 4],
        text: createNoise(
          row,
          narrow ? columns - row * 4 : 15 - ((row * 5) % 9),
        ),
        x: 0,
        y: 4 + row,
      })),
      { color: 'yellow', size: 'double', text: 'LINE CUT', x: 1, y: titleY },
      ...wrapText(reason, columns - 2).map((text, index) => ({
        text,
        x: 1,
        y: titleY + 3 + index,
      })),
    ],
  };
}

function createGuidePage({ grid: { columns, rows } }: PageData): ScreenPage {
  const narrow = isNarrow(columns);

  return {
    buttons: createCommands(rows - 2, columns, [['sommaire', 'back']]),
    texts: [
      {
        background: 'blue',
        color: 'yellow',
        isHeading: true,
        size: 'tall',
        text: ' Guide',
        width: columns,
        x: 0,
        y: 1,
      },
      ...HELP.flatMap(([name, computerKey, description], index) => {
        const y = 4 + index;
        return [
          {
            background: name === 'ENVOI' ? 'green' : 'cyan',
            color: 'black',
            text: name.padEnd(10),
            x: 1,
            y,
          },
          ...(narrow
            ? []
            : [{ color: 'yellow', text: computerKey, x: 12, y } as const]),
          { text: description, x: narrow ? 12 : 22, y },
        ] satisfies ScreenText[];
      }),
      { color: 'cyan', text: 'Any key ends the drawing.', x: 1, y: 16 },
    ],
  };
}

function createKeyButton(
  key: FunctionKey,
  description: string,
  x: number,
  y: number,
): ScreenButton {
  return {
    action: { type: key },
    height: 1,
    texts: [
      {
        background: key === 'envoi' ? 'green' : 'cyan',
        color: 'black',
        text: key.toUpperCase(),
        x: 0,
        y: 0,
      },
      { text: description, x: key.length + 1, y: 0 },
    ],
    width: key.length + 1 + description.length,
    x,
    y,
  };
}

function createKioskPage({
  grid: { columns, rows },
  posts = [],
}: PageData): ScreenPage {
  const narrow = isNarrow(columns);
  const listY = narrow ? 5 : 14;
  const fieldY = narrow ? 24 : 21;
  const cover = posts.find(({ images }) => images.length > 0);

  return {
    buttons: [
      ...subreddits.map(({ description, name }, index): ScreenButton => {
        const color = index % 2 ? 'cyan' : 'yellow';

        return {
          action: { subreddit: name, type: 'openSubreddit' },
          height: narrow ? 3 : 1,
          texts: [
            createNumber(index, color),
            {
              color: index % 2 ? 'cyan' : 'white',
              text: `${narrow ? '3615 ' : ''}${getCode(name)}`,
              x: 3,
              y: 0,
            },
            {
              color: 'green',
              text: description,
              x: narrow ? 3 : 19,
              y: narrow ? 1 : 0,
            },
          ],
          width: columns - 2,
          x: 1,
          y: listY + index * (narrow ? 3 : 1),
        };
      }),
      ...createCommands(rows - 2, columns, [
        ['envoi', 'connect'],
        ['guide', narrow ? 'help' : 'what the keys do'],
      ]),
    ],
    field: { length: CODE_MAX_LENGTH, x: narrow ? 6 : 11, y: fieldY },
    ...(cover &&
      !narrow && {
        picture: {
          ...SMALL_PICTURE,
          alt: cover.title,
          image: cover.images[0],
          x: 19,
          y: 1,
        },
      }),
    texts: [
      {
        color: 'yellow',
        isHeading: true,
        size: 'double',
        text: '3615',
        x: 1,
        y: narrow ? 1 : 2,
      },
      ...(narrow
        ? ([
            { text: 'The Reddit kiosk', x: 11, y: 1 },
            {
              background: 'magenta',
              color: 'black',
              text: '0 F a minute',
              x: 11,
              y: 2,
            },
          ] as const)
        : ([
            { text: 'The Reddit kiosk', x: 1, y: 5 },
            {
              text: 'Type the code of\na service or any\nsubreddit.',
              x: 1,
              y: 7,
            },
            {
              background: 'magenta',
              color: 'black',
              text: ' 0 F a minute ',
              x: 1,
              y: 11,
            },
          ] as const)),
      { text: narrow ? '3615' : 'Code 3615', x: 1, y: fieldY },
    ],
  };
}

function createListPage({ grid, posts = [], state }: PageData): ScreenPage {
  const { columns, rows } = grid;
  const pages = getListPages(posts, grid);
  const page = pages.findLastIndex((from) => from <= state.firstPost) + 1;
  const filters = [
    { filter: 'hot', text: ' Hot ', x: 1 },
    { filter: 'top', text: ' Top of all time ', x: 7 },
  ] as const;

  return {
    buttons: [
      ...filters.map(({ filter, text, x }): ScreenButton => ({
        action: { filter, type: 'sort' },
        height: 1,
        texts: [
          {
            ...(filter === state.filter && {
              background: 'white',
              color: 'black',
            }),
            text,
            x: 0,
            y: 0,
          },
        ],
        width: text.length,
        x,
        y: 3,
      })),
      ...createPostButtons(posts, state.firstPost, 5, rows - 8, columns),
      createKeyButton('envoi', 'open', 11, rows - 2),
      ...createNavigation(rows - 1, columns, 'more', 'kiosk'),
    ],
    field: { length: POST_NUMBER_MAX_LENGTH, x: 8, y: rows - 2 },
    texts: [
      ...createTallHeader(
        state.subreddit,
        pages.length > 0 ? `${page}/${pages.length}` : '',
        columns,
      ),
      { text: 'Number', x: 1, y: rows - 2 },
    ],
  };
}

function createNavigation(
  y: number,
  columns: number,
  next: string,
  up: string,
): ScreenButton[] {
  const commands: [FunctionKey, string][] = [
    ['retour', 'back'],
    ['suite', next],
    ['sommaire', up],
  ];

  return createCommands(
    y,
    columns,
    isNarrow(columns) ? commands.slice(1) : commands,
  );
}

function createNoise(row: number, length: number): string {
  return Array.from({ length }, (_, column) =>
    (column * 7 + row * 5) % 4
      ? NOISE[(column * 11 + row * 17 + column * column) % NOISE.length]
      : ' ',
  ).join('');
}

function createNumber(
  index: number,
  background: 'cyan' | 'yellow',
): ScreenText {
  return {
    background,
    color: 'black',
    text: String(index + 1).padStart(2),
    x: 0,
    y: 0,
  };
}

function createPostButtons(
  posts: RedditPost[],
  from: number,
  y: number,
  rows: number,
  columns: number,
): ScreenButton[] {
  const narrow = isNarrow(columns);
  const count = countFittingPosts(posts, from, columns, rows);
  const shownPosts = posts.slice(from, from + count);
  const usedRows = shownPosts.reduce(
    (sum, post) => sum + getPostHeight(post, columns),
    0,
  );
  const gap = !narrow && rows - usedRows >= count - 1 ? 1 : 0;

  return shownPosts.map((post, position) => {
    const height = getPostHeight(post, columns);
    const index = from + position;
    const lines = getTitleLines(post, columns);
    const score = formatNumber(post.score);
    const width = columns - 2;
    const button: ScreenButton = {
      action: { index, type: 'openPost' },
      height,
      texts: [
        createNumber(index, position % 2 ? 'cyan' : 'yellow'),
        {
          color: position % 2 ? 'cyan' : 'white',
          text: lines.join('\n'),
          x: 3,
          y: 0,
        },
        {
          color: 'green',
          text: narrow ? getFacts(post) : score,
          x: narrow ? 3 : width - score.length,
          y: narrow ? lines.length : lines.length - 1,
        },
      ],
      width,
      x: 1,
      y,
    };

    y += height + gap;
    return button;
  });
}

function createPostPage({
  grid: { columns, rows },
  posts = [],
  state,
}: PageData): ScreenPage {
  const post = posts.at(state.postIndex);

  if (post === undefined) {
    return { buttons: [], texts: [] };
  }
  const narrow = isNarrow(columns);
  const { images, title } = post;
  const photo = images.at(state.imageIndex ?? images.length);
  const lines = wrapText(title, columns - 2);
  const isTall = !photo && lines.length <= (images.length > 0 ? 2 : 7);
  const endY = rows - 3;
  let y = 2 + lines.length * (isTall ? 2 : 1);

  const page: ScreenPage = {
    buttons: [
      ...createCommands(rows - 2, columns, [
        ...(images.length > 0
          ? [['loupe', getNextPhotoName(images.length, state.imageIndex)]]
          : []),
        ['envoi', 'comments'],
      ] as [FunctionKey, string][]),
      ...createNavigation(rows - 1, columns, 'next', 'list'),
    ],
    texts: [
      createThinHeader(
        state.subreddit,
        `${state.postIndex + 1}/${posts.length}`,
        columns,
      ),
      {
        color: 'yellow',
        isHeading: true,
        size: isTall ? 'tall' : undefined,
        text: lines.join('\n'),
        x: 1,
        y: 2,
      },
    ],
  };

  if (photo) {
    page.photo = { alt: title, height: rows - 2 - y, url: photo.photoUrl, y };
    return page;
  }
  if (endY - y > SMALL_PICTURE.rows) {
    y++;
  }

  const size = [LARGE_PICTURE, SMALL_PICTURE].find(
    (pictureSize) => images.length > 0 && pictureSize.rows <= endY - y,
  );
  const hasFactsBeside = size && (!narrow || size === SMALL_PICTURE);

  if (size) {
    page.picture = { ...size, alt: title, image: images[0], x: 1, y };
  }
  if (size && hasFactsBeside) {
    page.texts.push(
      ...createSideFacts(post, size.columns + 2, y, {
        columns: columns - size.columns - 3,
        rows: size.rows,
      }),
    );
  }
  y += size ? size.rows + 1 : 0;

  if (!hasFactsBeside) {
    const facts: ScreenText[] = [
      { color: 'green', text: getFacts(post), x: 1, y },
      { text: getOrigin(post, columns - 2), x: 1, y: y + 1 },
    ];

    page.texts.push(...facts.filter((text) => text.y < rows - 2));
    y += 3;
  }
  if (post.text !== '' && endY - y > 0) {
    const textLines = wrapText(post.text, columns - 2);
    const shownLines = textLines.slice(0, endY - y);

    if (shownLines.length < textLines.length) {
      const lastLine = shownLines[shownLines.length - 1];

      shownLines[shownLines.length - 1] =
        `${lastLine.slice(0, columns - 5)}...`;
    }
    page.texts.push({ text: shownLines.join('\n'), x: 1, y });
    y += shownLines.length + 1;
  }

  const nextPost = posts.at(state.postIndex + 1);

  if (nextPost && endY - y > getPostHeight(nextPost, columns)) {
    page.texts.push({
      background: 'magenta',
      color: 'black',
      text: ' Then ',
      x: 1,
      y,
    });
    page.buttons.unshift(
      ...createPostButtons(
        posts,
        state.postIndex + 1,
        y + 1,
        endY - y - 1,
        columns,
      ),
    );
  }
  return page;
}

/** Score, comments, author and date, in the column beside the picture. */
function createSideFacts(
  { author, numComments, score, since }: RedditPost,
  x: number,
  y: number,
  { columns, rows }: Grid,
): ScreenText[] {
  const lines: Pick<ScreenText, 'color' | 'text'>[] = [
    { color: 'green', text: formatNumber(score) },
    { text: score === 1 ? 'point' : 'points' },
    { text: '' },
    { color: 'cyan', text: formatNumber(numComments) },
    { text: numComments === 1 ? 'comment' : 'comments' },
    { text: '' },
    ...wrapText(since, columns).map((text) => ({ text })),
    { text: '' },
    ...wrapText(author, columns).map((text) => ({ text })),
  ];

  return lines
    .map((line, index) => ({ ...line, x, y: y + index }))
    .slice(0, rows)
    .filter(({ text }) => text !== '');
}

/** Name of the subreddit and page, twice as high as the text. */
function createTallHeader(
  subreddit: string,
  pageNumber: string,
  columns: number,
): ScreenText[] {
  const code = getCode(subreddit);
  const hasRoom = code.length + pageNumber.length + 8 <= columns;

  return [
    {
      background: 'blue',
      color: 'yellow',
      isHeading: true,
      size: 'tall',
      text: ` ${hasRoom ? '3615 ' : ''}${code}`,
      width: columns,
      x: 0,
      y: 1,
    },
    {
      size: 'tall',
      text: pageNumber,
      x: columns - pageNumber.length - 1,
      y: 1,
    },
  ];
}

function createThinHeader(
  subreddit: string,
  pageNumber: string,
  columns: number,
): ScreenText {
  return {
    background: 'blue',
    text: `${` 3615 ${getCode(subreddit)}`.padEnd(columns - pageNumber.length - 1)}${pageNumber} `,
    x: 0,
    y: 1,
  };
}

function getFacts({ numComments, score }: RedditPost): string {
  return [
    `${formatNumber(score)} point${score === 1 ? '' : 's'}`,
    `${formatNumber(numComments)} comment${numComments === 1 ? '' : 's'}`,
  ].join(', ');
}

/** What the magnifier shows next, the page coming back after the last photo. */
function getNextPhotoName(count: number, imageIndex = -1): string {
  if (imageIndex === count - 1) {
    return 'page';
  }
  return count > 1 ? `${imageIndex + 2}/${count}` : 'photo';
}

function getOrigin({ author, since }: RedditPost, width: number): string {
  return toScreenText(`${since}, ${author}`).slice(0, width);
}

function getStatus(state: TerminalState, { comments, posts }: TerminalData) {
  const isLoading =
    (state.page === 'comments' && !comments) ||
    (['list', 'post'].includes(state.page) && !posts);
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');

  return isLoading
    ? `Dialling 3615 ${getCode(state.subreddit)}`
    : `${pad(now.getDate())}/${pad(now.getMonth() + 1)} at ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}
