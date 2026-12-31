import { getBoard } from "@/lib/board";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const board = await getBoard();
  return Response.json(board, {
    headers: { "cache-control": "no-store" },
  });
}
