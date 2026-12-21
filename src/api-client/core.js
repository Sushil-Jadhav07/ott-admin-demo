/** One error type for every failed call so UI code can show `message` and branch on `code`. */
export class ApiClientError extends Error {
  constructor( status,  code, message,  details) {
    super(message);this.status = status;this.code = code;this.details = details;;
    this.name = "ApiClientError";
  }
}

export function makeRequester(opts = {}) {
  const base = (opts.baseUrl ?? "") + "/api/demo";
  return async function req(method, path, body) {
    let res;
    try {
      res = await (opts.fetcher ?? fetch)(`${base}/${path}`, {
        method, credentials: "include", headers: body instanceof FormData || body === undefined ? undefined : { "content-type": "application/json" },
        body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
      });
    } catch {
      throw new ApiClientError(0, "network", "Could not reach the server. Check your connection and try again.");
    }
    const ct = res.headers.get("content-type") ?? "";
    if (!res.ok) {
      let b = {};
      try { b = ct.includes("json") ? await res.json() : {}; } catch { /* ignore */ }
      throw new ApiClientError(res.status, b.error?.code ?? "error", b.error?.message ?? `Request failed (${res.status})`, b.error?.details);
    }
    return (ct.includes("json") ? await res.json() : await res.text()) ;
  };
}

export const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};
