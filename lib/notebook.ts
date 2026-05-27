import { promises as fs } from "node:fs";
import path from "node:path";

export type NotebookContentStyle = "short" | "long" | "simple" | "complex";
export type NotebookEntrySource = "manual" | "assistant";
export type NotebookColor = "brand" | "blue" | "violet" | "emerald" | "rose";
export type NotebookWeight = "medium" | "semibold" | "bold";
export type NotebookTermDecoration = "none" | "underline";
export type NotebookFontFamily = "sans" | "serif" | "mono";

export type NotebookVerification = {
  status: "ok";
  feedback: string;
};

export type NotebookEntry = {
  id: string;
  term: string;
  definition: string;
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  source: NotebookEntrySource;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  verification: NotebookVerification;
};

export type NotebookPreferences = {
  contentStyle: NotebookContentStyle | null;
  appearance: {
    chapterHeaderColor: NotebookColor;
    chapterHeaderWeight: NotebookWeight;
    termColor: NotebookColor;
    termDecoration: NotebookTermDecoration;
    bodyColor: NotebookColor;
    bodyFontFamily: NotebookFontFamily;
  };
};

export type Notebook = {
  courseId: string;
  entries: NotebookEntry[];
  preferences: NotebookPreferences;
  updatedAt: string;
};

type AddNotebookEntryInput = {
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  term: string;
  definition: string;
  source: NotebookEntrySource;
  verificationOverride?: NotebookVerification;
};

const NOTEBOOK_DIR = path.join(process.cwd(), "data", "notebooks");

function notebookPath(courseId: string): string {
  return path.join(NOTEBOOK_DIR, `${courseId}.json`);
}

function emptyNotebook(courseId: string): Notebook {
  return {
    courseId,
    entries: [],
    preferences: {
      contentStyle: null,
      appearance: {
        chapterHeaderColor: "blue",
        chapterHeaderWeight: "bold",
        termColor: "brand",
        termDecoration: "underline",
        bodyColor: "rose",
        bodyFontFamily: "sans",
      },
    },
    updatedAt: new Date(0).toISOString(),
  };
}

function normalizeColor(value: unknown): NotebookColor | null {
  return value === "brand" ||
    value === "blue" ||
    value === "violet" ||
    value === "emerald" ||
    value === "rose"
    ? value
    : null;
}

function normalizeWeight(value: unknown): NotebookWeight | null {
  return value === "medium" || value === "semibold" || value === "bold"
    ? value
    : null;
}

function normalizeTermDecoration(value: unknown): NotebookTermDecoration | null {
  return value === "none" || value === "underline" ? value : null;
}

function normalizeFontFamily(value: unknown): NotebookFontFamily | null {
  return value === "sans" || value === "serif" || value === "mono"
    ? value
    : null;
}

function normalizeNotebook(courseId: string, parsed: Partial<Notebook>): Notebook {
  const defaults = emptyNotebook(courseId);
  return {
    courseId,
    entries: Array.isArray(parsed.entries)
      ? parsed.entries.map((entry) => ({
          ...entry,
          pinned: Boolean(entry.pinned),
        }))
      : [],
    preferences: {
      contentStyle:
        parsed.preferences?.contentStyle === "short" ||
        parsed.preferences?.contentStyle === "long" ||
        parsed.preferences?.contentStyle === "simple" ||
        parsed.preferences?.contentStyle === "complex"
          ? parsed.preferences.contentStyle
          : null,
      appearance: {
        chapterHeaderColor:
          normalizeColor(parsed.preferences?.appearance?.chapterHeaderColor) ??
          defaults.preferences.appearance.chapterHeaderColor,
        chapterHeaderWeight:
          normalizeWeight(parsed.preferences?.appearance?.chapterHeaderWeight) ??
          defaults.preferences.appearance.chapterHeaderWeight,
        termColor:
          normalizeColor(parsed.preferences?.appearance?.termColor) ??
          defaults.preferences.appearance.termColor,
        termDecoration:
          normalizeTermDecoration(parsed.preferences?.appearance?.termDecoration) ??
          defaults.preferences.appearance.termDecoration,
        bodyColor:
          normalizeColor(parsed.preferences?.appearance?.bodyColor) ??
          defaults.preferences.appearance.bodyColor,
        bodyFontFamily:
          normalizeFontFamily(parsed.preferences?.appearance?.bodyFontFamily) ??
          defaults.preferences.appearance.bodyFontFamily,
      },
    },
    updatedAt: parsed.updatedAt ?? new Date(0).toISOString(),
  };
}

