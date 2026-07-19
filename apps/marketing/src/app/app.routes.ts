import { Routes } from '@angular/router';
import { landingGuard } from './core/landing.guard';

export const routes: Routes = [
  {
    path: '',
    canActivate: [landingGuard],
    loadComponent: () => import('./landing/landing.page').then((m) => m.LandingPage),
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
    path: 'maintenance',
    loadComponent: () => import('./maintenance/maintenance.page').then((m) => m.MaintenancePage),
  },
  {
    path: 'coming-soon',
    loadComponent: () => import('./coming-soon/coming-soon.page').then((m) => m.ComingSoonPage),
  },
  {
    path: '**',
    loadComponent: () => import('./not-found/not-found.page').then((m) => m.NotFoundPage),
  },
];
