"use client";

import {
  ArrowLeft,
  BookMarked,
  BookOpenText,
  Edit3,
  GitMerge,
  NotebookPen,
  Palette,
  Pin,
  PinOff,
  Settings2,
  Search,
  Trash2,
  X,
} from "lucide-react";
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
  NotebookColor,
  NotebookContentStyle,
  NotebookEntry,
  NotebookFontFamily,
  NotebookTermDecoration,
  NotebookWeight,
} from "@/lib/notebook";
import type { Course, CourseSummary, Lesson } from "@/lib/syllabus";

type NotebookPanelProps = {
  availableCourses: CourseSummary[];
  course: Course;
  lesson: Lesson;
  hasUnseenUpdates: boolean;
  onChapterViewed: (courseId: string, lessonId: string) => void;
};

type NotebookAppearance = {
  chapterHeaderColor: NotebookColor;
  chapterHeaderWeight: NotebookWeight;
  termColor: NotebookColor;
  termDecoration: NotebookTermDecoration;
  bodyColor: NotebookColor;
  bodyFontFamily: NotebookFontFamily;
};

type NotebookResponse = {
  entries: NotebookEntry[];
  totalEntries: number;
  duplicateTerms: Array<{
    term: string;
    entries: NotebookEntry[];
  }>;
  preferences: {
    contentStyle: NotebookContentStyle | null;
    appearance: NotebookAppearance;
  };
};

type CreateEntryResponse = {
  ok: boolean;
  preferences: {
    contentStyle: NotebookContentStyle | null;
    appearance: NotebookAppearance;
  };
};

type NotebookMutationResponse = {
  ok: boolean;
  entry?: NotebookEntry | null;
  entries?: NotebookEntry[];
  totalEntries?: number;
  duplicateTerms?: Array<{
    term: string;
    entries: NotebookEntry[];
  }>;
};

type SyllabusResponse = Course;

const STYLE_OPTIONS: Array<{ id: NotebookContentStyle; label: string }> = [
  { id: "short", label: "Short" },
  { id: "long", label: "Long" },
  { id: "simple", label: "Simple" },
  { id: "complex", label: "Complex" },
];

const DEFAULT_APPEARANCE: NotebookAppearance = {
  chapterHeaderColor: "blue",
  chapterHeaderWeight: "bold",
  termColor: "brand",
  termDecoration: "underline",
  bodyColor: "rose",
  bodyFontFamily: "sans",
};

const COLOR_OPTIONS: Array<{ id: NotebookColor; label: string }> = [
  { id: "brand", label: "Brand" },
  { id: "blue", label: "Blue" },
  { id: "violet", label: "Violet" },
  { id: "emerald", label: "Emerald" },
  { id: "rose", label: "Rose" },
];

const WEIGHT_OPTIONS: Array<{ id: NotebookWeight; label: string }> = [
  { id: "medium", label: "Medium" },
  { id: "semibold", label: "Semi Bold" },
  { id: "bold", label: "Bold" },
];

const TERM_DECORATION_OPTIONS: Array<{
  id: NotebookTermDecoration;
  label: string;
}> = [
  { id: "none", label: "None" },
  { id: "underline", label: "Underline" },
];

const FONT_OPTIONS: Array<{ id: NotebookFontFamily; label: string }> = [
  { id: "sans", label: "Sans" },
  { id: "serif", label: "Serif" },
  { id: "mono", label: "Mono" },
];

type NotebookNavigationLevel = "courses" | "chapters";

