// Fetches class timetables. u:find's terms allow temporary caching only, so
// sessions are never stored: each feed is cached in memory for about an hour.
import { cacheLife, cacheTag } from "next/cache";
import { parseIcs, type FeedEvent } from "./ics";

const MAX_BYTES = 3_000_000;

export class FeedError extends Error {
  constructor(
    readonly reason: "not-found" | "not-calendar" | "failed",
    message: string,
  ) {
    super(message);
  }
}

export function feedTag(url: string): string {
  return `feed:${url}`;
}

async function download(url: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { accept: "text/calendar" },
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new FeedError("failed", "The calendar did not answer");
  }
  // u:find answers an unknown course number with 500.
  if (!res.ok) throw new FeedError(res.status === 404 || res.status === 500 ? "not-found" : "failed", `HTTP ${res.status}`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new FeedError("failed", "The calendar is too large");
  if (!text.includes("BEGIN:VCALENDAR")) throw new FeedError("not-calendar", "Not an iCalendar file");
  return text;
}

/** Every session in a feed, fetched now. */
export async function loadFeed(url: string): Promise<FeedEvent[]> {
  try {
    return parseIcs(await download(url));
  } catch (error) {
    // u:find serves the same feeds from a second mirror.
    if (url.startsWith("https://m1-ufind.univie.ac.at/") && error instanceof FeedError && error.reason === "failed") {
      return parseIcs(await download(url.replace("://m1-", "://m2-")));
    }
    throw error;
  }
}

/** `loadFeed`, cached for about an hour. Errors are not cached, so a failed fetch is retried on the next load. */
export async function fetchFeed(url: string): Promise<FeedEvent[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(feedTag(url));
  return loadFeed(url);
}
