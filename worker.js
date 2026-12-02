
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      try {
        await env.DB.prepare("SELECT 1").first();

        return Response.json({
          success: true,
          app: "linen",
          database: "connected"
        });
      } catch {
        return Response.json({
          success: false,
          database: "not connected"
        }, { status: 503 });
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return Response.json({
        error: "Not found"
      }, { status: 404 });
    }

    return env.ASSETS.fetch(request);
  }
};