function sanitizeTerm(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

function sanitizeDefinition(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

function verifyEntry(): NotebookVerification {
  return {
    status: "ok",
    feedback: "Saved.",
  };
}

function scoreEntry(entry: NotebookEntry, query: string): number {
  const q = query.toLowerCase();
  const term = entry.term.toLowerCase();
  const definition = entry.definition.toLowerCase();
  const lessonTitle = entry.lessonTitle.toLowerCase();

  if (term === q) return 100;
  if (term.startsWith(q)) return 80;
  if (term.includes(q)) return 60;
  if (definition.includes(q)) return 35;
  if (lessonTitle.includes(q)) return 20;
  return 0;
}

async function ensureDir(): Promise<void> {
  await fs.mkdir(NOTEBOOK_DIR, { recursive: true });
}

async function writeNotebook(notebook: Notebook): Promise<Notebook> {
  await ensureDir();
  const filePath = notebookPath(notebook.courseId);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(notebook, null, 2), "utf8");
  await fs.rename(tmpPath, filePath);
  return notebook;
}

export async function readNotebook(courseId: string): Promise<Notebook> {
  await ensureDir();
  const filePath = notebookPath(courseId);
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<Notebook>;
    return normalizeNotebook(courseId, parsed);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return emptyNotebook(courseId);
    }
    throw err;
  }
}

export async function addNotebookEntry(
  input: AddNotebookEntryInput
): Promise<{ notebook: Notebook; entry: NotebookEntry }> {
  const notebook = await readNotebook(input.courseId);
  const term = sanitizeTerm(input.term);
  const definition = sanitizeDefinition(input.definition);
  const now = new Date().toISOString();
  const verification = input.verificationOverride ?? verifyEntry();

  const existing = notebook.entries.find(
    (entry) =>
      entry.lessonId === input.lessonId &&
      entry.term.toLowerCase() === term.toLowerCase()
  );

  let nextEntries: NotebookEntry[];
  let entry: NotebookEntry;

  if (existing) {
    entry = {
      ...existing,
      term,
      definition,
      source: input.source,
      lessonTitle: input.lessonTitle,
      verification,
      pinned: existing.pinned,
      updatedAt: now,
    };
    nextEntries = notebook.entries.map((current) =>
      current.id === existing.id ? entry : current
    );
  } else {
    entry = {
      id: crypto.randomUUID(),
      term,
      definition,
      courseId: input.courseId,
      lessonId: input.lessonId,
      lessonTitle: input.lessonTitle,
      source: input.source,
      pinned: false,
      verification,
      createdAt: now,
      updatedAt: now,
    };
    nextEntries = [entry, ...notebook.entries];
  }

  const nextNotebook: Notebook = {
    ...notebook,
    entries: nextEntries,
    updatedAt: now,
  };

  return { notebook: await writeNotebook(nextNotebook), entry };
}

export async function updateNotebookPreferences(
  courseId: string,
  preferences: {
    contentStyle?: NotebookContentStyle | null;
    appearance?: Partial<NotebookPreferences["appearance"]>;
  }
): Promise<Notebook> {
  const notebook = await readNotebook(courseId);
  const next: Notebook = {
    ...notebook,
    preferences: {
      ...notebook.preferences,
      ...preferences,
      appearance: {
        ...notebook.preferences.appearance,
        ...preferences.appearance,
      },
    },
    updatedAt: new Date().toISOString(),
  };
  return writeNotebook(next);
}

export function searchNotebookEntries(
  notebook: Notebook,
  query: string,
  limit = 50
): NotebookEntry[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [...notebook.entries]
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      })
      .slice(0, limit);
  }

  return notebook.entries
    .map((entry) => ({ entry, score: scoreEntry(entry, trimmed) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (a.entry.pinned !== b.entry.pinned) return a.entry.pinned ? -1 : 1;
      if (a.score !== b.score) return b.score - a.score;
      return b.entry.updatedAt.localeCompare(a.entry.updatedAt);
    })
    .slice(0, limit)
    .map((item) => item.entry);
}

export function notebookPreferenceInstruction(
  style: NotebookContentStyle | null
): string | null {
  if (!style) return null;
  if (style === "short") {
    return "Learner prefers concise notebook wording.";
  }
  if (style === "long") {
    return "Learner prefers detailed notebook wording.";
  }
  if (style === "simple") {
    return "Learner prefers simple, beginner-friendly notebook wording.";
  }
  return "Learner prefers deeper, advanced notebook wording.";
}

type UpdateNotebookEntryInput = {
  courseId: string;
  entryId: string;
  term?: string;
  definition?: string;
  lessonId?: string;
  lessonTitle?: string;
  verificationOverride?: NotebookVerification;
};

