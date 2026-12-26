import { buildOpenApiSpec, OPENAPI_HEADERS } from "../../lib/openapi";

export const dynamic = "force-dynamic";

export function GET(): Response {
  return new Response(JSON.stringify(buildOpenApiSpec(), null, 2), {
    status: 200,
    headers: OPENAPI_HEADERS,
  });
}
