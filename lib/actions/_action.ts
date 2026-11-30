import "server-only";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getCurrentUser, getActor, type SessionUser } from "@/lib/session";
import { assertCan, PermissionError, type Action, type ActionResources, type Actor } from "@/lib/core/permissions";
import { DomainError } from "@/lib/core/errors";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; code: string; fieldErrors?: Record<string, string[]> };

export interface ProjectActionContext<I> {
  input: I;
  user: SessionUser;
  actor: Actor;
  projectId: string;
  tx: Prisma.TransactionClient;
  /** Throws PermissionError when the actor may not perform `action` on `resource`. */
  authorize: <A extends Action>(action: A, resource: ActionResources[A]) => void;
}

function toResult(err: unknown): ActionResult<never> {
  if (err instanceof PermissionError) return { ok: false, code: err.code, error: err.message };
  if (err instanceof DomainError) return { ok: false, code: err.code, error: err.message };
  if (err instanceof z.ZodError) {
    return {
      ok: false,
      code: "VALIDATION",
      error: err.issues[0]?.message ?? "Invalid input.",
      fieldErrors: z.flattenError(err).fieldErrors as Record<string, string[]>,
    };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    return { ok: false, code: "CONFLICT", error: "That already exists." };
  }
  console.error("[action] unexpected error", err);
  return { ok: false, code: "INTERNAL", error: "Something went wrong. Please try again." };
}

/**
 * Wraps a project-scoped server action: Zod-parse → session → project membership →
 * handler inside a Prisma transaction (handler must call `authorize`) → typed result.
 * The server is the authority for every rule (spec §4); the UI only hides buttons.
 */
export function projectAction<S extends z.ZodType<{ projectId: string }>, T>(
  schema: S,
  handler: (ctx: ProjectActionContext<z.infer<S>>) => Promise<T>,
) {
  return async (raw: z.input<S>): Promise<ActionResult<T>> => {
    try {
      const user = await getCurrentUser();
      if (!user) return { ok: false, code: "UNAUTHENTICATED", error: "Please sign in again." };
      const input = schema.parse(raw);
      const actor = await getActor(input.projectId, user.id);
      if (!actor) return { ok: false, code: "NOT_MEMBER", error: "You are not a member of this project." };
      const data = await prisma.$transaction((tx) =>
        handler({
          input,
          user,
          actor,
          projectId: input.projectId,
          tx,
          authorize: (action, resource) => assertCan(actor, action, resource),
        }),
      );
      return { ok: true, data };
    } catch (err) {
      return toResult(err);
    }
  };
}

/** Same as projectAction for actions that are not scoped to one project (e.g. creating a project). */
export function userAction<S extends z.ZodType, T>(
  schema: S,
  handler: (ctx: { input: z.infer<S>; user: SessionUser; tx: Prisma.TransactionClient }) => Promise<T>,
) {
  return async (raw: z.input<S>): Promise<ActionResult<T>> => {
    try {
      const user = await getCurrentUser();
      if (!user) return { ok: false, code: "UNAUTHENTICATED", error: "Please sign in again." };
      const input = schema.parse(raw);
      const data = await prisma.$transaction((tx) => handler({ input, user, tx }));
      return { ok: true, data };
    } catch (err) {
      return toResult(err);
    }
  };
}
