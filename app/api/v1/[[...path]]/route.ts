import { createHttpBackendInvoker, handleHeadlessApi } from "../../../../lib/headless-api";
import { browserBackendUrl } from "../../../../lib/backend-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function handler(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  const backendUrl = browserBackendUrl(process.env.NEXT_PUBLIC_CONVEX_URL, origin) ?? undefined;
  return handleHeadlessApi(request, createHttpBackendInvoker(backendUrl));
}

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
