import { Router } from 'express';
import { env } from '../../config/env.js';
import { where } from '../../lib/where.js';
import { getSettings } from '../admin/admin.models.js';
import { Board } from '../education/board.model.js';
import { Chapter } from '../education/syllabus.model.js';
import { Announcement } from '../news/announcement.model.js';

export const seoRouter = Router();

const xmlEscape = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

/** Public, indexable pages only — dashboards, exams and admin are never listed. */
seoRouter.get('/sitemap.xml', async (_req, res) => {
  const base = env.APP_URL.replace(/\/$/, '');
  const [boards, chapters, news] = await Promise.all([
    Board.find({ availability: { $ne: 'hidden' } }).select('slug updatedAt').lean(),
    Chapter.find(where({ 'workflow.status': 'published' })).select('updatedAt').limit(40_000).lean(),
    Announcement.find(where({ 'workflow.status': 'published' })).select('updatedAt').sort({ publishedAt: -1 }).limit(5_000).lean(),
  ]);
  const urls: { loc: string; lastmod?: Date }[] = [
    { loc: `${base}/` },
    { loc: `${base}/boards` },
    { loc: `${base}/papers` },
    { loc: `${base}/news` },
    { loc: `${base}/about` },
    ...boards.map((b) => ({ loc: `${base}/boards/${b.slug}`, lastmod: b.updatedAt })),
    ...chapters.map((c) => ({ loc: `${base}/chapters/${c._id}`, lastmod: c.updatedAt })),
    ...news.map((n) => ({ loc: `${base}/news/${n._id}`, lastmod: n.updatedAt })),
  ];
  const body = urls
    .map((u) => `<url><loc>${xmlEscape(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod.toISOString().slice(0, 10)}</lastmod>` : ''}</url>`)
    .join('');
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600');
  res.send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`);
});

seoRouter.get('/api/settings/public', async (_req, res) => {
  const s = await getSettings();
  res.json({ data: { premiumEnabled: s.premiumEnabled, siteNotice: s.siteNotice, allowRegistrations: s.allowRegistrations } });
});
