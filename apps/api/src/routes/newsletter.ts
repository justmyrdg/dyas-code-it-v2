import { Router } from 'express';
import { prisma } from '../prisma.js';
import { requireAuth, requireRole } from '../auth/jwt.js';
import { sendMail } from '../mailer.js';
import { env } from '../env.js';

export const newsletterRouter = Router();

// ---------- Public ----------

newsletterRouter.post('/subscribe', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'A valid email is required' });

  await prisma.newsletterSubscriber.upsert({
    where: { email },
    update: { unsubscribedAt: null },
    create: { email },
  });
  res.status(201).json({ ok: true });
});

// Plain link clicked from an email, not an API call — a small HTML confirmation, not JSON.
newsletterRouter.get('/unsubscribe/:id', async (req, res) => {
  const subscriber = await prisma.newsletterSubscriber.findUnique({ where: { id: String(req.params.id) } });
  if (subscriber) {
    await prisma.newsletterSubscriber.update({ where: { id: subscriber.id }, data: { unsubscribedAt: new Date() } });
  }
  res
    .type('html')
    .send(
      '<!doctype html><html><body style="font-family: sans-serif; padding: 3rem; text-align: center;">' +
        "<h1>You're unsubscribed</h1><p>You won't receive any more newsletter emails from DyasCodeIT.</p>" +
        '</body></html>',
    );
});

// ---------- Admin ----------

const admin = requireRole('ADMIN');

newsletterRouter.get('/subscribers', requireAuth, admin, async (_req, res) => {
  const [total, active, subscribers] = await Promise.all([
    prisma.newsletterSubscriber.count(),
    prisma.newsletterSubscriber.count({ where: { unsubscribedAt: null } }),
    prisma.newsletterSubscriber.findMany({ orderBy: { subscribedAt: 'desc' }, take: 500 }),
  ]);
  res.json({ total, active, subscribers });
});

newsletterRouter.post('/send', requireAuth, admin, async (req, res) => {
  const subject = String(req.body?.subject ?? '').trim();
  const body = String(req.body?.body ?? '').trim();
  if (!subject || !body) return res.status(400).json({ error: 'Subject and body are required' });

  const subscribers = await prisma.newsletterSubscriber.findMany({ where: { unsubscribedAt: null } });
  for (const s of subscribers) {
    const unsubscribeUrl = `${env.apiBaseUrl}/api/newsletter/unsubscribe/${s.id}`;
    const text = `${body}\n\n---\nUnsubscribe: ${unsubscribeUrl}`;
    await sendMail(s.email, subject, text);
  }

  const announcement = await prisma.newsletterAnnouncement.create({
    data: { subject, body, recipientCount: subscribers.length },
  });
  res.status(201).json(announcement);
});

newsletterRouter.get('/announcements', requireAuth, admin, async (_req, res) => {
  const announcements = await prisma.newsletterAnnouncement.findMany({ orderBy: { sentAt: 'desc' }, take: 100 });
  res.json(announcements);
});
