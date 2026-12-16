function safeRelativePath(value: string | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  return value;
}

export function resolveSignInCallback(
  rawCallback: string | undefined,
  referer: string | null,
  requestOrigin: string,
): string {
  const explicit = safeRelativePath(rawCallback);
  if (explicit) return explicit;

  if (referer) {
    try {
      const source = new URL(referer);
      if (source.origin === new URL(requestOrigin).origin) {
        return safeRelativePath(`${source.pathname}${source.search}${source.hash}`) ?? "/dashboard";
      }
    } catch {
      // Invalid deployment host or Referer URLs fall through to the normal home surface.
    }
  }
  return "/dashboard";
}
