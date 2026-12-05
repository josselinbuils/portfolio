import http, { type ClientRequest, type IncomingMessage } from 'node:http';
import https from 'node:https';
import { URL } from 'node:url';

const protocolClientMap: Record<string, HTTPClient> = {
  'http:': http,
  'https:': https,
};

export const httpClient = { get };

type HTTPClient = {
  get: (url: string, callback: (res: IncomingMessage) => void) => ClientRequest;
};

async function get(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const { protocol } = new URL(url);
    const client = protocolClientMap[protocol] as HTTPClient | undefined;

    if (client === undefined) {
      throw new Error(`No client available for protocol '${protocol}'`);
    }

    client
      .get(url, (res) => {
        const contentType = res.headers['content-type'] ?? '';
        let rawData = '';

        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          rawData += chunk;
        });

        res.on('end', () => {
          if (contentType.startsWith('application/json')) {
            resolve(JSON.parse(rawData));
          } else {
            resolve(rawData);
          }
        });
      })
      .on('error', reject);
  });
}
