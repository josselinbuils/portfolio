import { type RedditComment } from '../interfaces/RedditComment';
import { type RedditFilter } from '../interfaces/RedditFilter';
import { type RedditPost } from '../interfaces/RedditPost';

export type FunctionKey =
  | 'annulation'
  | 'connexion'
  | 'correction'
  | 'envoi'
  | 'guide'
  | 'loupe'
  | 'repetition'
  | 'retour'
  | 'sommaire'
  | 'suite';

export type Grid = { columns: number; rows: number };

export type PageName = 'comments' | 'guide' | 'kiosk' | 'list' | 'post';

export type TerminalAction =
  | { character: string; type: 'type' }
  | { filter: RedditFilter; type: 'sort' }
  | { index: number; type: 'openPost' }
  | { subreddit: string; type: 'openSubreddit' }
  | { type: 'endDrawing' }
  | { type: FunctionKey };

export type TerminalData = {
  comments?: RedditComment[];
  error?: 'missing' | 'unavailable';
  posts?: RedditPost[];
};

export type TerminalState = {
  commentsPage: number;
  /** Changes with every page drawn. */
  drawCount: number;
  entry: string;
  filter: RedditFilter;
  /** Index of the first post of the list page. */
  firstPost: number;
  /** Page the guide goes back to. */
  guideOrigin: PageName;
  /** Photo shown instead of the page of the post. */
  imageIndex?: number;
  isDrawing: boolean;
  message: string;
  page: PageName;
  postIndex: number;
  subreddit: string;
};
