import { cookies } from "next/headers";
import Board from "./Board";
import Gate from "./Gate";
import { ACCESS_COOKIE, requestHasAccess } from "@/lib/access";

export const dynamic = "force-dynamic";

export default async function Home() {
  const jar = await cookies();
  if (!requestHasAccess(jar.get(ACCESS_COOKIE)?.value)) {
    return <Gate />;
  }
  return <Board />;
}
