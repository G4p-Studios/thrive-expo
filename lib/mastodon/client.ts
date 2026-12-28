import { Platform } from 'react-native';
import { getAccessToken, getInstanceUrl } from './storage';

export class MastodonAPIError extends Error {
  constructor(
    public status: number,
    public statusText: string,
    public body: string,
    /** Seconds until the rate limit resets, when the server said so. */
    public retryAfterSeconds?: number
  ) {
    super(MastodonAPIError.describe(status, statusText, body, retryAfterSeconds));
    this.name = 'MastodonAPIError';
  }

  /**
   * A message worth putting in front of someone.
   *
   * Mastodon returns a JSON body with an `error` field explaining what went
   * wrong; surfacing "Mastodon API error: 422" instead of "Validation failed"
   * helps nobody.
   */
  private static describe(
    status: number,
    statusText: string,
    body: string,
    retryAfterSeconds?: number
  ): string {
    if (status === 429) {
      return retryAfterSeconds
        ? `Too many requests. Try again in ${Math.ceil(retryAfterSeconds / 60)} minute${
            retryAfterSeconds > 60 ? 's' : ''
          }.`
        : 'Too many requests. Wait a moment and try again.';
    }

    try {
      const parsed = JSON.parse(body);
      if (typeof parsed?.error === 'string' && parsed.error.trim()) {
        return parsed.error;
      }
      // Newer endpoints put the message one level down, beside per-field details.
      if (typeof parsed?.error?.error === 'string' && parsed.error.error.trim()) {
        return parsed.error.error;
      }
    } catch {
      // Not JSON; fall through.
    }

    return `Mastodon API error: ${status} ${statusText}`;
  }

  /** Whether waiting and retrying could plausibly succeed. */
  get isRateLimited(): boolean {
    return this.status === 429;
  }
}

export class NotAuthenticatedError extends Error {
  constructor() {
    super('Not authenticated. Please connect your Mastodon account.');
    this.name = 'NotAuthenticatedError';
  }
}

/**
 * Query parameters. A list is sent as `key[]=a&key[]=b`.
 *
 * Never number the entries (`key[0]=a`): Mastodon reads that as an object, not
 * a list, and answers with a 500 or quietly ignores it.
 */
export type QueryParams = Record<string, string | string[] | undefined>;

interface FetchOptions extends Omit<RequestInit, 'body'> {
  body?: Record<string, unknown>;
  params?: QueryParams;
}

/**
 * Make an authenticated request to the Mastodon API
 * Automatically retrieves instance URL and access token from storage
 */
export async function authenticatedFetch<T>(
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const [instanceUrl, accessToken] = await Promise.all([
    getInstanceUrl(),
    getAccessToken(),
  ]);

  if (!instanceUrl || !accessToken) {
    throw new NotAuthenticatedError();
  }

  return mastodonFetch<T>(instanceUrl, endpoint, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...options.headers,
    },
  });
}

/**
 * Query parameters pulled out of a `Link` header, ready to send back.
 */
export type PageCursor = Record<string, string>;

export interface PaginatedResult<T> {
  items: T;
  /** Cursor for the next (older) page, or null at the end of the collection. */
  next: PageCursor | null;
  /** Cursor for the previous (newer) page. */
  prev: PageCursor | null;
}

/**
 * Parse a `Link` header into next/prev cursors.
 *
 * Some collections — blocks and mutes especially — paginate on internal ids
 * that never appear in the response body, so the last item's `id` is the wrong
 * cursor and the `Link` header is the only correct way to page through them.
 */
export function parseLinkHeader(header: string | null | undefined): {
  next: PageCursor | null;
  prev: PageCursor | null;
} {
  const result: { next: PageCursor | null; prev: PageCursor | null } = { next: null, prev: null };
  if (!header) return result;

  // Matching entries directly avoids splitting on commas that may appear inside a URL.
  const entryPattern = /<([^>]+)>\s*;\s*rel\s*=\s*"?([^",;\s]+)"?/g;

  for (const match of header.matchAll(entryPattern)) {
    const [, url, rel] = match;
    if (rel !== 'next' && rel !== 'prev') continue;

    const queryStart = url.indexOf('?');
    if (queryStart === -1) continue;

    const params: PageCursor = {};
    for (const pair of url.slice(queryStart + 1).split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const key = decodeURIComponent(eq === -1 ? pair : pair.slice(0, eq));
      // A cursor holds one value per key, so it can't carry a list. Callers send
      // their own filters with every page anyway.
      if (key.endsWith('[]')) continue;
      params[key] = eq === -1 ? '' : decodeURIComponent(pair.slice(eq + 1));
    }

    if (Object.keys(params).length > 0) result[rel] = params;
  }

  return result;
}

/**
 * Authenticated GET that also returns the pagination cursors from `Link`.
 */
