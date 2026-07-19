import type {
  ActivityType,
  CertificateStatus,
  CodeLanguage,
  Difficulty,
  DyasContextType,
  EnrollmentStatus,
  LessonStatus,
  OAuthProvider,
  ProjectVisibility,
  SubmissionStatus,
  SubscriptionStatus,
  SubscriptionTier,
  TopicStatus,
  UserRole,
} from './enums.js';

export interface User {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  avatarUrl: string | null;
  provider: OAuthProvider;
  createdAt: string;
}

// ---------- Curriculum (admin-authored) ----------

export interface Topic {
  id: string;
  name: string;
  description: string;
  status: TopicStatus;
  language: CodeLanguage;
  createdAt: string;
  updatedAt: string;
  chapters?: Chapter[];
  chapterCount?: number;
  lessonCount?: number;
  /** Number of classes teachers have created from this topic — same value for every lesson within it */
  classCount?: number;
}

export interface Chapter {
  id: string;
  topicId: string;
  title: string;
  description: string;
  order: number;
  lessons?: Lesson[];
  activities?: MiniActivity[];
  assessment?: ChapterAssessment | null;
}

export interface Lesson {
  id: string;
  chapterId: string;
  title: string;
  content: string;
  status: LessonStatus;
  order: number;
  objectives: string[];
  codeExamples?: CodeExample[];
}

export interface CodeExample {
  id: string;
  lessonId: string;
  language: CodeLanguage;
  code: string;
  description: string;
  expectedOutput: string;
  order: number;
}

export interface MiniActivity {
  id: string;
  chapterId: string;
  type: ActivityType;
  question: string;
  /** QUIZ / FILL_BLANK options; empty for code types */
  options: string[];
  /** Option index (quiz) or expected text (fill-blank); unused for code types, which grade via testCases */
  answer: string;
  starterCode: string | null;
  language: CodeLanguage | null;
  difficulty: Difficulty;
  order: number;
  /** CODE_CHALLENGE/DEBUG only — stdin -> expected stdout pairs the submission is run against */
  testCases?: ActivityTestCase[];
}

export interface ActivityTestCase {
  id: string;
  activityId: string;
  stdin: string;
  expectedOutput: string;
  order: number;
}

export interface AssessmentQuestion {
  id: string;
  prompt: string;
  kind: 'MCQ' | 'CODE' | 'SHORT_ANSWER';
  options: string[];
  answer: string | null; // null => manually graded
  points: number;
  starterCode?: string | null;
  language?: CodeLanguage | null;
}

export interface ChapterAssessment {
  id: string;
  chapterId: string;
  title: string;
  passingScore: number;
  retryCooldownHours: number;
  timeLimitMinutes: number;
  questions: AssessmentQuestion[];
}

// ---------- Classes & enrollment ----------

export interface ClassRoom {
  id: string;
  topicId: string;
  teacherId: string;
  name: string;
  code: string;
  schedule: string | null;
  active: boolean;
  createdAt: string;
  topic?: Topic;
  teacher?: User;
  studentCount?: number;
}

export interface Enrollment {
  id: string;
  studentId: string;
  classId: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  student?: User;
  classRoom?: ClassRoom;
  progressPct?: number;
}

export interface LessonProgress {
  id: string;
  studentId: string;
  classId: string;
  lessonId: string;
  completed: boolean;
  lastAccessedAt: string;
}

export interface ActivitySubmission {
  id: string;
  studentId: string;
  activityId: string;
  classId: string;
  attempt: number;
  answer: string;
  correct: boolean;
  submittedAt: string;
}

export interface AssessmentAnswer {
  questionId: string;
  answer: string;
  score?: number | null;
  feedback?: string | null;
}

export interface AssessmentSubmission {
  id: string;
  studentId: string;
  assessmentId: string;
  classId: string;
  attempt: number;
  answers: AssessmentAnswer[];
  score: number | null;
  status: SubmissionStatus;
  feedback: string | null;
  submittedAt: string;
  gradedAt: string | null;
  student?: User;
  assessment?: ChapterAssessment;
  /** Academic integrity signals — advisory only, never used to auto-fail a submission. */
  similarityScore?: number | null;
  similarityFlag?: boolean;
  integrityEvents?: IntegrityEvent[];
}

export interface IntegrityEvent {
  id: string;
  submissionId: string;
  type: 'FOCUS_LOST' | 'LARGE_PASTE';
  detail: string;
  occurredAt: string;
}

export interface Announcement {
  id: string;
  classId: string;
  title: string;
  body: string;
  createdAt: string;
  classRoom?: ClassRoom;
}

// ---------- Subscription / billing ----------

export interface TeacherSubscription {
  id: string;
  teacherId: string;
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  renewsAt: string | null;
}

// ---------- Certificates ----------

export interface Certificate {
  id: string;
  studentId: string;
  classId: string;
  topicId: string;
  code: string;
  verificationHash: string;
  issuedAt: string;
  status: CertificateStatus;
  student?: User;
  classRoom?: ClassRoom;
  topic?: Topic;
  /** PNG data URL of the QR code linking to the public verification page — server-generated, not persisted. */
  qrDataUrl?: string;
}

// ---------- Practice sandbox ----------

export interface PracticeProject {
  id: string;
  studentId: string;
  title: string;
  description: string;
  language: CodeLanguage;
  visibility: ProjectVisibility;
  challengeId?: string | null;
  createdAt: string;
  updatedAt: string;
  versions?: ProjectVersion[];
  latestCode?: string;
}

export interface ProjectVersion {
  id: string;
  projectId: string;
  versionNumber: number;
  code: string;
  message: string;
  createdAt: string;
}

// ---------- Guided challenges ----------

export interface Challenge {
  id: string;
  title: string;
  description: string;
  difficulty: Difficulty;
  language: CodeLanguage;
  starterCode: string;
  order: number;
  createdAt: string;
  /** Admin catalog view only — full hint text and solution, never sent to the student list endpoint. */
  solutionCode?: string | null;
  hints?: string[];
  /** Student list endpoint only — hint count without the text, plus this student's progress. */
  hintsAvailable?: number;
  completed?: boolean;
  hintsUsed?: number;
  /** stdin -> expected stdout pairs students can run their code against to self-check before marking complete. */
  testCases?: ChallengeTestCase[];
}

export interface ChallengeTestCase {
  id: string;
  challengeId: string;
  stdin: string;
  expectedOutput: string;
  order: number;
}

// ---------- Newsletter ----------

export interface NewsletterSubscriber {
  id: string;
  email: string;
  subscribedAt: string;
  unsubscribedAt: string | null;
}

export interface NewsletterAnnouncement {
  id: string;
  subject: string;
  body: string;
  sentAt: string;
  recipientCount: number;
}

// ---------- Dyas AI ----------

export interface DyasMessage {
  role: 'student' | 'dyas';
  content: string;
  at: string;
}

export interface DyasConversation {
  id: string;
  studentId: string;
  contextType: DyasContextType;
  contextId: string | null;
  messages: DyasMessage[];
  createdAt: string;
  updatedAt: string;
}
