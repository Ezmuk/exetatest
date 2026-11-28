export const ALLOWED_ORIGINS = [
  'https://exetatest.expo.app',
  'https://exetatest.vercel.app',
  'http://localhost:8081',
];

export function getAllowedOrigins(
  frontendUrl?: string,
  webUrl?: string,
): string[] {
  const origins = new Set(ALLOWED_ORIGINS);

  for (const url of [frontendUrl, webUrl]) {
    if (url) {
      origins.add(new URL(url).origin);
    }
  }

  return [...origins];
}
