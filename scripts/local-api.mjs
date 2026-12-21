// Lets the API checks run without any server: fetch() calls to http://admin.local/api/demo/* are answered by the demo backend (src/demo).
import { dispatch } from "../src/demo/transport.js";

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const req = new Request(input, init);
  const url = new URL(req.url);
  if (url.origin !== "http://admin.local") return realFetch(input, init);
  const res = await dispatch(req);
  // The backend reports cookie changes in a header (browsers cannot read Set-Cookie). Turn it back into real Set-Cookie headers.
  const out = new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers });
  const cookies = res.headers.get("x-demo-cookies");
  if (cookies) for (const c of JSON.parse(cookies)) out.headers.append("set-cookie", c);
  return out;
};
