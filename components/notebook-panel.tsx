"use client";

import { BookOpenText, NotebookPen, Search, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type {
  NotebookContentStyle,
  NotebookEntry,
  NotebookVerification,
} from "@/lib/notebook";
import type { Course, Lesson } from "@/lib/syllabus";

type NotebookPanelProps = {
  course: Course;
  lesson: Lesson;
};

type NotebookResponse = {
  entries: NotebookEntry[];
  totalEntries: number;
  preferences: {
    contentStyle: NotebookContentStyle | null;
  };
};

type CreateEntryResponse = {
  ok: boolean;
  verification: NotebookVerification;
  preferences: {
    contentStyle: NotebookContentStyle | null;
  };
};

const STYLE_OPTIONS: Array<{ id: NotebookContentStyle; label: string }> = [
  { id: "short", label: "Short" },
  { id: "long", label: "Long" },
  { id: "simple", label: "Simple" },
  { id: "complex", label: "Complex" },
];

export function NotebookPanel({ course, lesson }: NotebookPanelProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [entries, setEntries] = useState<NotebookEntry[]>([]);
  const [totalEntries, setTotalEntries] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<NotebookVerification | null>(null);
  const [term, setTerm] = useState("");
  const [definition, setDefinition] = useState("");
  const [lessonId, setLessonId] = useState(lesson.id);
  const [contentStyle, setContentStyle] = useState<NotebookContentStyle>("simple");

  const loadNotebook = useCallback(
    async (query: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          courseId: course.id,
          q: query,
          limit: "200",
        });
        const res = await fetch(`/api/notebook?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as NotebookResponse;
        setEntries(data.entries);
        setTotalEntries(data.totalEntries);
        if (data.preferences.contentStyle) {
          setContentStyle(data.preferences.contentStyle);
        }
      } finally {
        setLoading(false);
      }
    },
    [course.id]
  );

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      loadNotebook(search);
    }, 180);
    return () => clearTimeout(t);
  }, [loadNotebook, open, search]);

  const groupedEntries = useMemo(() => {
    const map = new Map<string, NotebookEntry[]>();
    for (const entry of entries) {
      const arr = map.get(entry.lessonId) ?? [];
      arr.push(entry);
      map.set(entry.lessonId, arr);
    }
    return map;
  }, [entries]);

  const handleCreateEntry = useCallback(async () => {
    if (!term.trim() || !definition.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/notebook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: course.id,
          lessonId,
          term,
          definition,
          source: "manual",
          contentStyle,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as CreateEntryResponse;
      setFeedback(data.verification);
      if (data.preferences.contentStyle) {
        setContentStyle(data.preferences.contentStyle);
      }
      if (data.verification.status === "ok") {
        setTerm("");
        setDefinition("");
      } else if (data.verification.suggestedDefinition) {
        setDefinition(data.verification.suggestedDefinition);
      }
      await loadNotebook(search);
    } finally {
      setSubmitting(false);
    }
  }, [contentStyle, course.id, definition, lessonId, loadNotebook, search, term]);

  const handleOpenNotebook = useCallback(() => {
    setLessonId(lesson.id);
    setSearch("");
    setOpen(true);
    void loadNotebook("");
  }, [lesson.id, loadNotebook]);

  return (
    <>
      <Button
        size="icon"
        onClick={handleOpenNotebook}
        className="size-10 rounded-full bg-red-500 text-white shadow-sm hover:bg-red-600"
        aria-label="Open notebook"
      >
        <NotebookPen className="size-4" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] max-w-4xl overflow-hidden p-0">
          <DialogHeader className="border-b px-6 pt-6 pb-4">
            <DialogTitle className="flex items-center gap-2 text-lg">
              <BookOpenText className="size-5 text-brand" />
              Notebook
            </DialogTitle>
            <DialogDescription>
              Keep your own definitions by chapter in {course.title}. Ask in-chat
              to save terms automatically, or add them manually here.
            </DialogDescription>
          </DialogHeader>

          <div className="grid min-h-0 flex-1 gap-0 md:grid-cols-[1.2fr_1fr]">
            <div className="flex min-h-0 flex-col border-r">
              <div className="space-y-3 border-b px-6 py-4">
                <label className="relative block">
                  <Search className="pointer-events-none absolute top-2.5 left-2 size-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.currentTarget.value)}
                    className="pl-8"
                    placeholder="Search terms, definitions, chapters..."
                  />
                </label>
                <p className="text-xs text-muted-foreground">
                  {loading
                    ? "Searching notebook..."
                    : `${entries.length} result${entries.length === 1 ? "" : "s"} · ${totalEntries} total note${totalEntries === 1 ? "" : "s"}`}
                </p>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
                {entries.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
                    No matching notes yet. Add your first term on the right.
                  </div>
                ) : (
                  course.lessons
                    .filter((currentLesson) =>
                      groupedEntries.has(currentLesson.id)
                    )
                    .map((currentLesson) => (
                      <section key={currentLesson.id} className="mb-5 space-y-2">
                        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                          {currentLesson.title}
                        </h3>
                        {(groupedEntries.get(currentLesson.id) ?? []).map(
                          (entry) => (
                            <article
                              key={entry.id}
                              className="space-y-1 rounded-lg border bg-card px-3 py-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-medium">{entry.term}</p>
                                <span className="text-[11px] text-muted-foreground uppercase">
                                  {entry.source}
                                </span>
                              </div>
                              <p className="text-sm leading-relaxed text-muted-foreground">
                                {entry.definition}
                              </p>
                            </article>
                          )
                        )}
                      </section>
                    ))
                )}
              </div>
            </div>

            <aside className="flex min-h-0 flex-col px-6 py-4">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold">Add note</h3>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Chapter</p>
                  <Select
                    value={lessonId}
                    onValueChange={(value) => {
                      if (typeof value === "string") {
                        setLessonId(value);
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Pick chapter" />
                    </SelectTrigger>
                    <SelectContent>
                      {course.lessons.map((currentLesson) => (
                        <SelectItem key={currentLesson.id} value={currentLesson.id}>
                          {currentLesson.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Style preference</p>
                  <Select
                    value={contentStyle}
                    onValueChange={(value) => {
                      if (
                        value === "short" ||
                        value === "long" ||
                        value === "simple" ||
                        value === "complex"
                      ) {
                        setContentStyle(value);
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STYLE_OPTIONS.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Term</p>
                  <Input
                    value={term}
                    onChange={(e) => setTerm(e.currentTarget.value)}
                    placeholder="e.g. Callback"
                  />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">Definition</p>
                  <Textarea
                    value={definition}
                    onChange={(e) => setDefinition(e.currentTarget.value)}
                    className="min-h-32"
                    placeholder="Write the definition in your own words..."
                  />
                </div>
                <Button
                  onClick={handleCreateEntry}
                  disabled={submitting || !term.trim() || !definition.trim()}
                  className="w-full"
                >
                  {submitting ? "Saving..." : "Save to notebook"}
                </Button>
              </div>

              {feedback && (
                <div
                  className={cn(
                    "mt-4 rounded-lg border p-3 text-sm",
                    feedback.status === "ok"
                      ? "border-success/30 bg-success/10 text-success"
                      : "border-amber-500/40 bg-amber-500/10 text-amber-700"
                  )}
                >
                  <div className="mb-1 flex items-center gap-1.5 font-medium">
                    <Sparkles className="size-3.5" />
                    {feedback.status === "ok"
                      ? "Looks good"
                      : "Suggestion available"}
                  </div>
                  <p>{feedback.feedback}</p>
                  {feedback.suggestedDefinition && (
                    <button
                      type="button"
                      className="mt-2 text-xs font-medium underline underline-offset-4"
                      onClick={() => setDefinition(feedback.suggestedDefinition ?? "")}
                    >
                      Use suggested phrasing
                    </button>
                  )}
                </div>
              )}
            </aside>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
