import express from 'express';
import fs from 'node:fs/promises';
import { type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

describe('getDataset', () => {
  let port: number;
  let root: string;
  let server: Server;

  beforeAll(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'dicom-'));
    const datasetsPath = path.join(root, 'datasets');

    await fs.mkdir(datasetsPath);
    await fs.writeFile(path.join(root, 'secret'), 'secret');
    await fs.writeFile(path.join(datasetsPath, 'scan.dcm'), 'scan');
    await fs.writeFile(path.join(datasetsPath, 'series.tar'), 'series');
    await fs.writeFile(
      path.join(datasetsPath, 'series.tar.gz'),
      gzipSync('series'),
    );
    vi.doMock('./constants', () => ({
      DATASETS_PATH: datasetsPath,
      MAX_AGE: 1,
    }));

    const { getDataset } = await import('./getDataset');
    const app = express().get('/dataset/:dataset', getDataset);

    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    ({ port } = server.address() as AddressInfo);
  });

  afterAll(async () => {
    server.close();
    vi.doUnmock('./constants');
    await fs.rm(root, { recursive: true });
  });

  const request = async (dataset: string) =>
    fetch(`http://localhost:${port}/dataset/${dataset}`);

  it('sends a dataset', async () => {
    const response = await request('scan.dcm');

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe('scan');
  });

  it('sends the compressed copy when there is one', async () => {
    const response = await request('series.tar');

    expect(response.headers.get('Content-Encoding')).toBe('gzip');
    expect(response.headers.get('Content-Length-Uncompressed')).toBe('6');
    await expect(response.text()).resolves.toBe('series');
  });

  it.each([
    '..%2Fsecret',
    '..%2Fdatasets%2Fscan.dcm',
    '%2E%2E%5Csecret',
    '..',
    'scan.dcm%00',
    'unknown',
  ])('refuses %s', async (dataset) => {
    const response = await request(dataset);

    expect(response.status).toBe(404);
    await expect(response.text()).resolves.not.toContain('secret');
  });
});
