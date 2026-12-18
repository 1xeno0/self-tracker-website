import { cookies } from "next/headers";
import { connection } from "next/server";
import { TZ_COOKIE, todayIn } from "./dates";

/** Today in the visitor's time zone, which the browser writes to the tz cookie. */
export async function getToday(): Promise<string> {
  await connection();
  return todayIn((await cookies()).get(TZ_COOKIE)?.value);
}
