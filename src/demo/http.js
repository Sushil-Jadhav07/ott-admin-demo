/** Tiny framework-free router. Uses Web Request/Response only and runs inside the page (see transport.js). */
import { ZodError } from "zod";
import { ApiError } from "./util.js";

function parseCookies(h) {
  const out = {};
  for (const part of (h ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function compile(pattern) {
  const segs = pattern.split("/").filter(Boolean);
  return (path) => {
    if (segs.length !== path.length) return null;
    const params = {};
    for (let i = 0; i < segs.length; i++) {
      if (segs[i].startsWith(":")) params[segs[i].slice(1)] = decodeURIComponent(path[i]);
      else if (segs[i] !== path[i]) return null;
    }
    return params;
  };
}

export function errorResponse(e) {
  if (e instanceof ApiError) return Response.json({ error: { code: e.code, message: e.message, details: e.details } }, { status: e.status });
  if (e instanceof ZodError) {
    const issues = e.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    return Response.json({ error: { code: "validation_failed", message: issues[0]?.message ?? "Check the highlighted fields", details: issues } }, { status: 400 });
  }
  console.error("[demo-api]", e);
  return Response.json({ error: { code: "server_error", message: "Something went wrong on the demo server. Try again." } }, { status: 500 });
}

export function createRouter(routes) {
  const table = routes.map(([m, p, h]) => ({ m, match: compile(p), h }));
  return async function handle(req, path) {
    const url = new URL(req.url);
    try {
      for (const r of table) {
        if (r.m !== req.method) continue;
        const params = r.match(path);
        if (!params) continue;
        const setCookies = [];
        let cached;
        const ctx = {
          req, url, params, query: url.searchParams, cookies: parseCookies(req.headers.get("cookie") ?? req.headers.get("x-demo-cookie")), setCookies,
          ip: req.headers.get("x-forwarded-for") ?? "127.0.0.1",
          async json() {
            if (cached !== undefined) return cached;
            const text = await req.text();
            cached = text ? JSON.parse(text) : {};
            return cached;
          },
          form: () => req.formData(),
          setCookie(name, value, o) { setCookies.push(`${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax${o?.maxAgeSec ? `; Max-Age=${o.maxAgeSec}` : ""}`); },
          clearCookie(name) { setCookies.push(`${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`); },
        };
        const out = await r.h(ctx);
        const res = out instanceof Response ? out : Response.json(out ?? { ok: true });
        // Browsers do not let page code read or write Set-Cookie, so cookie changes travel in a plain header that transport.js keeps in its jar.
        if (setCookies.length) res.headers.set("x-demo-cookies", JSON.stringify(setCookies));
        res.headers.set("cache-control", "no-store");
        return res;
      }
      return Response.json({ error: { code: "not_found", message: `No demo route for ${req.method} /${path.join("/")}` } }, { status: 404 });
    } catch (e) {
      return errorResponse(e);
    }
  };
}
