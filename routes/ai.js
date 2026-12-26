import express from 'express';
import { db } from '../db.js';
import { fail, wrap } from '../middleware/auth.js';

const router = express.Router();
const packages = db.collection('packages');

function fallbackRecommend(message, pkgList) {
  const text = message.toLowerCase();
  if (!pkgList.length) {
    return 'There are currently no catering packages published. Please check back soon or ask a catering manager to add packages.';
  }

  const guestsMatch = text.match(/(\d+)\s*(?:guests?|people|persons?)/);
  const budgetMatch = text.match(/(\d[\d,]*)\s*(?:bdt|tk|taka)/i);
  const guests = guestsMatch ? Number(guestsMatch[1]) : null;
  const budget = budgetMatch ? Number(budgetMatch[1].replace(/,/g, '')) : null;

  let matches = pkgList.filter(p => !guests || p.minGuests <= guests);
  if (!matches.length) matches = pkgList;

  if (budget && guests) {
    const within = matches.filter(p => p.price * guests <= budget);
    if (within.length) matches = within;
  }

  const catMatch = matches.filter(p => text.includes(p.category.toLowerCase()));
  if (catMatch.length) matches = catMatch;

  const top = matches.slice(0, 3);
  const lines = top.map(p => {
    const est = guests ? ` (Estimated for ${guests} guests: ৳${(p.price * guests).toLocaleString('en-BD')})` : '';
    const menuNames = (p.menu || []).map(m => m.name).join(', ');
    return `• **${p.name}** (${p.category}) — ৳${p.price}/person, min ${p.minGuests} guests${est}.${menuNames ? ` Menu: ${menuNames}.` : ''}`;
  });

  return `Based on our live packages, here are the best options:\n\n${lines.join('\n')}\n\nBooking follows a pay-after-completion model: submit your date, venue, and guest count, and you only pay after the manager marks your event Completed.`;
}

router.post('/chat', wrap(async (req, res) => {
  const message = req.body?.message?.trim();
  if (!message) return fail(res, 400, 'Please enter a message.');

  const activePackages = await packages.find({ deleted: { $ne: true }, hidden: { $ne: true } }).limit(25).toArray();
  const catalogContext = activePackages.map(p => ({
    name: p.name,
    category: p.category,
    pricePerPersonBDT: p.price,
    minGuests: p.minGuests,
    description: p.description,
    menu: (p.menu || []).map(m => `${m.name} (${m.category})`),
  }));

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.json({ reply: fallbackRecommend(message, activePackages) });
  }

  try {
    const systemPrompt = `You are CaterPro Assistant, a helpful catering advisor for CaterPro in Bangladesh.
Only recommend packages that exist in the LIVE_PACKAGES JSON below. Never invent package names, prices, or menu items.
Always mention per-person price in BDT (৳), minimum guest count, and estimated total (price * guests) when the user gives a guest count.
Also explain CaterPro's workflow when asked: request booking -> manager confirms -> event delivered & marked Completed -> customer pays full amount via Stripe -> leave a review.

LIVE_PACKAGES:
${JSON.stringify(catalogContext)}`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nCustomer question: ${message}` }] }],
        }),
      },
    );

    if (!response.ok) {
      return res.json({ reply: fallbackRecommend(message, activePackages) });
    }
    const json = await response.json();
    const reply = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    res.json({ reply: reply || fallbackRecommend(message, activePackages) });
  } catch {
    res.json({ reply: fallbackRecommend(message, activePackages) });
  }
}));

export default router;
