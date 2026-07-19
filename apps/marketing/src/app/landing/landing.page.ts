import { Component, inject } from '@angular/core';
import { IconComponent } from '../shared/icon.component';
import { SiteHeaderComponent } from '../shared/site-header.component';
import { SiteFooterComponent } from '../shared/site-footer.component';
import { AppConfigService } from '../core/app-config.service';

interface Feature {
  icon: 'code' | 'sandbox' | 'certificate' | 'check' | 'warning' | 'chart' | 'class' | 'megaphone';
  bg: string;
  fg: string;
  title: string;
  body: string;
}

@Component({
  selector: 'app-landing',
  imports: [IconComponent, SiteHeaderComponent, SiteFooterComponent],
  templateUrl: './landing.page.html',
})
export class LandingPage {
  private appConfig = inject(AppConfigService);

  /** "Sign in" lives on the separate app frontend now — an absolute cross-app link, not a routerLink. */
  signinUrl(): string {
    return `${this.appConfig.appOrigin()}/signin`;
  }

  readonly features: Feature[] = [
    {
      icon: 'code',
      bg: 'bg-red-50',
      fg: 'text-dyas-red',
      title: 'Runnable lessons',
      body: 'Real code that executes right in the lesson — instant feedback on every exercise.',
    },
    {
      icon: 'sandbox',
      bg: 'bg-blue-50',
      fg: 'text-dyas-blue',
      title: 'Practice sandbox',
      body: 'A free-play code editor with full version history — build real projects, not just exercises.',
    },
    {
      icon: 'certificate',
      bg: 'bg-green-50',
      fg: 'text-dyas-green',
      title: 'Verified certificates',
      body: 'Finish the course, pass the final, earn a certificate anyone can verify with a QR scan.',
    },
    {
      icon: 'check',
      bg: 'bg-red-50',
      fg: 'text-dyas-red',
      title: 'Auto-graded assessments',
      body: 'Mini quizzes, chapter tests, and a grading queue that flags only what needs a human.',
    },
    {
      icon: 'warning',
      bg: 'bg-yellow-50',
      fg: 'text-amber-700',
      title: 'Progress tracking',
      body: 'Every lesson, activity, and assessment attempt is tracked per student, per class.',
    },
    {
      icon: 'chart',
      bg: 'bg-blue-50',
      fg: 'text-dyas-blue',
      title: 'Live class analytics',
      body: 'Teachers see per-lesson completion, assessment pass rates, and daily engagement for the whole class.',
    },
    {
      icon: 'class',
      bg: 'bg-green-50',
      fg: 'text-dyas-green',
      title: 'A class in one link',
      body: 'Spin up a class from ready-made curriculum and share a six-character join code.',
    },
    {
      icon: 'megaphone',
      bg: 'bg-red-50',
      fg: 'text-dyas-red',
      title: 'Class announcements',
      body: "Teachers post updates and reminders that land directly in every student's feed.",
    },
  ];

  readonly steps = [
    {
      n: 1,
      color: 'bg-dyas-red',
      title: 'Curriculum goes live',
      body: 'Topics, chapters, and runnable lessons are published once — every teacher can use them.',
    },
    {
      n: 2,
      color: 'bg-dyas-yellow text-dyas-ink',
      title: 'Teachers open a class',
      body: 'Pick a topic, name your class, and share the code it generates.',
    },
    {
      n: 3,
      color: 'bg-dyas-blue',
      title: 'Students jump in',
      body: 'Enter the six-character code and start coding in minutes — no installs.',
    },
    {
      n: 4,
      color: 'bg-dyas-green',
      title: 'Progress becomes proof',
      body: 'Auto-graded activities, teacher feedback, and verified certificates.',
    },
  ];

  readonly faqs = [
    {
      q: 'Do students need to install anything?',
      a: 'No — every lesson and sandbox project runs directly in the browser, no setup required.',
    },
    {
      q: 'What languages does DyasCodeIT teach?',
      a: 'Python and JavaScript today, with more languages on the roadmap.',
    },
    {
      q: "Can I verify a student's certificate?",
      a: 'Yes — every certificate has a QR code and a public verification page anyone can check.',
    },
    {
      q: 'Is the free plan really free?',
      a: 'Yes — 2 active classes, 50 students each, full curriculum, and the Dyas AI tutor, no card required.',
    },
  ];
}
