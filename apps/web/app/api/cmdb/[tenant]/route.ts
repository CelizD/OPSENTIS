import { NextRequest } from "next/server";

async function forward(
  req: NextRequest,
  context: { params: Promise<{ tenant: string }> },
) {
  const { tenant } = await context.params;
  if (req.headers.has("authorization"))
    return new Response(null, { status: 403 });
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      tenant,
    )
  )
    return new Response(null, { status: 400 });
  const base = process.env.CMDB_API_INTERNAL_URL;
  if (!base) return new Response(null, { status: 503 });
  const origin = req.headers.get("origin");
  if (
    req.method === "POST" &&
    (!origin || origin !== process.env.CMDB_PUBLIC_ORIGIN)
  )
    return new Response(null, { status: 403 });
  const headers = new Headers();
  headers.set("cookie", req.headers.get("cookie") ?? "");
  if (origin) headers.set("origin", origin);
  if (req.method === "POST") headers.set("content-type", "application/json");
  try {
    const upstream = await fetch(
      new URL(
        "/api/v1/organizations/" + tenant + "/cmdb" + req.nextUrl.search,
        base,
      ),
      {
        method: req.method,
        headers,
        body: req.method === "POST" ? await req.text() : undefined,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      },
    );
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
export const GET = forward;
export const POST = forward;
