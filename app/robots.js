import {isDemo} from '../lib/news';
import {absoluteUrl} from '../lib/site';

const crawlers = [
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot',
  'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bingbot'
];

export default function robots() {
  if (isDemo) return {rules:{userAgent:'*',disallow:'/'}};
  const disallow = ['/api/', '/admin'];
  const stats = '/api/siteops/v1/publication-stats';
  const statsRules = [stats + '$', stats + '?'];
  return {
    rules: [
      {userAgent: '*', allow: ['/', ...statsRules], disallow},
      ...crawlers.map(userAgent => ({userAgent, allow: ['/', '/llms.txt', ...statsRules], disallow}))
    ],
    sitemap: absoluteUrl('/sitemap.xml')
  };
}
