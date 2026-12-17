import { NextResponse, type NextRequest } from "next/server";
import { fileService, supabase, UserError } from "@/lib/server";

/** Opens a CV or document: checks permission, then moves on to a link that lasts 60 seconds. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  try {
    if (!/^(cv|document)$/.test(kind) || !/^[0-9a-f-]{36}$/.test(id)) throw new UserError("File not found.", 404);
    const { url } = await fileService(await supabase(), { action: "open", kind, id });
    return NextResponse.redirect(url, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e);
    return new NextResponse(e instanceof UserError ? e.message : "Something went wrong. Please try again.", { status: e instanceof UserError ? e.status : 500 });
  }
}
