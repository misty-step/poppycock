import { healthGET } from "../../../lib/health";

// Dynamic so `environment` comes from the serving runtime, not the build host.
export const dynamic = "force-dynamic";

export function GET(): Response {
  return healthGET();
}
