import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { HTTP_UNAVAILABLE } from '@/platform/api/constants';
import { HttpError } from '@/platform/api/HttpError';
import { createQueue } from '@/platform/api/utils/createQueue';

import { type LogAnswer, type LogRecord } from '../interfaces';
import { parseEvent, parseMessage } from './parseLine';

const DAY_COUNT = 30;
const EVENTS_FILE = 'events.log';
const LINE_FEED = 10;
/** The charger sends a heartbeat every minute. */
const SILENCE_MIN_MS = 3 * 60 * 1000;
/** Of the days of the relay, as the server can be in another one. */
const TIME_ZONE = 'Europe/Paris';

/**
 * Records of the last days, read from the files of the relay (github.com/josselinbuils/ocpp-relay). They only grow, so
 * only what was added since the last time is read.
 */
export class ChargerLog {
  private day?: string;
  private readonly enqueue = createQueue();
  private readonly heartbeatIds = new Set<unknown>();
  private id = '';
  private lastMessageTime?: number;
  private readonly offsets = new Map<string, number>();
  private records: LogRecord[] = [];

  /** Gives the records after the ones that the client has, or all of them if they are not from the same reading. */
  async read(id: unknown, after: number): Promise<LogAnswer> {
    return this.enqueue(async () => {
      await this.update();

      return {
        id: this.id,
        lastMessageTime: this.lastMessageTime,
        now: Date.now(),
        records: this.records.slice(
          id === this.id && Number.isInteger(after) && after >= 0 ? after : 0,
        ),
      };
    });
  }

  private addMessage(line: string): void {
    const record = parseMessage(line);

    if (!record) {
      return;
    }
    const { from, message = [], time } = record;
    const [type, messageId, action] = message;

    if (from === 'charger') {
      const silenceMs = time - (this.lastMessageTime ?? time);

      if (silenceMs > SILENCE_MIN_MS) {
        this.records.push({ from: 'relay', silenceMs, time });
      }
      this.lastMessageTime = time;

      // One every minute would hide the rest
      if (type === 2 && action === 'Heartbeat') {
        this.heartbeatIds.add(messageId);
        return;
      }
    } else if (type !== 2 && this.heartbeatIds.delete(messageId)) {
      return;
    }
    this.records.push(record);
  }

  private async readNewLines(
    directory: string,
    file: string,
  ): Promise<string[]> {
    const offset = this.offsets.get(file) ?? 0;
    const handle = await fs.open(path.join(directory, file));

    try {
      const { size } = await handle.stat();

      if (size <= offset) {
        return [];
      }
      const { buffer, bytesRead } = await handle.read({
        buffer: Buffer.alloc(size - offset),
        position: offset,
      });
      // The relay may be writing the last line
      const end = buffer.subarray(0, bytesRead).lastIndexOf(LINE_FEED) + 1;

      this.offsets.set(file, offset + end);
      return buffer.toString('utf8', 0, end).split('\n').filter(Boolean);
    } finally {
      await handle.close();
    }
  }

  /** Starts again each day, to forget the oldest one. */
  private reset(day: string): void {
    this.day = day;
    this.heartbeatIds.clear();
    this.id = randomUUID();
    this.lastMessageTime = undefined;
    this.offsets.clear();
    this.records = [];
  }

  private async update(): Promise<void> {
    const today = Temporal.Now.plainDateISO(TIME_ZONE);

    if (this.day !== today.toString()) {
      this.reset(today.toString());
    }
    const firstDay = today.subtract({ days: DAY_COUNT });
    const firstFile = `messages-${firstDay.toString()}.jsonl`;
    const firstTime = firstDay.toZonedDateTime(TIME_ZONE).epochMilliseconds;
    const directory = path.join(process.cwd(), 'data', 'Charger');
    const files = await listFiles(directory);

    for (const file of files.sort()) {
      if (/^messages-.+\.jsonl$/.test(file) && file >= firstFile) {
        for (const line of await this.readNewLines(directory, file)) {
          this.addMessage(line);
        }
      }
    }

    if (files.includes(EVENTS_FILE)) {
      for (const line of await this.readNewLines(directory, EVENTS_FILE)) {
        const record = parseEvent(line, TIME_ZONE);

        if (record && record.time >= firstTime) {
          this.records.push(record);
        }
      }
    }
  }
}

async function listFiles(directory: string): Promise<string[]> {
  try {
    return await fs.readdir(directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
    throw new HttpError(
      HTTP_UNAVAILABLE,
      'The logs of the relay are not on this server',
    );
  }
}
