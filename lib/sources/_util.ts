const DEFAULT_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`[timeout] ${label} after ${ms}ms`)), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

export function warn(source: string, reason: string, extra?: unknown): void {
  const payload = extra === undefined ? "" : ` ${JSON.stringify(extra)}`;
  console.warn(`[trending:${source}] ${reason}${payload}`);
}

export async function safeFetch(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
  label = url,
): Promise<Response> {
  const { timeoutMs = 8000, headers, ...rest } = init;
  const finalHeaders = {
    "User-Agent": DEFAULT_UA,
    Accept: "application/json, text/html, */*",
    ...(headers ?? {}),
  };
  const res = await withTimeout(fetch(url, { ...rest, headers: finalHeaders }), timeoutMs, label);
  if (!res.ok) {
    throw new Error(`[${label}] HTTP ${res.status} ${res.statusText}`);
  }
  return res;
}

export function isoNow(): string {
  return new Date().toISOString();
}
