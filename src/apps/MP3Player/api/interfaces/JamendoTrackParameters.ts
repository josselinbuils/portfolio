import { type JamendoBoost } from './JamendoBoost';
import { type JamendoOrder } from './JamendoOrder';

export type JamendoTrackParameters = {
  /** 96 kbps for mp31, the default one. */
  audioformat?: 'flac' | 'mp31' | 'mp32' | 'ogg';
  boost?: JamendoBoost;
  client_id: string;
  format?: 'json' | 'jsonpretty' | 'xml';
  imagesize:
    | 25
    | 35
    | 50
    | 55
    | 60
    | 65
    | 70
    | 75
    | 85
    | 100
    | 130
    | 150
    | 200
    | 300
    | 400
    | 500
    | 600;
  limit?: string;
  order?: JamendoOrder;
  search?: string;
  tags?: string;
  type?: 'albumtrack' | 'single' | 'single albumtrack';
};