export async function updateNotebookEntry(
  input: UpdateNotebookEntryInput
): Promise<{ notebook: Notebook; entry: NotebookEntry | null }> {
  const notebook = await readNotebook(input.courseId);
  const existing = notebook.entries.find((entry) => entry.id === input.entryId);
  if (!existing) return { notebook, entry: null };

  const nextTerm = input.term ? sanitizeTerm(input.term) : existing.term;
  const nextDefinition = input.definition
    ? sanitizeDefinition(input.definition)
    : existing.definition;
  const nextVerification =
    input.verificationOverride ?? verifyEntry();

  const updated: NotebookEntry = {
    ...existing,
    term: nextTerm,
    definition: nextDefinition,
    lessonId: input.lessonId ?? existing.lessonId,
    lessonTitle: input.lessonTitle ?? existing.lessonTitle,
    verification: nextVerification,
    updatedAt: new Date().toISOString(),
  };

  const nextNotebook: Notebook = {
    ...notebook,
    entries: notebook.entries.map((entry) =>
      entry.id === input.entryId ? updated : entry
    ),
    updatedAt: new Date().toISOString(),
  };

  return { notebook: await writeNotebook(nextNotebook), entry: updated };
}

export async function deleteNotebookEntry(
  courseId: string,
  entryId: string
): Promise<Notebook> {
  const notebook = await readNotebook(courseId);
  const nextNotebook: Notebook = {
    ...notebook,
    entries: notebook.entries.filter((entry) => entry.id !== entryId),
    updatedAt: new Date().toISOString(),
  };
  return writeNotebook(nextNotebook);
}

export async function setNotebookEntryPinned(
  courseId: string,
  entryId: string,
  pinned: boolean
): Promise<{ notebook: Notebook; entry: NotebookEntry | null }> {
  const notebook = await readNotebook(courseId);
  const existing = notebook.entries.find((entry) => entry.id === entryId);
  if (!existing) return { notebook, entry: null };
  const updated: NotebookEntry = {
    ...existing,
    pinned,
    updatedAt: new Date().toISOString(),
  };
  const nextNotebook: Notebook = {
    ...notebook,
    entries: notebook.entries.map((entry) =>
      entry.id === entryId ? updated : entry
    ),
    updatedAt: new Date().toISOString(),
  };
  return { notebook: await writeNotebook(nextNotebook), entry: updated };
}

export type DuplicateNotebookTermGroup = {
  term: string;
  entries: NotebookEntry[];
};

export function duplicateNotebookTerms(notebook: Notebook): DuplicateNotebookTermGroup[] {
  const groups = new Map<string, NotebookEntry[]>();
  for (const entry of notebook.entries) {
    const key = entry.term.toLowerCase().trim();
    const current = groups.get(key) ?? [];
    current.push(entry);
    groups.set(key, current);
  }
  return [...groups.entries()]
    .filter(([, entries]) => entries.length > 1)
    .map(([, entries]) => ({
      term: entries[0]?.term ?? "",
      entries: [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    }));
}

export async function mergeNotebookEntries(
  courseId: string,
  primaryEntryId: string,
  secondaryEntryIds: string[]
): Promise<{ notebook: Notebook; mergedEntry: NotebookEntry | null }> {
  const notebook = await readNotebook(courseId);
  const primary = notebook.entries.find((entry) => entry.id === primaryEntryId);
  if (!primary) return { notebook, mergedEntry: null };
  const secondaries = notebook.entries.filter((entry) =>
    secondaryEntryIds.includes(entry.id)
  );
  const mergedDefinitions = [primary.definition, ...secondaries.map((s) => s.definition)]
    .filter(Boolean)
    .join(" ");
  const mergedText = mergedDefinitions
    .split(/[.?!]\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .reduce<string[]>((acc, sentence) => {
      if (!acc.some((existing) => existing.toLowerCase() === sentence.toLowerCase())) {
        acc.push(sentence);
      }
      return acc;
    }, [])
    .join(". ");

  const mergedDefinition = mergedText ? `${mergedText}.` : primary.definition;
  const mergedVerification = verifyEntry();
  const mergedEntry: NotebookEntry = {
    ...primary,
    definition: mergedDefinition,
    pinned: primary.pinned || secondaries.some((entry) => entry.pinned),
    verification: mergedVerification,
    updatedAt: new Date().toISOString(),
  };

  const secondarySet = new Set(secondaryEntryIds);
  const nextEntries = notebook.entries
    .filter((entry) => !secondarySet.has(entry.id))
    .map((entry) => (entry.id === primary.id ? mergedEntry : entry));

  const nextNotebook: Notebook = {
    ...notebook,
    entries: nextEntries,
    updatedAt: new Date().toISOString(),
  };
  return { notebook: await writeNotebook(nextNotebook), mergedEntry };
}
