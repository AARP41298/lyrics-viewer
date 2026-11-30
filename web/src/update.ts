// Checks GitHub for a release newer than the installed app.

const LATEST_RELEASE = 'https://api.github.com/repos/AARP41298/ytm-lyrics-android/releases/latest';

export type Update = { version: string; url: string };

/** "v1.2.10" -> [1, 2, 10]; anything after a "-" (e.g. "-beta") is ignored. */
const parts = (v: string) =>
  v.trim().replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0);

export const isNewer = (latest: string, current: string) => {
  const a = parts(latest);
  const b = parts(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d > 0;
  }
  return false;
};

/** The newer release, or null when up to date, offline or rate-limited. */
export async function checkForUpdate(currentVersion: string): Promise<Update | null> {
  try {
    const res = await fetch(LATEST_RELEASE, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) return null;
    const rel = (await res.json()) as { tag_name?: string; html_url?: string; draft?: boolean; prerelease?: boolean };
    if (!rel.tag_name || !rel.html_url || rel.draft || rel.prerelease) return null;
    return isNewer(rel.tag_name, currentVersion) ? { version: rel.tag_name.replace(/^v/i, ''), url: rel.html_url } : null;
  } catch {
    return null;
  }
}
