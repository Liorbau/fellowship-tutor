import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addNotebookEntry,
  readNotebook,
  searchNotebookEntries,
  updateNotebookPreferences,
  type NotebookContentStyle,
  type NotebookEntrySource,
} from "@/lib/notebook";
import { getLesson, loadCourse } from "@/lib/syllabus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const styleSchema = z.enum(["short", "long", "simple", "complex"]);

const createEntrySchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  term: z.string().min(1),
  definition: z.string().min(1),
  source: z.enum(["manual", "assistant"]).default("manual"),
  contentStyle: styleSchema.nullish(),
});

const updatePreferencesSchema = z.object({
  courseId: z.string().min(1),
  contentStyle: styleSchema.nullable(),
});

function parseLimit(raw: string | null): number {
  if (!raw) return 50;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 1) return 50;
  return Math.min(parsed, 200);
}

export async function GET(req: Request): Promise<Response> {
  const { searchParams } = new URL(req.url);
  const courseId = searchParams.get("courseId");
  if (!courseId) {
    return NextResponse.json({ error: "Missing courseId" }, { status: 400 });
  }

  const query = searchParams.get("q") ?? "";
  const limit = parseLimit(searchParams.get("limit"));
  const notebook = await readNotebook(courseId);
  const entries = searchNotebookEntries(notebook, query, limit);

  return NextResponse.json(
    {
      courseId,
      query,
      preferences: notebook.preferences,
      entries,
      totalEntries: notebook.entries.length,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request): Promise<Response> {
  const parsed = createEntrySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request body", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const body = parsed.data;
  const course = await loadCourse(body.courseId);
  const lesson = getLesson(course, body.lessonId);

  const result = await addNotebookEntry({
    courseId: body.courseId,
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    term: body.term,
    definition: body.definition,
    source: body.source as NotebookEntrySource,
  });

  let updatedPreferences = result.notebook.preferences;
  if (body.contentStyle) {
    const next = await updateNotebookPreferences(body.courseId, {
      contentStyle: body.contentStyle as NotebookContentStyle,
    });
    updatedPreferences = next.preferences;
  }

  return NextResponse.json({
    ok: true,
    entry: result.entry,
    verification: result.entry.verification,
    preferences: updatedPreferences,
    notebookUpdatedAt: result.notebook.updatedAt,
  });
}

export async function PATCH(req: Request): Promise<Response> {
  const parsed = updatePreferencesSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request body", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const updated = await updateNotebookPreferences(parsed.data.courseId, {
    contentStyle: parsed.data.contentStyle,
  });

  return NextResponse.json({
    ok: true,
    preferences: updated.preferences,
    updatedAt: updated.updatedAt,
  });
}
