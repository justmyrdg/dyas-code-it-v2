import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PublicPageComponent } from '../shared/public-page.component';
import { IconComponent } from '../shared/icon.component';
import type { IconName } from '../shared/icons';

interface SupportCard {
  icon: IconName;
  bg: string;
  fg: string;
  title: string;
  body: string;
  link?: { label: string; href: string };
}

@Component({
  selector: 'app-support',
  imports: [PublicPageComponent, IconComponent, RouterLink],
  templateUrl: './support.page.html',
})
export class SupportPage {
  readonly cards: SupportCard[] = [
    {
      icon: 'chat',
      bg: 'bg-red-50',
      fg: 'text-dyas-red',
      title: 'Email us',
      body: 'support@dyascodeit.com',
    },
    {
      icon: 'warning',
      bg: 'bg-blue-50',
      fg: 'text-dyas-blue',
      title: 'Browse docs',
      body: '',
      link: { label: 'View documentation →', href: '/docs' },
    },
    {
      icon: 'chat',
      bg: 'bg-green-50',
      fg: 'text-dyas-green',
      title: 'Ask Dyas',
      body: 'Stuck inside a lesson? Dyas is built into every lesson, activity, and assessment.',
    },
  ];

  readonly faqs = [
    { q: 'How fast is support?', a: 'Most emails get a response within one business day.' },
    {
      q: 'Can Dyas just give me the answer?',
      a: 'No — Dyas is built to ask guiding questions instead of handing over solutions, even if you ask directly.',
    },
    { q: 'Where do I report a bug?', a: 'Email support@dyascodeit.com with steps to reproduce.' },
  ];
}
