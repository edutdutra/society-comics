import { createApi } from "@/server/api/app";
import { createGoogleAuth } from "@/server/api/google-auth";
import { getDb } from "@/server/db/client";
import { usesSecureCookies } from "@/server/env";
import { getServices } from "@/server/services";

const google = createGoogleAuth();

// Todo /api/* é atendido pelo Hono (ver docs/adr/0003).
const api = createApi({
  getDb,
  getServices,
  getGoogle: () => google,
  secureCookies: usesSecureCookies(),
});

const handler = (request: Request) => api.fetch(request);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
