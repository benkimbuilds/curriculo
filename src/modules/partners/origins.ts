function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host === "::1" ||
    host.endsWith(".localhost")
  );
}

export function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (isLocalHostname(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function parseOriginList(values: readonly string[]): string[] {
  const origins = values
    .map((value) => normalizeOrigin(value.trim()))
    .filter((value): value is string => Boolean(value));
  return [...new Set(origins)];
}

export function isUrlAllowedForOrigins(url: string, allowedOrigins: readonly string[]): boolean {
  const origin = normalizeOrigin(url);
  if (!origin) return false;
  return allowedOrigins.includes(origin);
}

export function resolveEmbedTargetOrigin(
  iframeUrl: string | null | undefined,
  allowedOrigins: readonly string[],
): string | null {
  if (!iframeUrl) return allowedOrigins[0] ?? null;
  const origin = normalizeOrigin(iframeUrl);
  if (!origin) return null;
  if (!allowedOrigins.includes(origin)) return null;
  return origin;
}

/** Solo HTTPS público. Localhost no aplica: los partners se cargan en iquiti.mx. */
export function assertHttpsEmbedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    if (isLocalHostname(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}
