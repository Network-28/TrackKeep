import { NextResponse } from "next/server";
import { getPlaylistSortJob } from "@/lib/playlist-sort-jobs";

type RouteContext = {
  params: Promise<{ jobId: string }> | { jobId: string };
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_request: Request, context: RouteContext) {
  const { jobId } = await context.params;
  const job = getPlaylistSortJob(jobId);

  if (!job) {
    return NextResponse.json(
      { error: "That sort is no longer running." },
      { status: 404 }
    );
  }

  return NextResponse.json(
    { job },
    { headers: { "Cache-Control": "no-store" } }
  );
}
