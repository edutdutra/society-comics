import { createApi } from "@/server/api/app";
import { getDb } from "@/server/db/client";
import { getCurrentUserId, getServices } from "@/server/services";

// Todo /api/* é atendido pelo Hono (ver docs/adr/0003).
const api = createApi({ getDb, getServices, getCurrentUserId });

const handler = (request: Request) => api.fetch(request);

export const GET = handler;
export const POST = handler;
export const PUT = handler;
export const PATCH = handler;
export const DELETE = handler;
