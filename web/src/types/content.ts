export type TrackId = "1m" | "2m" | "3m" | "4m" | "paes-m1" | "paes-m2";
export type TrackCategory = "media" | "paes";
export type AxisId = "numeros" | "algebra_funciones" | "geometria" | "probabilidad_estadistica";
export type ModuleStatus = "published" | "in_progress" | "coming_soon" | "draft" | "hidden";
export type ModuleKind = "module" | "simulacro" | "extra";

export interface AxisInfo {
  id: AxisId;
  name: string;
  shortName: string;
  order: number;
}

export interface TrackInfo {
  id: TrackId;
  category: TrackCategory;
  name: string;
  fullName: string;
  shortLabel: string;
  description: string;
  order: number;
  sourceDir?: string;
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

export type QuestionType = "multiple_choice" | "data_sufficiency" | "graph_choice" | "open_ended";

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

export interface PracticeData {
  sty: string;
  kicker: string;
  title: string;
  subtitle: string;
  introBlocks: ContentBlock[];
  questions: QuestionItem[];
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

/* Estado de progreso del estudiante (localStorage y Cloudflare D1) */
export interface ModuleProgress {
  moduleId: string;
  trackId: TrackId;
  axisId: AxisId;
  lessonCompleted: boolean;
  lessonCompletedAt: string | null;
  guideCompleted: boolean;
  bestScorePct: number | null;
  lastAccessedAt: string;
}

export type SelfEval = "mastered" | "doubt" | "review";

export interface AttemptAnswer {
  questionKey: string;
  selected: string | null;
  correct: string | null;
  skill: string;
  isCorrect: boolean;
  selfEval?: SelfEval;
}

export interface QuizAttempt {
  id: string;
  moduleId: string;
  trackId: TrackId;
  axisId: AxisId;
  mode: "practice" | "simulacro" | "error_review";
  totalQuestions: number;
  correctCount: number;
  scorePct: number;
  durationSeconds: number;
  answers: AttemptAnswer[];
  skillBreakdown: Record<string, [number, number]>;
  completedAt: string;
}

export interface ErrorBankItem {
  questionKey: string;
  moduleId: string;
  trackId: TrackId;
  axisId: AxisId;
  skill: string;
  lastWrongAnswer: string | null;
  wrongCount: number;
  resolved: boolean;
  lastSeenAt: string;
  resolvedAt?: string | null;
}

export interface BookmarkItem {
  itemKey: string;
  itemType: "lesson" | "question";
  moduleId: string;
  label: string;
  createdAt?: string;
}

export interface ActivityDay {
  studyDate: string;
  actionsCount: number;
  minutesSpent?: number;
}

export interface StudyState {
  version: 1;
  progress: Record<string, ModuleProgress>;
  attempts: QuizAttempt[];
  errors: Record<string, ErrorBankItem>;
  bookmarks: Record<string, BookmarkItem>;
  activity: Record<string, ActivityDay>;
  lastVisited: { moduleId: string; route: string; label: string; at: string } | null;
}

export type UserRole = "student" | "teacher" | "admin";

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  preferredTrack: string;
  courseLevel?: string;
  cohortCode?: string | null;
  isActive?: boolean;
  createdAt?: string;
  lastLoginAt?: string | null;
}
