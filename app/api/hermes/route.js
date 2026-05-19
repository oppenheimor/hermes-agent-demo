export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_HERMES_BASE_URL = "http://127.0.0.1:8642/v1";

function hermesBaseUrl() {
  return (process.env.HERMES_API_BASE_URL || DEFAULT_HERMES_BASE_URL).replace(/\/$/, "");
}

function hermesApiKey() {
  return process.env.HERMES_API_KEY || process.env.API_SERVER_KEY || "change-me-local-dev";
}

function errorResponse(message, status = 500) {
  return Response.json({ error: message }, { status });
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  if (!body?.input) return errorResponse("Missing input.", 400);

  const upstreamUrl = `${hermesBaseUrl()}/responses`;
  const stream = Boolean(body.stream);
  const payload = {
    model: "hermes-agent",
    input: body.input,
    instructions:
      body.mode === "tools"
        ? "You are running behind a demo frontend. Use tools when useful and keep the user informed."
        : "You are running behind a demo frontend. Keep the answer conversational and concise.",
    store: true,
    stream,
    conversation: body.conversation,
  };

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${hermesApiKey()}`,
        "Content-Type": "application/json",
        Accept: stream ? "text/event-stream" : "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return errorResponse(
      `Hermes API Server is not reachable at ${hermesBaseUrl()}. Enable it with API_SERVER_ENABLED=true and restart 'hermes gateway'.`,
      503,
    );
  }

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    return errorResponse(
      detail || `Hermes API Server returned ${upstream.status}.`,
      upstream.status,
    );
  }

  if (stream) {
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  const data = await upstream.json();
  return Response.json(data);
}
