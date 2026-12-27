import { type Music } from '../../interfaces/Music';
import { formatDuration } from '../../utils/formatDuration';
import { type JamendoTrack } from '../interfaces/JamendoTrack';

const JAMENDO_BITRATES: Record<string, number> = {
  mp31: 96,
  // On average, its bitrate is variable
  mp32: 200,
  mp33: 320,
};

export function formatTracks(tracks: JamendoTrack[]): Music[] {
  return tracks.map((track) => ({
    artistName: unescapeAmpersands(track.artist_name),
    audio: track.audio,
    bitrateKbps: parseBitrateKbps(track.audio),
    duration: formatDuration(track.duration),
    id: track.id,
    image: track.image,
    name: unescapeAmpersands(track.name),
    waveform: JSON.parse(track.waveform || '{"peaks":[]}') as Music['waveform'],
  }));
}

function parseBitrateKbps(audioUrl: string): number | undefined {
  const match = audioUrl.match(/format=(mp3\d+)/);
  return match ? JAMENDO_BITRATES[match[1]] : undefined;
}

// Jamendo escapes them for HTML
function unescapeAmpersands(text: string): string {
  return text.replaceAll('&amp;', '&');
}
