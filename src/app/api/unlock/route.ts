import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  ACCESS_MAX_AGE,
  accessCookieValue,
  boardCode,
  codesMatch,
  isPublishedApp,
  localPreviewOpen,
  sameOriginRequest,
} from "@/lib/access";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOriginRequest(request)) {
    return Response.json({ ok: false }, { status: 403 });
  }

  if (localPreviewOpen()) {
    return Response.json({ ok: true });
  }

  const expected = boardCode();
  if (!expected) {
    return Response.json({ ok: false }, { status: isPublishedApp() ? 503 : 401 });
  }

  let given = "";
  try {
    const body = (await request.json()) as { code?: unknown };
    given = typeof body.code === "string" ? body.code.trim() : "";
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  if (!given || !codesMatch(given, expected)) {
    return Response.json({ ok: false }, { status: 401 });
  }

  const jar = await cookies();
  jar.set(ACCESS_COOKIE, accessCookieValue(expected), {
    httpOnly: true,
    secure: isPublishedApp() || process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_MAX_AGE,
  });

  return Response.json({ ok: true });
}
