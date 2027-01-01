export type RequestOptions = {
  body?: unknown;
  method?: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT';
  signal?: AbortSignal;
};

export class RequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'RequestError';
    this.status = status;
  }
}

/** Fails with the message of the server. */
export async function request(
  url: string,
  { body, method = 'GET', signal }: RequestOptions = {},
): Promise<Response> {
  const isFile = body instanceof Blob;
  const response = await fetch(url, {
    ...(body !== undefined && {
      body: isFile ? body : JSON.stringify(body),
      headers: {
        'Content-Type': isFile
          ? 'application/octet-stream'
          : 'application/json',
      },
    }),
    method,
    signal,
  });

  if (!response.ok) {
    throw new RequestError(response.status, await getMessage(response));
  }
  return response;
}

async function getMessage(response: Response): Promise<string> {
  try {
    const { error } = (await response.json()) as { error: string };
    return error;
  } catch {
    return `The server answered with an error (${response.status})`;
  }
}
