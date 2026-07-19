import type { CodeLanguage, DyasContextType, ProjectVisibility } from './enums.js';
import type {
  AssessmentAnswer,
  ChapterAssessment,
  ClassRoom,
  DyasMessage,
  Enrollment,
  User,
} from './models.js';

export interface ApiError {
  error: string;
}

// ---------- Auth ----------

export interface AuthStatusResponse {
  user: User | null;
  /** Which OAuth providers are configured on the server */
  providers: { github: boolean; google: boolean; dev: boolean };
}

export interface DevLoginRequest {
  role: 'STUDENT' | 'TEACHER' | 'ADMIN';
}

// ---------- Classes ----------

export interface CreateClassRequest {
  topicId: string;
  name: string;
  schedule?: string;
}

export interface JoinClassRequest {
  code: string;
}

export interface JoinClassResponse {
  enrollment: Enrollment;
  classRoom: ClassRoom;
}

// ---------- Code execution ----------

export interface ExecuteCodeRequest {
  language: CodeLanguage;
  code: string;
  stdin?: string;
}

export interface ExecuteCodeResponse {
  stdout: string;
  stderr: string;
  exitCode: number;
  runtimeMs: number;
}

// ---------- Activities & assessments ----------

export interface SubmitActivityRequest {
  classId: string;
  /** QUIZ / FILL_BLANK */
  answer?: string;
  /** CODE_CHALLENGE / DEBUG — run against the activity's test cases */
  code?: string;
}

export interface ActivityTestCaseResult {
  passed: boolean;
  stdout: string;
  stderr: string;
}

export interface SubmitActivityResponse {
  correct: boolean;
  attempt: number;
  expected?: string;
  /** CODE_CHALLENGE / DEBUG only — one result per test case, same order */
  testResults?: ActivityTestCaseResult[];
}

export interface SubmitAssessmentRequest {
  classId: string;
  answers: AssessmentAnswer[];
}

export interface GradeSubmissionRequest {
  answers: { questionId: string; score: number; feedback?: string }[];
  feedback?: string;
}

export interface AssessmentWithState {
  assessment: ChapterAssessment;
  attemptsUsed: number;
  lastScore: number | null;
  lockedUntil: string | null;
}

// ---------- Config ----------

export type LandingMode = 'enabled' | 'maintenance' | 'coming_soon';

export interface PublicConfigResponse {
  landingMode: LandingMode;
  /** Origin of the signed-in app frontend (student/teacher/admin/signin) — used for cross-app links from marketing. */
  appOrigin: string;
}

// ---------- Newsletter ----------

export interface SendNewsletterRequest {
  subject: string;
  body: string;
}

// ---------- Dyas ----------

export interface DyasChatRequest {
  conversationId?: string;
  contextType: DyasContextType;
  contextId?: string;
  /** Extra context, e.g. current code in the editor */
  codeContext?: string;
  message: string;
}

export interface DyasChatResponse {
  conversationId: string;
  reply: DyasMessage;
}

// ---------- Sandbox ----------

export interface CreateProjectRequest {
  title: string;
  description?: string;
  language: CodeLanguage;
  visibility?: ProjectVisibility;
}

export interface SaveVersionRequest {
  code: string;
  message: string;
}

// ---------- Billing ----------

export interface CheckoutSessionResponse {
  url: string;
}

// ---------- Certificates ----------

export interface VerifyCertificateResponse {
  valid: boolean;
  studentName?: string;
  topicName?: string;
  className?: string;
  teacherName?: string;
  issuedAt?: string;
}
