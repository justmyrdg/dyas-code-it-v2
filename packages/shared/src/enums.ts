export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN';
export type OAuthProvider = 'GITHUB' | 'GOOGLE' | 'DEV';

export type TopicStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type LessonStatus = 'DRAFT' | 'PUBLISHED';
export type ActivityType = 'QUIZ' | 'CODE_CHALLENGE' | 'FILL_BLANK' | 'DEBUG';
export type Difficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export type EnrollmentStatus = 'ACTIVE' | 'COMPLETED' | 'DROPPED';
export type SubmissionStatus = 'PENDING' | 'GRADED' | 'PASSED' | 'FAILED';

export type SubscriptionTier = 'FREE' | 'PREMIUM';
export type SubscriptionStatus = 'ACTIVE' | 'CANCELED' | 'PAST_DUE';

export type CertificateStatus = 'ACTIVE' | 'REVOKED';
export type ProjectVisibility = 'PRIVATE' | 'SHARED_WITH_TEACHER' | 'PUBLIC';

export type DyasContextType =
  | 'LESSON'
  | 'ACTIVITY'
  | 'ASSESSMENT'
  | 'SANDBOX'
  | 'GENERAL';

export type CodeLanguage = 'python' | 'javascript' | 'typescript' | 'cpp' | 'java';

export const FREE_TIER_CLASS_LIMIT = 2;
export const MAX_STUDENTS_PER_CLASS = 50;
export const CLASS_CODE_LENGTH = 6;
export const ASSESSMENT_PASSING_SCORE_DEFAULT = 70;