export function NotebookPanel({
  availableCourses,
  course,
  lesson,
  hasUnseenUpdates,
  onChapterViewed,
}: NotebookPanelProps) {
  const [open, setOpen] = useState(false);
  const [navLevel, setNavLevel] = useState<NotebookNavigationLevel>("courses");
  const [selectedCourseId, setSelectedCourseId] = useState(course.id);
  const [selectedCourse, setSelectedCourse] = useState<Course>(course);
  const [selectedLessonId, setSelectedLessonId] = useState(lesson.id);
  const [search, setSearch] = useState("");
  const [entries, setEntries] = useState<NotebookEntry[]>([]);
  const [duplicateTerms, setDuplicateTerms] = useState<
    Array<{ term: string; entries: NotebookEntry[] }>
  >([]);
  const [totalEntries, setTotalEntries] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingAppearance, setSavingAppearance] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [definition, setDefinition] = useState("");
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editTerm, setEditTerm] = useState("");
  const [editDefinition, setEditDefinition] = useState("");
  const [contentStyle, setContentStyle] = useState<NotebookContentStyle>("simple");
  const [appearance, setAppearance] =
    useState<NotebookAppearance>(DEFAULT_APPEARANCE);

  const loadNotebook = useCallback(
    async (courseId: string, query: string) => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          courseId,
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
        setDuplicateTerms(data.duplicateTerms ?? []);
        if (data.preferences.contentStyle) {
          setContentStyle(data.preferences.contentStyle);
        }
        setAppearance(data.preferences.appearance);
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const chapterEntries = useMemo(
    () => entries.filter((entry) => entry.lessonId === selectedLessonId),
    [entries, selectedLessonId]
  );

  const selectedLesson = useMemo(
    () =>
      selectedCourse.lessons.find((chapter) => chapter.id === selectedLessonId) ??
      null,
    [selectedCourse.lessons, selectedLessonId]
  );

  const activeCourseSummary = useMemo(
    () =>
      availableCourses.find((availableCourse) => availableCourse.id === selectedCourseId) ??
      null,
    [availableCourses, selectedCourseId]
  );

  const loadCourse = useCallback(async (courseId: string) => {
    const params = new URLSearchParams({ courseId });
    const res = await fetch(`/api/syllabus?${params.toString()}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as SyllabusResponse;
    return payload;
  }, []);

  const refreshNotebookState = useCallback(
    async (courseId: string, query: string, preferredLessonId?: string) => {
      const loadedCourse = await loadCourse(courseId);
      if (!loadedCourse) return;
      setSelectedCourse(loadedCourse);
      const nextLessonId =
        preferredLessonId &&
        loadedCourse.lessons.some((chapter) => chapter.id === preferredLessonId)
          ? preferredLessonId
          : loadedCourse.lessons[0]?.id ?? "";
      setSelectedLessonId(nextLessonId);
      await loadNotebook(courseId, query);
    },
    [loadCourse, loadNotebook]
  );

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      void loadNotebook(selectedCourseId, search);
    }, 180);
    return () => clearTimeout(timer);
  }, [loadNotebook, open, search, selectedCourseId]);

  useEffect(() => {
    if (!open || !selectedLessonId) return;
    onChapterViewed(selectedCourseId, selectedLessonId);
  }, [
    hasUnseenUpdates,
    onChapterViewed,
    open,
    selectedCourseId,
    selectedLessonId,
  ]);

  const openCourse = useCallback(
    async (courseId: string) => {
      setSelectedCourseId(courseId);
      setNavLevel("chapters");
      await refreshNotebookState(courseId, search);
    },
    [refreshNotebookState, search]
  );

  const handleOpenNotebook = useCallback(() => {
    setSearch("");
    setIsSettingsOpen(false);
    setSelectedCourseId(course.id);
    setNavLevel("courses");
    setOpen(true);
    void refreshNotebookState(course.id, "", lesson.id);
  }, [course.id, lesson.id, refreshNotebookState]);

  const persistPreferences = useCallback(
    async (args: {
      contentStyle?: NotebookContentStyle;
      appearance?: Partial<NotebookAppearance>;
    }) => {
      setSavingAppearance(true);
      try {
        await fetch("/api/notebook", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update_preferences",
            courseId: selectedCourseId,
            contentStyle: args.contentStyle ?? contentStyle,
            appearance: args.appearance ?? undefined,
          }),
        });
      } finally {
        setSavingAppearance(false);
      }
    },
    [contentStyle, selectedCourseId]
  );

  const handleAppearanceChange = useCallback(
    (
      key: keyof NotebookAppearance,
      value:
        | NotebookColor
        | NotebookWeight
        | NotebookTermDecoration
        | NotebookFontFamily
    ) => {
      const next = { ...appearance, [key]: value } as NotebookAppearance;
      setAppearance(next);
      void persistPreferences({
        appearance: { [key]: value } as Partial<NotebookAppearance>,
      });
    },
    [appearance, persistPreferences]
  );

  const handleContentStyleChange = useCallback(
    (value: NotebookContentStyle) => {
      setContentStyle(value);
      void persistPreferences({ contentStyle: value });
    },
    [persistPreferences]
  );

  const handleCreateEntry = useCallback(async () => {
    if (!term.trim() || !definition.trim() || !selectedLessonId) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/notebook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: selectedCourseId,
          lessonId: selectedLessonId,
          term,
          definition,
          source: "manual",
          contentStyle,
          appearance,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as CreateEntryResponse;
      if (data.preferences.contentStyle) {
        setContentStyle(data.preferences.contentStyle);
      }
      setAppearance(data.preferences.appearance);
      setTerm("");
      setDefinition("");
      await loadNotebook(selectedCourseId, search);
    } finally {
      setSubmitting(false);
    }
  }, [
    appearance,
    contentStyle,
    definition,
    loadNotebook,
    search,
    selectedCourseId,
    selectedLessonId,
    term,
  ]);

  const applyMutationResponse = useCallback((data: NotebookMutationResponse) => {
    if (Array.isArray(data.entries)) {
      setEntries(data.entries);
    }
    if (typeof data.totalEntries === "number") {
      setTotalEntries(data.totalEntries);
    }
    if (Array.isArray(data.duplicateTerms)) {
      setDuplicateTerms(data.duplicateTerms);
    }
  }, []);

  const handleDeleteEntry = useCallback(
    async (entryId: string) => {
      const res = await fetch("/api/notebook", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_entry",
          courseId: selectedCourseId,
          entryId,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as NotebookMutationResponse;
      applyMutationResponse(data);
    },
    [applyMutationResponse, selectedCourseId]
  );

  const handleSetPinned = useCallback(
    async (entryId: string, pinned: boolean) => {
      const res = await fetch("/api/notebook", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_pin",
          courseId: selectedCourseId,
          entryId,
          pinned,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as NotebookMutationResponse;
      applyMutationResponse(data);
    },
    [applyMutationResponse, selectedCourseId]
  );

  const startEditEntry = useCallback((entry: NotebookEntry) => {
    setEditingEntryId(entry.id);
    setEditTerm(entry.term);
    setEditDefinition(entry.definition);
  }, []);

  const cancelEditEntry = useCallback(() => {
    setEditingEntryId(null);
    setEditTerm("");
    setEditDefinition("");
  }, []);

  const handleSaveEditedEntry = useCallback(async () => {
    if (!editingEntryId || !editTerm.trim() || !editDefinition.trim()) return;
    const res = await fetch("/api/notebook", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_entry",
        courseId: selectedCourseId,
        entryId: editingEntryId,
        lessonId: selectedLessonId,
        term: editTerm,
        definition: editDefinition,
      }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as NotebookMutationResponse;
    applyMutationResponse(data);
    cancelEditEntry();
  }, [
    applyMutationResponse,
    cancelEditEntry,
    editDefinition,
    editingEntryId,
    editTerm,
    selectedCourseId,
    selectedLessonId,
  ]);

  const handleMergeDuplicateGroup = useCallback(
    async (termGroup: { term: string; entries: NotebookEntry[] }) => {
      if (termGroup.entries.length < 2) return;
      const [primary, ...rest] = termGroup.entries;
      const res = await fetch("/api/notebook", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "merge_entries",
          courseId: selectedCourseId,
          primaryEntryId: primary.id,
          secondaryEntryIds: rest.map((entry) => entry.id),
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as NotebookMutationResponse;
      applyMutationResponse(data);
    },
    [applyMutationResponse, selectedCourseId]
  );

  return (
    <>
      <Button
        size="icon"
        onClick={handleOpenNotebook}
        className={cn(
          "size-8 cursor-pointer rounded-lg border border-brand/30 bg-brand/12 text-brand shadow-sm transition-colors hover:bg-brand/20",
          hasUnseenUpdates &&
            "animate-[pulse_1.8s_ease-in-out_infinite] border-brand/60 bg-brand text-brand-foreground shadow-[0_0_0_1px_rgba(93,64,255,0.15),0_0_20px_rgba(93,64,255,0.45)] hover:bg-brand"
        )}
        aria-label="Open notebook"
      >
        <NotebookPen className="size-4" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="!fixed !inset-0 !top-0 !left-0 !h-dvh !w-dvw !max-h-none !max-w-none !translate-x-0 !translate-y-0 overflow-hidden !rounded-none p-0">
          <DialogHeader className="border-b bg-gradient-to-r from-brand/8 to-blue-500/8 px-6 pt-5 pb-4">
            <DialogTitle className="flex items-center gap-2 text-lg tracking-tight">
              <BookOpenText className="size-5 text-brand" />
              Personalized Notebook
            </DialogTitle>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <DialogDescription>
                Organize your own notes by course and chapter, then style them like
                your personal study system.
              </DialogDescription>
              <div className="flex w-full max-w-sm items-center gap-2">
                <label className="relative block flex-1">
                  <Search className="pointer-events-none absolute top-2.5 left-2 size-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.currentTarget.value)}
                    className="h-9 pl-8"
                    placeholder="Search terms, definitions, chapters..."
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  className="cursor-pointer"
                  onClick={() => setIsSettingsOpen((prev) => !prev)}
                  aria-label="Notebook settings"
                >
                  <Settings2 className="size-4" />
                </Button>
              </div>
            </div>
          </DialogHeader>

          {isSettingsOpen && (
            <div className="absolute top-20 right-5 z-40 w-[23rem] rounded-xl border bg-popover p-4 shadow-xl">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <Palette className="size-4 text-brand" />
                  Notebook settings
                </h3>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  className="cursor-pointer"
                  onClick={() => setIsSettingsOpen(false)}
                  aria-label="Close notebook settings"
                >
                  <X className="size-3.5" />
                </Button>
              </div>
              <div className="space-y-2">
                <LabeledSelect
                  label="Header color"
                  value={appearance.chapterHeaderColor}
                  onValueChange={(value) =>
                    handleAppearanceChange(
                      "chapterHeaderColor",
                      value as NotebookColor
                    )
                  }
                  options={COLOR_OPTIONS}
                />
                <LabeledSelect
                  label="Header weight"
                  value={appearance.chapterHeaderWeight}
                  onValueChange={(value) =>
                    handleAppearanceChange(
                      "chapterHeaderWeight",
                      value as NotebookWeight
                    )
                  }
                  options={WEIGHT_OPTIONS}
                />
                <LabeledSelect
                  label="Term color"
                  value={appearance.termColor}
                  onValueChange={(value) =>
                    handleAppearanceChange("termColor", value as NotebookColor)
                  }
                  options={COLOR_OPTIONS}
                />
                <LabeledSelect
                  label="Term decoration"
                  value={appearance.termDecoration}
                  onValueChange={(value) =>
                    handleAppearanceChange(
                      "termDecoration",
                      value as NotebookTermDecoration
                    )
                  }
                  options={TERM_DECORATION_OPTIONS}
                />
                <LabeledSelect
                  label="Body color"
                  value={appearance.bodyColor}
                  onValueChange={(value) =>
                    handleAppearanceChange("bodyColor", value as NotebookColor)
                  }
                  options={COLOR_OPTIONS}
                />
                <LabeledSelect
                  label="Body font"
                  value={appearance.bodyFontFamily}
                  onValueChange={(value) =>
                    handleAppearanceChange(
                      "bodyFontFamily",
                      value as NotebookFontFamily
                    )
                  }
                  options={FONT_OPTIONS}
                />
                <LabeledSelect
                  label="Writing style"
                  value={contentStyle}
                  onValueChange={(value) =>
                    handleContentStyleChange(value as NotebookContentStyle)
                  }
                  options={STYLE_OPTIONS}
                />
                {savingAppearance && (
                  <p className="text-[11px] text-muted-foreground">
                    Saving style preferences...
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="grid h-[calc(100dvh-116px)] min-h-0 grid-cols-1 lg:grid-cols-[18rem_minmax(0,1fr)_22rem]">
            <aside className="min-h-0 border-r bg-muted/25 px-4 py-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {navLevel === "courses" ? "Courses" : "Chapters"}
                </h3>
                {navLevel === "chapters" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="cursor-pointer"
                    onClick={() => setNavLevel("courses")}
                  >
                    <ArrowLeft className="size-3.5" />
                    Back
                  </Button>
                )}
              </div>
              <div className="space-y-2 overflow-y-auto pr-1">
                {navLevel === "courses" ? (
                  availableCourses.map((courseSummary, idx) => (
                    <button
                      key={courseSummary.id}
                      type="button"
                      onClick={() => void openCourse(courseSummary.id)}
                      className={cn(
                        "w-full cursor-pointer rounded-xl border bg-background px-3 py-2 text-left transition-all hover:bg-muted",
                        selectedCourseId === courseSummary.id &&
                          "border-brand/50 bg-brand/10"
                      )}
                    >
                      <p className="text-[11px] font-medium text-muted-foreground">
                        Course {idx + 1}
                      </p>
                      <p className="truncate text-sm font-semibold">
                        {courseSummary.title}
                      </p>
                    </button>
                  ))
                ) : (
                  selectedCourse.lessons.map((chapter, idx) => (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => setSelectedLessonId(chapter.id)}
                      className={cn(
                        "w-full cursor-pointer rounded-xl border bg-background px-3 py-2 text-left transition-all hover:bg-muted",
                        selectedLessonId === chapter.id &&
                          "border-brand/50 bg-brand/10"
                      )}
                    >
                      <p className="text-[11px] text-muted-foreground">
                        Chapter {idx + 1}
                      </p>
                      <p className="line-clamp-2 text-sm font-medium">
                        {chapter.title}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </aside>

            <main className="min-h-0 overflow-y-auto px-6 py-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">
                    {activeCourseSummary?.title ?? selectedCourse.title}
                  </p>
                  <h2
                    className={cn(
                      "text-2xl tracking-tight",
                      getWeightClass(appearance.chapterHeaderWeight),
                      getColorClass(appearance.chapterHeaderColor)
                    )}
                  >
                    {selectedLesson?.title ?? "Select a chapter"}
                  </h2>
                </div>
                <div className="text-xs text-muted-foreground">
                  {loading
                    ? "Loading..."
                    : `${chapterEntries.length} chapter result${chapterEntries.length === 1 ? "" : "s"} · ${totalEntries} total`}
                </div>
              </div>

              <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
                {selectedCourse.lessons.map((chapter, idx) => (
                  <button
                    key={chapter.id}
                    type="button"
                    className={cn(
                      "shrink-0 cursor-pointer rounded-full border px-3 py-1.5 text-xs transition-colors",
                      selectedLessonId === chapter.id
                        ? "border-brand/50 bg-brand/10 text-brand"
                        : "border-border bg-background text-muted-foreground hover:bg-muted"
                    )}
                    onClick={() => setSelectedLessonId(chapter.id)}
                  >
                    {idx + 1}. {chapter.title}
                  </button>
                ))}
              </div>

              {chapterEntries.length === 0 ? (
                <div className="rounded-xl border border-dashed p-8 text-sm text-muted-foreground">
                  No notes in this chapter yet. Add one from the right panel, or
                  switch chapter from the left.
                </div>
              ) : (
                <VirtualizedEntries
                  entries={chapterEntries}
                  appearance={appearance}
                  onDeleteEntry={handleDeleteEntry}
                  onEditEntry={startEditEntry}
                  onSetPinned={handleSetPinned}
                />
              )}
            </main>

            <aside className="min-h-0 overflow-y-auto border-l px-5 py-5">
              <div className="space-y-4">
                <div className="rounded-xl border bg-card p-3">
                  <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold">
                    <BookMarked className="size-4 text-brand" />
                    Add Note
                  </h3>
                  <div className="space-y-2">
                    <LabeledSelect
                      label="Chapter"
                      value={selectedLessonId}
                      onValueChange={(value) => setSelectedLessonId(value ?? "")}
                      options={selectedCourse.lessons.map((chapter) => ({
                        id: chapter.id,
                        label: chapter.title,
                      }))}
                    />
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">Term</p>
                      <Input
                        value={term}
                        onChange={(e) => setTerm(e.currentTarget.value)}
                        placeholder="e.g. Mock"
                      />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-muted-foreground">Definition</p>
                      <Textarea
                        value={definition}
                        onChange={(e) => setDefinition(e.currentTarget.value)}
                        className="min-h-24"
                        placeholder="Write the definition in your own words..."
                      />
                    </div>
                    <Button
                      onClick={handleCreateEntry}
                      disabled={
                        submitting ||
                        !term.trim() ||
                        !definition.trim() ||
                        !selectedLessonId
                      }
                      className="w-full cursor-pointer"
                    >
                      {submitting ? "Saving..." : "Save to chapter notebook"}
                    </Button>
                  </div>
                </div>

                {editingEntryId && (
                  <div className="rounded-xl border bg-card p-3">
                    <h3 className="mb-3 flex items-center gap-1.5 text-sm font-semibold">
                      <Edit3 className="size-4 text-brand" />
                      Edit entry
                    </h3>
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <p className="text-xs text-muted-foreground">Term</p>
                        <Input
                          value={editTerm}
                          onChange={(e) => setEditTerm(e.currentTarget.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs text-muted-foreground">Definition</p>
                        <Textarea
                          value={editDefinition}
                          onChange={(e) =>
                            setEditDefinition(e.currentTarget.value)
                          }
                          className="min-h-20"
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button
                          className="flex-1 cursor-pointer"
                          onClick={handleSaveEditedEntry}
                          disabled={!editTerm.trim() || !editDefinition.trim()}
                        >
                          Save edits
                        </Button>
                        <Button
                          variant="outline"
                          className="cursor-pointer"
                          onClick={cancelEditEntry}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {duplicateTerms.length > 0 && (
                  <div className="rounded-xl border bg-card p-3">
                    <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                      <GitMerge className="size-4 text-brand" />
                      Duplicate terms
                    </h3>
                    <div className="space-y-2">
                      {duplicateTerms.slice(0, 4).map((group) => (
                        <div
                          key={group.term.toLowerCase()}
                          className="rounded-lg border border-border/70 px-2.5 py-2"
                        >
                          <p className="text-xs font-medium">
                            {group.term} ({group.entries.length})
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Appears in multiple chapters.
                          </p>
                          <Button
                            size="xs"
                            variant="outline"
                            className="mt-2 cursor-pointer"
                            onClick={() => handleMergeDuplicateGroup(group)}
                          >
                            Merge into newest
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

            </aside>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function LabeledSelect({
  label,
  value,
  onValueChange,
  options,
}: {
  label: string;
  value: string;
  onValueChange: (value: string | null) => void;
  options: Array<{ id: string; label: string }>;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function VirtualizedEntries({
  entries,
  appearance,
  onEditEntry,
  onDeleteEntry,
  onSetPinned,
}: {
  entries: NotebookEntry[];
  appearance: NotebookAppearance;
  onEditEntry: (entry: NotebookEntry) => void;
  onDeleteEntry: (entryId: string) => void;
  onSetPinned: (entryId: string, pinned: boolean) => void;
}) {
  const ITEM_HEIGHT = 152;
  const OVERSCAN = 4;
  const [containerHeight, setContainerHeight] = useState(480);
  const [scrollTop, setScrollTop] = useState(0);

  const sortedEntries = useMemo(
    () =>
      [...entries].sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      }),
    [entries]
  );

  const totalHeight = sortedEntries.length * ITEM_HEIGHT;
  const visibleCount = Math.ceil(containerHeight / ITEM_HEIGHT) + OVERSCAN * 2;
  const startIndex = Math.max(0, Math.floor(scrollTop / ITEM_HEIGHT) - OVERSCAN);
  const endIndex = Math.min(sortedEntries.length, startIndex + visibleCount);
  const visibleEntries = sortedEntries.slice(startIndex, endIndex);

  return (
    <div
      className="h-[58dvh] overflow-y-auto"
      onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}
      ref={(node) => {
        if (!node) return;
        const nextHeight = node.clientHeight;
        if (nextHeight !== containerHeight) setContainerHeight(nextHeight);
      }}
    >
      <div style={{ height: totalHeight, position: "relative" }}>
        {visibleEntries.map((entry, index) => {
          const absoluteIndex = startIndex + index;
          const top = absoluteIndex * ITEM_HEIGHT;
          return (
            <article
              key={entry.id}
              className="absolute right-0 left-0 rounded-xl border bg-card px-4 py-3 shadow-xs"
              style={{ top, height: ITEM_HEIGHT - 8 }}
            >
              <div className="mb-1 flex items-start justify-between gap-2">
                <h3
                  className={cn(
                    "line-clamp-1 text-base",
                    getColorClass(appearance.termColor),
                    appearance.termDecoration === "underline" &&
                      "underline underline-offset-4"
                  )}
                >
                  {entry.term}
                </h3>
                <div className="flex items-center gap-1">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    className="cursor-pointer"
                    onClick={() => onSetPinned(entry.id, !entry.pinned)}
                    aria-label={entry.pinned ? "Unpin entry" : "Pin entry"}
                  >
                    {entry.pinned ? (
                      <Pin className="size-3.5 text-brand" />
                    ) : (
                      <PinOff className="size-3.5" />
                    )}
                  </Button>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    className="cursor-pointer"
                    onClick={() => onEditEntry(entry)}
                    aria-label="Edit entry"
                  >
                    <Edit3 className="size-3.5" />
                  </Button>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    className="cursor-pointer text-destructive hover:text-destructive"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label="Delete entry"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
              <p className="mb-1 text-[11px] uppercase text-muted-foreground">
                {entry.lessonTitle}
              </p>
              <p
                className={cn(
                  "line-clamp-3 text-sm leading-relaxed",
                  getColorClass(appearance.bodyColor),
                  getFontClass(appearance.bodyFontFamily)
                )}
              >
                {entry.definition}
              </p>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function getColorClass(color: NotebookColor): string {
  if (color === "brand") return "text-brand";
  if (color === "blue") return "text-blue-600";
  if (color === "violet") return "text-violet-600";
  if (color === "emerald") return "text-emerald-600";
  return "text-rose-600";
}

function getWeightClass(weight: NotebookWeight): string {
  if (weight === "medium") return "font-medium";
  if (weight === "semibold") return "font-semibold";
  return "font-bold";
}

function getFontClass(fontFamily: NotebookFontFamily): string {
  if (fontFamily === "serif") return "font-serif";
  if (fontFamily === "mono") return "font-mono";
  return "font-sans";
}
