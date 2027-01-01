import { cookies } from "next/headers";
import { ACCESS_COOKIE, requestHasAccess } from "@/lib/access";
import { getBoard } from "@/lib/board";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const jar = await cookies();
  if (!requestHasAccess(jar.get(ACCESS_COOKIE)?.value)) {
    return Response.json({ error: "locked" }, { status: 401, headers: { "cache-control": "no-store" } });
  }

  const board = await getBoard();
  return Response.json(board, {
    headers: { "cache-control": "no-store" },
  });
}
