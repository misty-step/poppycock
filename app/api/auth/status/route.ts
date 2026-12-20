// The Worker intercepts this endpoint when serving the Cloudflare app.
// Standalone Next development needs no account database.
export function GET() {
  return Response.json({ enabled: false });
}
