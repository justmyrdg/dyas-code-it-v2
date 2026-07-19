import { Component } from '@angular/core';
import { PublicPageComponent } from '../shared/public-page.component';
import { IconComponent } from '../shared/icon.component';
import type { IconName } from '../shared/icons';

interface DocCard {
  icon: IconName;
  bg: string;
  fg: string;
  title: string;
  body: string;
}

@Component({
  selector: 'app-docs',
  imports: [PublicPageComponent, IconComponent],
  templateUrl: './docs.page.html',
})
export class DocsPage {
  readonly cards: DocCard[] = [
    {
      icon: 'book',
      bg: 'bg-red-50',
      fg: 'text-dyas-red',
      title: 'Getting started',
      body: 'Create your account, open your first class, and invite students with a join code.',
    },
    {
      icon: 'chevronRight',
      bg: 'bg-blue-50',
      fg: 'text-dyas-blue',
      title: 'Running lessons',
      body: 'How runnable lessons work, assigning chapters, and reading student progress.',
    },
    {
      icon: 'chat',
      bg: 'bg-yellow-50',
      fg: 'text-amber-700',
      title: 'Working with Dyas',
      body: 'Tips for getting the most useful hints out of your AI tutor.',
    },
    {
      icon: 'check',
      bg: 'bg-green-50',
      fg: 'text-dyas-green',
      title: 'Grading & certificates',
      body: 'How auto-grading works, reviewing flagged submissions, and issuing certificates.',
    },
    {
      icon: 'warning',
      bg: 'bg-red-50',
      fg: 'text-dyas-red',
      title: 'Plagiarism review',
      body: 'Understanding similarity scores and how to review a flagged submission.',
    },
    {
      icon: 'chart',
      bg: 'bg-blue-50',
      fg: 'text-dyas-blue',
      title: 'Class analytics',
      body: 'Reading per-lesson completion, assessment pass rates, and daily engagement charts for your class.',
    },
  ];
}
