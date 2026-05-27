import { promises as fs } from "node:fs";
import path from "node:path";

export type NotebookContentStyle = "short" | "long" | "simple" | "complex";
export type NotebookEntrySource = "manual" | "assistant";

export type NotebookVerification = {
  status: "ok" | "needs-improvement";
  feedback: string;
  suggestedDefinition?: string;
};

export type NotebookEntry = {
  id: string;
  term: string;
  definition: string;
  courseId: string;
  lessonId: string;
  lessonTitle: string;
  source: NotebookEntrySource;
  createdAt: string;
  updatedAt: string;
  verification: NotebookVerification;
};

export type NotebookPreferences = {
  contentStyle: NotebookContentStyle | null;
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
};

const NOTEBOOK_DIR = path.join(process.cwd(), "data", "notebooks");

function notebookPath(courseId: string): string {
  return path.join(NOTEBOOK_DIR, `${courseId}.json`);
}

function emptyNotebook(courseId: string): Notebook {
  return {
    courseId,
    entries: [],
    preferences: { contentStyle: null },
    updatedAt: new Date(0).toISOString(),
  };
}

function normalizeNotebook(courseId: string, parsed: Partial<Notebook>): Notebook {
  return {
    courseId,
    entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    preferences: {
      contentStyle:
        parsed.preferences?.contentStyle === "short" ||
        parsed.preferences?.contentStyle === "long" ||
        parsed.preferences?.contentStyle === "simple" ||
        parsed.preferences?.contentStyle === "complex"
          ? parsed.preferences.contentStyle
          : null,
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

function verifyEntry(term: string, definition: string): NotebookVerification {
  const lowerDefinition = definition.toLowerCase();
  const lowerTerm = term.toLowerCase();
  const wordCount = definition.split(/\s+/).filter(Boolean).length;

  const issues: string[] = [];
  if (wordCount < 8) issues.push("Add a bit more detail.");
  if (!lowerDefinition.includes(lowerTerm)) {
    issues.push(`Mention "${term}" directly in the definition.`);
  }
  if (!/[.!?]$/.test(definition)) {
    issues.push("Finish with punctuation for readability.");
  }

  if (issues.length === 0) {
    return {
      status: "ok",
      feedback: "Looks accurate and clear. Nice note.",
    };
  }

  const normalized = /[.!?]$/.test(definition) ? definition : `${definition}.`;
  const suggestion = `${term} is ${normalized.replace(/^[A-Z]/, (c) =>
    c.toLowerCase()
  )}`;

  return {
    status: "needs-improvement",
    feedback: issues.join(" "),
    suggestedDefinition: suggestion,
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
  const verification = verifyEntry(term, definition);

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
  preferences: Partial<NotebookPreferences>
): Promise<Notebook> {
  const notebook = await readNotebook(courseId);
  const next: Notebook = {
    ...notebook,
    preferences: {
      ...notebook.preferences,
      ...preferences,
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
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit);
  }

  return notebook.entries
    .map((entry) => ({ entry, score: scoreEntry(entry, trimmed) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => {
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
