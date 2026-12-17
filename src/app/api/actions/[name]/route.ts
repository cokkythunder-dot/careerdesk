import type { NextRequest } from "next/server";
import { actions } from "@/lib/actions";
import { reply, supabase, UserError } from "@/lib/server";

export const POST = (req: NextRequest, { params }: { params: Promise<{ name: string }> }) => reply(req, async (body) => {
  const { name } = await params;
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined;
  if (!action) throw new UserError("Unknown action.", 404);
  const input = action.input.safeParse(body);
  if (!input.success) throw new UserError(input.error.issues[0].message);
  return action.run(await supabase(), input.data);
});
