import { ApiError } from "../api/client.ts";
import type { Messages } from "./index.ts";

/** Explains a failed request to the reader. `special` replaces the text for some statuses. */
export function errorText(error: unknown, m: Messages, special: Record<number, string> = {}): string {
  const status = error instanceof ApiError ? error.status : null;
  if (status !== null && special[status]) return special[status];
  switch (status) {
    case 0: return m.errors.offline;
    case 401: return m.errors.signedOut;
    case 403: return m.errors.notAllowed;
    case 404: return m.errors.notFound;
    case 409: return m.errors.sameTitle;
    case 413: return m.errors.tooLarge;
    default: return m.errors.server;
  }
}

/** The parts of a zod issue used here. */
interface Issue {
  code?: string;
  path: PropertyKey[];
  origin?: unknown;
  maximum?: unknown;
}

/** Explains what is wrong with one field of the form. */
export function explainIssue({ code, path, origin, maximum }: Issue, m: Messages): string {
  const field = path.at(-1);
  if (field === "quantity" || field === "quantityMax") return m.errors.badAmount;
  if (field === "imageUrl" && code === "custom") return m.errors.badLink;
  if (code === "too_small" && origin === "string") return m.errors.required;
  if (code === "too_big" && origin === "string") return m.errors.tooLong(Number(maximum));
  return m.errors.invalid;
}
