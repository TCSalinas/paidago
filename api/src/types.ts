export type UserRole = "student" | "teacher" | "admin";
export type TrackId = "1m" | "2m" | "3m" | "4m" | "paes-m1" | "paes-m2";
export type AxisId = "numeros" | "algebra_funciones" | "geometria" | "probabilidad_estadistica";
export type ModuleStatus = "published" | "in_progress" | "coming_soon" | "draft" | "hidden";
export type ModuleKind = "module" | "simulacro" | "extra";
export type QuestionType = "multiple_choice" | "data_sufficiency" | "graph_choice" | "open_ended";
export type ExerciseDifficulty = "basica" | "media" | "alta";
export type ExerciseStatus = "draft" | "published" | "archived";
export type ExerciseSourceOrigin = "seed" | "admin_manual" | "ingested" | "ai_isomorphic" | "agent_verified";
export type IngestionInputFormat = "latex" | "json" | "markdown" | "text" | "pdf" | "image";

export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  ALLOWED_ORIGINS: string;
  APP_URL: string;
  ADMIN_EMAILS?: string;
  JWT_SECRET?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  INGEST_API_KEY?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  PDF_BUCKET?: R2Bucket;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  preferredTrack: string;
  courseLevel: string;
  cohortCode: string | null;
  isActive: boolean;
  createdAt?: string;
  lastLoginAt?: string | null;
}

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  exp: number;
  iat: number;
}

export type InlineNode =
  | { type: "text"; value: string }
  | { type: "math_inline"; tex: string }
  | { type: "bold"; children: InlineNode[] }
  | { type: "italic"; children: InlineNode[] }
  | { type: "underline"; children: InlineNode[] }
  | { type: "code"; value: string }
  | { type: "tag"; value: string };

export interface TableCell {
  colspan: number;
  content: InlineNode[];
}

export type CalloutVariant =
  | "estratega"
  | "definicion"
  | "atajo"
  | "demretip"
  | "puenteMdos"
  | "panorama"
  | "procedimiento"
  | "ojoerror"
  | "instrucciones"
  | "suficienciabox";

export type ContentBlock =
  | { type: "paragraph"; content: InlineNode[] }
  | { type: "math_display"; tex: string }
  | { type: "subheading"; title: string }
  | { type: "callout"; variant: CalloutVariant; title: string; blocks: ContentBlock[] }
  | { type: "example"; title: string; blocks: ContentBlock[] }
  | { type: "list"; ordered: boolean; listStyle: string; items: ContentBlock[][] }
  | { type: "table"; align: string[]; headers: TableCell[]; rows: TableCell[][] }
  | {
      type: "figure";
      id: string;
      src: string | null;
      width: number;
      height: number;
      aspectRatio: number;
      tier: string;
      fallback: boolean;
      caption?: string;
    };

export interface LessonSection {
  id: string;
  title: string;
  blocks: ContentBlock[];
}

export interface LessonData {
  sty: string;
  kicker: string;
  title: string;
  subtitle: string;
  introBlocks: ContentBlock[];
  sections: LessonSection[];
}

export interface QuestionOption {
  key: string;
  content: InlineNode[];
}

export interface QuestionItem {
  number: number;
  section: string;
  rawMeta: string;
  questionType: QuestionType;
  promptBlocks: ContentBlock[];
  options: QuestionOption[];
  correctAnswer: string | null;
  solutionSummary: InlineNode[];
  skill: string;
  skillDetail: string;
  source: string;
  solutionBlocks: ContentBlock[];
}

export interface PracticeMeta {
  sty: string;
  kicker: string;
  title: string;
  subtitle: string;
  introBlocks: ContentBlock[];
}

export interface PracticeData extends PracticeMeta {
  questions: QuestionItem[];
}

export interface PdfPaths {
  lesson?: string;
  guide?: string;
  solution?: string;
}

export interface ModuleStats {
  lessonSections: number;
  questionCount: number;
  hasDataSufficiency: boolean;
  hasOpenEnded: boolean;
  figureCount: number;
}

export interface ManifestModule {
  id: string;
  trackId: TrackId;
  axisId: AxisId;
  unitNumber?: number | null;
  order: number;
  code: string;
  title: string;
  subtitle: string;
  oas: string[];
  kind: ModuleKind;
  estimatedMinutes?: number;
  status: ModuleStatus;
  hasLesson: boolean;
  hasPractice: boolean;
  relatedModules: string[];
  pdfPaths: PdfPaths;
  sectionTitles: string[];
  stats: ModuleStats;
}

export interface AxisInfo {
  id: AxisId;
  name: string;
  shortName: string;
  order: number;
}

export interface TrackInfo {
  id: TrackId;
  category: "media" | "paes";
  name: string;
  fullName: string;
  shortLabel: string;
  description: string;
  order: number;
  sourceDir?: string;
}

export interface Manifest {
  version: string;
  brand: string;
  axes: AxisInfo[];
  tracks: TrackInfo[];
  modules: ManifestModule[];
  summary: {
    publishedModules: number;
    comingSoonModules: number;
    totalQuestions: number;
    totalFigures: number;
    uniqueFigures: number;
    processedTexFiles: number;
  };
}

export interface ModuleDetail {
  id: string;
  trackId: TrackId;
  axisId: AxisId;
  unitNumber?: number | null;
  order: number;
  code: string;
  title: string;
  subtitle: string;
  oas: string[];
  kind: ModuleKind;
  estimatedMinutes: number;
  status: ModuleStatus;
  relatedModules: string[];
  pdfPaths: PdfPaths;
  stats: ModuleStats;
  lesson: LessonData | null;
  practice: PracticeData | null;
}

export interface ExerciseRecord {
  id: string;
  moduleId: string | null;
  trackId: string;
  axisId: string;
  oaCodes: string[];
  skill: string;
  questionType: QuestionType;
  difficulty: ExerciseDifficulty;
  questionNumber: number | null;
  sectionLabel: string;
  promptLatex: string;
  promptBlocks: ContentBlock[];
  options: QuestionOption[];
  correctAnswer: string | null;
  solutionSummaryLatex: string;
  solutionBlocks: ContentBlock[];
  distractorErrors: Record<string, string>;
  tags: string[];
  sourceOrigin: ExerciseSourceOrigin;
  sourceLabel: string;
  parentExerciseId: string | null;
  status: ExerciseStatus;
  verifiedByPython: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}
