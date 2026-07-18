import { Router } from 'express';
import Stripe from 'stripe';
import { env } from '../env.js';
import { prisma } from '../prisma.js';
import { requireAuth, requireRole } from '../auth/jwt.js';

export const billingRouter = Router();

const stripe = env.stripe.secretKey ? new Stripe(env.stripe.secretKey) : null;

billingRouter.get('/subscription', requireAuth, requireRole('TEACHER'), async (req, res) => {
  const sub = await prisma.teacherSubscription.upsert({
    where: { teacherId: req.user!.id },
    update: {},
    create: { teacherId: req.user!.id },
  });
  res.json(sub);
});

billingRouter.post('/checkout', requireAuth, requireRole('TEACHER'), async (req, res) => {
  if (!stripe || !env.stripe.premiumPriceId) {
    return res.status(503).json({ error: 'Payments are not configured on this server yet.' });
  }
  const sub = await prisma.teacherSubscription.upsert({
    where: { teacherId: req.user!.id },
    update: {},
    create: { teacherId: req.user!.id },
  });

  let customerId = sub.stripeCustomerId;
  if (!customerId) {
    const customer = await stripe.customers.create({ email: req.user!.email, name: req.user!.name });
    customerId = customer.id;
    await prisma.teacherSubscription.update({ where: { teacherId: req.user!.id }, data: { stripeCustomerId: customerId } });
  }

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: [{ price: env.stripe.premiumPriceId, quantity: 1 }],
    success_url: `${env.webOrigin}/teacher/billing?checkout=success`,
    cancel_url: `${env.webOrigin}/teacher/billing?checkout=cancel`,
    metadata: { teacherId: req.user!.id },
  });
  res.json({ url: session.url });
});

billingRouter.post('/portal', requireAuth, requireRole('TEACHER'), async (req, res) => {
  if (!stripe) return res.status(503).json({ error: 'Payments are not configured on this server yet.' });
  const sub = await prisma.teacherSubscription.findUnique({ where: { teacherId: req.user!.id } });
  if (!sub?.stripeCustomerId) return res.status(400).json({ error: 'No billing account found' });
  const portal = await stripe.billingPortal.sessions.create({
    customer: sub.stripeCustomerId,
    return_url: `${env.webOrigin}/teacher/billing`,
  });
  res.json({ url: portal.url });
});

// Mounted with express.raw() body parsing in server.ts — must run before json()
export async function stripeWebhookHandler(req: import('express').Request, res: import('express').Response) {
  if (!stripe || !env.stripe.webhookSecret) return res.status(503).end();
  const signature = req.headers['stripe-signature'];
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, signature as string, env.stripe.webhookSecret);
  } catch (err) {
    console.error('Stripe webhook signature verification failed', err);
    return res.status(400).send('Invalid signature');
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const teacherId = session.metadata?.teacherId;
      if (teacherId) {
        await prisma.teacherSubscription.update({
          where: { teacherId },
          data: {
            tier: 'PREMIUM',
            status: 'ACTIVE',
            stripeSubscriptionId: String(session.subscription ?? ''),
          },
        });
      }
      break;
    }
    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription;
      const sub = await prisma.teacherSubscription.findFirst({ where: { stripeSubscriptionId: subscription.id } });
      if (sub) {
        await prisma.teacherSubscription.update({
          where: { id: sub.id },
          data: { tier: 'FREE', status: 'CANCELED' },
        });
      }
      break;
    }
    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const subId = String((invoice as { subscription?: string }).subscription ?? '');
      if (subId) {
        const sub = await prisma.teacherSubscription.findFirst({ where: { stripeSubscriptionId: subId } });
        if (sub) await prisma.teacherSubscription.update({ where: { id: sub.id }, data: { status: 'PAST_DUE' } });
      }
      break;
    }
  }
  res.json({ received: true });
}
