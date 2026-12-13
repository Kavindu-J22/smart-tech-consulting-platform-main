import "server-only";

export async function providerJson(
  url: string | URL,
  init?: RequestInit,
  retry = false,
): Promise<unknown> {
  for (let attempt = 0; attempt < (retry ? 2 : 1); attempt++) {
    try {
      const response = await fetch(url, {
        ...init,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(4500),
      });
      if (response.ok) return await response.json();
      if (response.status !== 429 && response.status < 500) break;
    } catch {
      if (!retry) break;
    }
    if (retry && attempt === 0)
      await new Promise((done) => setTimeout(done, 150 + Math.random() * 200));
  }
  return undefined;
}
