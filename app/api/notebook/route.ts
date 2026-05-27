import { NextResponse } from "next/server";
import { z } from "zod";
import {
  addNotebookEntry,
  deleteNotebookEntry,
  duplicateNotebookTerms,
  mergeNotebookEntries,
  readNotebook,
  setNotebookEntryPinned,
  searchNotebookEntries,
  updateNotebookEntry,
  updateNotebookPreferences,
  type NotebookContentStyle,
  type NotebookEntrySource,
} from "@/lib/notebook";
import { getLesson, loadCourse } from "@/lib/syllabus";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const styleSchema = z.enum(["short", "long", "simple", "complex"]);
const colorSchema = z.enum(["brand", "blue", "violet", "emerald", "rose"]);
const weightSchema = z.enum(["medium", "semibold", "bold"]);
const termDecorationSchema = z.enum(["none", "underline"]);
const fontFamilySchema = z.enum(["sans", "serif", "mono"]);

const appearanceSchema = z.object({
  chapterHeaderColor: colorSchema,
  chapterHeaderWeight: weightSchema,
  termColor: colorSchema,
  termDecoration: termDecorationSchema,
  bodyColor: colorSchema,
  bodyFontFamily: fontFamilySchema,
});

const createEntrySchema = z.object({
  courseId: z.string().min(1),
  lessonId: z.string().min(1),
  term: z.string().min(1),
  definition: z.string().min(1),
  source: z.enum(["manual", "assistant"]).default("manual"),
  contentStyle: styleSchema.nullish(),
  appearance: appearanceSchema.partial().nullish(),
});

const updatePreferencesSchema = z.object({
  action: z.literal("update_preferences"),
  courseId: z.string().min(1),
  contentStyle: styleSchema.nullable(),
  appearance: appearanceSchema.partial().nullish(),
});

const updateEntrySchema = z.object({
  action: z.literal("update_entry"),
  courseId: z.string().min(1),
  entryId: z.string().min(1),
  lessonId: z.string().min(1).optional(),
  term: z.string().min(1).optional(),
  definition: z.string().min(1).optional(),
});

const deleteEntrySchema = z.object({
  action: z.literal("delete_entry"),
  courseId: z.string().min(1),
  entryId: z.string().min(1),
});

const pinEntrySchema = z.object({
  action: z.literal("set_pin"),
  courseId: z.string().min(1),
  entryId: z.string().min(1),
  pinned: z.boolean(),
});

const mergeEntriesSchema = z.object({
  action: z.literal("merge_entries"),
  courseId: z.string().min(1),
  primaryEntryId: z.string().min(1),
  secondaryEntryIds: z.array(z.string().min(1)).min(1),
});

const patchSchema = z.discriminatedUnion("action", [
  updatePreferencesSchema,
  updateEntrySchema,
  deleteEntrySchema,
  pinEntrySchema,
  mergeEntriesSchema,
]);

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
  const duplicateTerms = duplicateNotebookTerms(notebook);

  return NextResponse.json(
    {
      courseId,
      query,
      preferences: notebook.preferences,
      entries,
      totalEntries: notebook.entries.length,
      duplicateTerms,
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
      appearance: body.appearance ?? undefined,
    });
    updatedPreferences = next.preferences;
  } else if (body.appearance) {
    const next = await updateNotebookPreferences(body.courseId, {
      appearance: body.appearance,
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
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request body", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const body = parsed.data;
  if (body.action === "update_preferences") {
    const updated = await updateNotebookPreferences(body.courseId, {
      contentStyle: body.contentStyle,
      appearance: body.appearance ?? undefined,
    });
    return NextResponse.json({
      ok: true,
      preferences: updated.preferences,
      updatedAt: updated.updatedAt,
    });
  }

  if (body.action === "delete_entry") {
    const updated = await deleteNotebookEntry(body.courseId, body.entryId);
    return NextResponse.json({
      ok: true,
      entries: updated.entries,
      totalEntries: updated.entries.length,
      duplicateTerms: duplicateNotebookTerms(updated),
      updatedAt: updated.updatedAt,
    });
  }

  if (body.action === "set_pin") {
    const result = await setNotebookEntryPinned(
      body.courseId,
      body.entryId,
      body.pinned
    );
    return NextResponse.json({
      ok: true,
      entry: result.entry,
      entries: result.notebook.entries,
      totalEntries: result.notebook.entries.length,
      duplicateTerms: duplicateNotebookTerms(result.notebook),
      updatedAt: result.notebook.updatedAt,
    });
  }

  if (body.action === "merge_entries") {
    const result = await mergeNotebookEntries(
      body.courseId,
      body.primaryEntryId,
      body.secondaryEntryIds
    );
    return NextResponse.json({
      ok: true,
      mergedEntry: result.mergedEntry,
      entries: result.notebook.entries,
      totalEntries: result.notebook.entries.length,
      duplicateTerms: duplicateNotebookTerms(result.notebook),
      updatedAt: result.notebook.updatedAt,
    });
  }

  const course = await loadCourse(body.courseId);
  let lessonTitle: string | undefined;
  if (body.lessonId) {
    lessonTitle = getLesson(course, body.lessonId).title;
  }
  const updated = await updateNotebookEntry({
    courseId: body.courseId,
    entryId: body.entryId,
    term: body.term,
    definition: body.definition,
    lessonId: body.lessonId,
    lessonTitle,
  });
  return NextResponse.json({
    ok: true,
    entry: updated.entry,
    entries: updated.notebook.entries,
    totalEntries: updated.notebook.entries.length,
    duplicateTerms: duplicateNotebookTerms(updated.notebook),
    updatedAt: updated.notebook.updatedAt,
  });
}
