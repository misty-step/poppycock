import { buildLlmsTxt, LLMS_HEADERS } from "../../lib/llms";

export const dynamic = "force-dynamic";

export function GET(): Response {
  return new Response(buildLlmsTxt(), {
    status: 200,
    headers: LLMS_HEADERS,
  });
}
