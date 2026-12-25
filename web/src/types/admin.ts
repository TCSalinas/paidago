import type { RemoteUserState } from "../lib/apiClient";
import type {
  AxisId,
  ContentBlock,
  LessonData,
  ModuleDetail,
  ModuleKind,
  ModuleStatus,
  QuestionOption,
  QuestionType,
  TrackId,
  UserRole,
} from "./content";

export interface AdminRecentAttempt {
  id: string;
  userId: string;
  studentName: string;
  studentEmail?: string;
  moduleId: string;
  trackId: string;
  mode: string;
  scorePct: number;
  correctCount: number;
  totalQuestions: number;
  completedAt: string;
}

export interface AdminIngestionBatch {
  id: string;
  title: string;
  inputFormat: IngestionFormat;
  rawExcerpt: string;
  itemsCreated: number;
  createdBy?: string | null;
  createdAt: string;
}

export interface AdminOverview {
  totalStudents: number;
  activeStudents: number;
  baseLessons: number;
  customLessons: number;
  overriddenLessons: number;
  draftLessons: number;
  publishedExercises: number;
  draftExercises: number;
  archivedExercises: number;
  verifiedExercises: number;
  attemptsLast7Days: number;
  ingestionBatches: number;
  activeCohorts: number;
  recentActivity: AdminRecentAttempt[];
  recentIngestions: AdminIngestionBatch[];
}

export interface AdminCohort {
  id: string;
  code: string;
  name: string;
  trackId: string;
  description: string;
  isActive: boolean;
  studentCount: number;
  createdAt: string;
}

export interface AdminStudentSummary {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  preferredTrack: string;
  courseLevel: string;
  cohortCode: string | null;
  isActive: boolean;
  adminNotes: string;
  createdAt: string;
  lastLoginAt: string | null;
  lessonsCompleted: number;
  attemptsCount: number;
  bestScorePct: number | null;
  avgScorePct: number | null;
  openErrorsCount: number;
  lastActivityAt: string | null;
}

export interface AdminStudentDetail {
  student: AdminStudentSummary;
  state: RemoteUserState;
}

export interface AdminLessonSummary {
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
  hasLesson: boolean;
  hasPractice: boolean;
  isOverridden: boolean;
  isCustom: boolean;
  version: number;
  updatedAt: string | null;
  exerciseCount: number;
  sectionCount: number;
}

export interface AdminModuleRevision {
  id: string;
  moduleId: string;
  version: number;
  changeNote: string;
  createdBy?: string | null;
  createdAt: string;
  snapshot?: unknown;
}

export interface AdminLessonDetailResponse {
  module: ModuleDetail;
  isOverridden: boolean;
  isCustom: boolean;
  version: number;
  revisions: AdminModuleRevision[];
}

export interface AdminCreateLessonInput {
  id?: string;
  trackId: TrackId;
  axisId: AxisId;
  unitNumber?: number | null;
  order?: number;
  code: string;
  title: string;
  subtitle: string;
  oas: string[];
  kind?: ModuleKind;
  estimatedMinutes?: number;
  status?: ModuleStatus;
  lesson?: LessonData;
  changeNote?: string;
}

export interface AdminUpdateLessonInput {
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
  lesson: LessonData | null;
  changeNote?: string;
}

export type ExerciseDifficulty = "basica" | "media" | "alta";
export type ExerciseStatus = "draft" | "published" | "archived";
export type ExerciseOrigin =
  | "seed"
  | "admin_manual"
  | "ingested"
  | "ai_isomorphic"
  | "agent_verified";

export interface AdminExerciseItem {
  id: string;
  moduleId: string | null;
  trackId: TrackId;
  axisId: AxisId;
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
  sourceOrigin: ExerciseOrigin;
  sourceLabel: string;
  parentExerciseId: string | null;
  status: ExerciseStatus;
  verifiedByPython: boolean;
  createdAt: string;
  updatedAt: string;
  similarityScore?: number;
  similarityReasons?: string[];
}

export interface AdminExerciseFilters {
  q?: string;
  track?: string;
  moduleId?: string;
  axis?: string;
  oa?: string;
  skill?: string;
  type?: string;
  difficulty?: string;
  status?: string;
  origin?: string;
  limit?: number;
  offset?: number;
}

export interface AdminExerciseListResponse {
  items: AdminExerciseItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface AdminUpsertExerciseInput {
  moduleId?: string | null;
  trackId: TrackId;
  axisId: AxisId;
  oaCodes: string[];
  skill: string;
  questionType: QuestionType;
  difficulty: ExerciseDifficulty;
  questionNumber?: number | null;
  sectionLabel?: string;
  promptLatex: string;
  promptBlocks: ContentBlock[];
  options: QuestionOption[];
  correctAnswer: string | null;
  solutionSummaryLatex?: string;
  solutionBlocks: ContentBlock[];
  distractorErrors?: Record<string, string>;
  tags?: string[];
  sourceOrigin?: ExerciseOrigin;
  sourceLabel?: string;
  parentExerciseId?: string | null;
  status: ExerciseStatus;
  verifiedByPython?: boolean;
}

export type IngestionFormat = "json" | "latex" | "markdown" | "text" | "pdf" | "image";

export interface AdminIngestRequest {
  title?: string;
  inputFormat: IngestionFormat;
  content: string;
  fileBase64?: string;
  mimeType?: string;
  defaults?: {
    trackId: TrackId;
    axisId: AxisId;
    moduleId?: string;
    oaCodes?: string[];
    difficulty?: ExerciseDifficulty;
    status?: ExerciseStatus;
  };
}

export interface AdminIngestResponse {
  batchId?: string;
  itemsCreated: number;
  items: AdminExerciseItem[];
  notice?: string;
}

export interface GenerateSimilarRequest {
  count: number;
  difficulty?: ExerciseDifficulty;
  instructions?: string;
}

export interface GenerateSimilarResponse {
  mode: "gemini" | "local_fallback";
  generated: AdminExerciseItem[];
  localMatches: AdminExerciseItem[];
  agentPrompt?: string;
  notice?: string;
}