export async function getPaginated<T>(
  endpoint: string,
  params?: QueryParams
): Promise<PaginatedResult<T>> {
  const [instanceUrl, accessToken] = await Promise.all([
    getInstanceUrl(),
    getAccessToken(),
  ]);

  if (!instanceUrl || !accessToken) {
    throw new NotAuthenticatedError();
  }

  const { data, headers } = await mastodonFetchRaw<T>(instanceUrl, endpoint, {
    method: 'GET',
    params,
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  const { next, prev } = parseLinkHeader(headers.get('link'));
  return { items: data, next, prev };
}

/**
 * Make a request to a specific Mastodon instance
 * Used for OAuth and public endpoints
 */
export async function mastodonFetch<T>(
  instanceUrl: string,
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const { data } = await mastodonFetchRaw<T>(instanceUrl, endpoint, options);
  return data;
}

/**
 * As `mastodonFetch`, but exposes the response headers for callers that need
 * `Link` pagination.
 */
export async function mastodonFetchRaw<T>(
  instanceUrl: string,
  endpoint: string,
  options: FetchOptions = {}
): Promise<{ data: T; headers: Headers }> {
  const { body, params, ...fetchOptions } = options;

  // Build URL with query params
  let url = `${instanceUrl}${endpoint}`;
  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (Array.isArray(value)) {
        for (const entry of value) searchParams.append(`${key}[]`, entry);
      } else if (value !== undefined) {
        searchParams.append(key, value);
      }
    }
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }

  const method = fetchOptions.method || 'GET';
  console.log(`[Mastodon] ${method} ${endpoint}`);

  const headers: Record<string, string> = {
    // Only describe a body that exists. Sending this on a GET is harmless
    // against Mastodon but is a lie about the request.
    ...(body ? { 'Content-Type': 'application/json' } : {}),
    ...(fetchOptions.headers as Record<string, string>),
  };

  const response = await fetch(url, {
    ...fetchOptions,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const text = await response.text();
    console.error(`[Mastodon] ${response.status} ${endpoint}:`, text);

    // Mastodon reports rate limits with X-RateLimit-Reset (an ISO timestamp)
    // and the standard Retry-After. Passing that through lets callers say when
    // to come back rather than just failing.
    let retryAfterSeconds: number | undefined;
    if (response.status === 429) {
      const retryAfter = response.headers.get('retry-after');
      const reset = response.headers.get('x-ratelimit-reset');

      if (retryAfter && Number.isFinite(Number(retryAfter))) {
        retryAfterSeconds = Number(retryAfter);
      } else if (reset) {
        const resetAt = new Date(reset).getTime();
        if (Number.isFinite(resetAt)) {
          retryAfterSeconds = Math.max(0, Math.round((resetAt - Date.now()) / 1000));
        }
      }
    }

    throw new MastodonAPIError(response.status, response.statusText, text, retryAfterSeconds);
  }

  // Handle empty responses (204 No Content)
  if (response.status === 204) {
    return { data: {} as T, headers: response.headers };
  }

  // Some deletions answer 200 with nothing in it, which isn't valid JSON.
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  console.log(`[Mastodon] ${endpoint} OK`);
  return { data, headers: response.headers };
}

/**
 * Make an authenticated GET request
 */
export async function get<T>(
  endpoint: string,
  params?: QueryParams
): Promise<T> {
  return authenticatedFetch<T>(endpoint, { method: 'GET', params });
}

/**
 * Make an authenticated POST request
 */
export async function post<T>(
  endpoint: string,
  body?: Record<string, unknown>,
  headers?: Record<string, string>
): Promise<T> {
  return authenticatedFetch<T>(endpoint, { method: 'POST', body, headers });
}

/**
 * Make an authenticated DELETE request
 */
export async function del<T>(endpoint: string, params?: QueryParams): Promise<T> {
  return authenticatedFetch<T>(endpoint, { method: 'DELETE', params });
}

/**
 * Make an authenticated PATCH request
 */
export async function patch<T>(
  endpoint: string,
  body?: Record<string, unknown>
): Promise<T> {
  return authenticatedFetch<T>(endpoint, { method: 'PATCH', body });
}

/**
 * Make an authenticated PUT request
 */
export async function put<T>(
  endpoint: string,
  body?: Record<string, unknown>
): Promise<T> {
  return authenticatedFetch<T>(endpoint, { method: 'PUT', body });
}

/** A file on this device, to send to the server. */
export interface UploadFile {
  uri: string;
  mimeType: string;
}

/**
 * Send a form with files in it.
 *
 * This goes through XMLHttpRequest because the `fetch` that Expo provides can't
 * send a file by its address: it fails with "Unsupported FormDataPart
 * implementation". React Native's own uploader can, and reads the file natively,
 * so a long video never has to be copied into JavaScript.
 */
export async function sendForm<T>(
  method: 'POST' | 'PATCH',
  endpoint: string,
  fields: Record<string, string | undefined>,
  files: Record<string, UploadFile | undefined>
): Promise<T> {
  const [instanceUrl, accessToken] = await Promise.all([getInstanceUrl(), getAccessToken()]);

  if (!instanceUrl || !accessToken) {
    throw new NotAuthenticatedError();
  }

  const form = new FormData();
  for (const [name, file] of Object.entries(files)) {
    if (!file) continue;
    const filename = file.uri.split('/').pop() || 'upload';
    if (Platform.OS === 'web') {
      const blob = await (await fetch(file.uri)).blob();
      form.append(name, blob, filename);
    } else {
      form.append(name, { uri: file.uri, type: file.mimeType, name: filename } as any);
    }
  }
  for (const [name, value] of Object.entries(fields)) {
    if (value !== undefined) form.append(name, value);
  }

  console.log(`[Mastodon] ${method} (form) ${endpoint}`);

  return new Promise<T>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(method, `${instanceUrl}${endpoint}`);
    // No Content-Type: it needs a boundary that only the uploader knows.
    request.setRequestHeader('Authorization', `Bearer ${accessToken}`);

    request.onload = () => {
      const { status, statusText, responseText } = request;
      if (status < 200 || status >= 300) {
        console.error(`[Mastodon] ${status} ${endpoint}:`, responseText);
        reject(new MastodonAPIError(status, statusText, responseText));
        return;
      }
      try {
        resolve(responseText ? JSON.parse(responseText) : ({} as T));
      } catch {
        reject(new Error('The server sent back something Thrive could not read.'));
      }
    };
    request.onerror = () =>
      reject(new Error('The file could not be sent. Check your connection and try again.'));

    request.send(form);
  });
}
