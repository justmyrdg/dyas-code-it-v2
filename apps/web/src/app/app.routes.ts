import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./landing/landing.page').then((m) => m.LandingPage),
  },
  {
    path: 'signin',
    loadComponent: () => import('./signin/signin.page').then((m) => m.SigninPage),
  },
  {
    path: 'auth/complete',
    loadComponent: () => import('./signin/auth-complete.page').then((m) => m.AuthCompletePage),
  },
  {
    path: 'verify/:code',
    loadComponent: () => import('./verify/verify.page').then((m) => m.VerifyPage),
  },
  {
    path: 'about',
    loadComponent: () => import('./about/about.page').then((m) => m.AboutPage),
  },
  {
    path: 'docs',
    loadComponent: () => import('./docs/docs.page').then((m) => m.DocsPage),
  },
  {
    path: 'support',
    loadComponent: () => import('./support/support.page').then((m) => m.SupportPage),
  },
  {
    path: 'terms',
    loadComponent: () => import('./terms/terms.page').then((m) => m.TermsPage),
  },
  {
    path: 'privacy',
    loadComponent: () => import('./privacy/privacy.page').then((m) => m.PrivacyPage),
  },
  {
    path: 'student',
    canActivate: [roleGuard('STUDENT')],
    loadComponent: () => import('./student/student-shell.page').then((m) => m.StudentShellPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./student/dashboard/dashboard.page').then((m) => m.DashboardPage),
      },
      {
        path: 'classes',
        loadComponent: () =>
          import('./student/classes/classes.page').then((m) => m.StudentClassesPage),
      },
      {
        path: 'classes/:classId',
        loadComponent: () =>
          import('./student/class-detail/class-detail.page').then((m) => m.ClassDetailPage),
      },
      {
        path: 'classes/:classId/lessons/:lessonId',
        loadComponent: () => import('./student/lesson/lesson.page').then((m) => m.LessonPage),
      },
      {
        path: 'classes/:classId/assessments/:assessmentId',
        loadComponent: () =>
          import('./student/assessment/assessment.page').then((m) => m.AssessmentPage),
      },
      {
        path: 'practice',
        loadComponent: () => import('./student/practice/practice.page').then((m) => m.PracticePage),
      },
      {
        path: 'challenges',
        loadComponent: () =>
          import('./student/challenges/challenges.page').then((m) => m.StudentChallengesPage),
      },
      {
        path: 'practice/:projectId',
        loadComponent: () =>
          import('./student/practice-editor/practice-editor.page').then(
            (m) => m.PracticeEditorPage,
          ),
      },
      {
        path: 'dyas',
        loadComponent: () => import('./student/dyas/dyas.page').then((m) => m.DyasPage),
      },
      {
        path: 'certificates',
        loadComponent: () =>
          import('./student/certificates/certificates.page').then((m) => m.CertificatesPage),
      },
      {
        path: 'certificates/:certificateId',
        loadComponent: () =>
          import('./student/certificates/certificate-view.page').then((m) => m.CertificateViewPage),
      },
      {
        path: 'badges',
        loadComponent: () =>
          import('./student/badges/badges.page').then((m) => m.StudentBadgesPage),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./student/profile/profile.page').then((m) => m.StudentProfilePage),
      },
    ],
  },
  {
    path: 'teacher',
    canActivate: [roleGuard('TEACHER')],
    loadComponent: () => import('./teacher/teacher-shell.page').then((m) => m.TeacherShellPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./teacher/dashboard/dashboard.page').then((m) => m.TeacherDashboardPage),
      },
      {
        path: 'classes/:classId',
        loadComponent: () =>
          import('./teacher/class-detail/class-detail.page').then((m) => m.TeacherClassDetailPage),
      },
      {
        path: 'grading',
        loadComponent: () =>
          import('./teacher/grading/grading.page').then((m) => m.GradingQueuePage),
      },
      {
        path: 'billing',
        loadComponent: () => import('./teacher/billing/billing.page').then((m) => m.BillingPage),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./teacher/profile/profile.page').then((m) => m.TeacherProfilePage),
      },
    ],
  },
  {
    path: 'admin',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () => import('./admin/admin-shell.page').then((m) => m.AdminShellPage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./admin/dashboard/dashboard.page').then((m) => m.AdminDashboardPage),
      },
      {
        path: 'topics',
        loadComponent: () => import('./admin/topics/topics.page').then((m) => m.AdminTopicsPage),
      },
      {
        path: 'topics/:topicId',
        loadComponent: () =>
          import('./admin/topic-editor/topic-editor.page').then((m) => m.TopicEditorPage),
      },
      {
        path: 'challenges',
        loadComponent: () =>
          import('./admin/challenges/challenges.page').then((m) => m.AdminChallengesPage),
      },
      {
        path: 'teachers',
        loadComponent: () =>
          import('./admin/teachers/teachers.page').then((m) => m.AdminTeachersPage),
      },
      {
        path: 'students',
        loadComponent: () =>
          import('./admin/students/students.page').then((m) => m.AdminStudentsPage),
      },
      {
        path: 'certificates',
        loadComponent: () =>
          import('./admin/certificates/certificates.page').then((m) => m.AdminCertificatesPage),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./admin/settings/settings.page').then((m) => m.AdminSettingsPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
