import { NextResponse } from "next/server";
import {
  getPlaylistExportProgress,
  isValidPlaylistExportId
} from "@/lib/playlist-export-progress";

type RouteContext = {
  params: Promise<{ exportId: string }> | { exportId: string };
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_request: Request, context: RouteContext) {
  const { exportId } = await context.params;
  const progress = isValidPlaylistExportId(exportId)
    ? getPlaylistExportProgress(exportId)
    : null;

  return NextResponse.json(
    progress
      ? { progress }
      : { error: "This export hasn't started yet or has expired." },
    {
      headers: { "Cache-Control": "no-store" },
      status: progress ? 200 : 404
    }
  );
}
