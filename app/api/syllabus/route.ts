import { NextResponse } from "next/server";
import { loadCourse } from "@/lib/syllabus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const { searchParams } = new URL(req.url);
  const courseId = searchParams.get("courseId");
  if (!courseId) {
    return NextResponse.json({ error: "Missing courseId" }, { status: 400 });
  }

  const course = await loadCourse(courseId);
  return NextResponse.json(course, {
    headers: { "Cache-Control": "no-store" },
  });
}
