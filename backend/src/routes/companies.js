import { Router } from 'express';
import { ah, HttpError } from '../lib/ids.js';
import { getCache, setCache } from '../services/cache.js';

const router = Router();

const KNOWN = {
  google: ['Google', 'google.com'], alphabet: ['Alphabet', 'abc.xyz'], meta: ['Meta', 'meta.com'],
  facebook: ['Meta (Facebook)', 'facebook.com'], amazon: ['Amazon', 'amazon.com'], aws: ['Amazon Web Services', 'aws.amazon.com'],
  apple: ['Apple', 'apple.com'], microsoft: ['Microsoft', 'microsoft.com'], netflix: ['Netflix', 'netflix.com'],
  stripe: ['Stripe', 'stripe.com'], uber: ['Uber', 'uber.com'], airbnb: ['Airbnb', 'airbnb.com'],
  spotify: ['Spotify', 'spotify.com'], x: ['X', 'x.com'], twitter: ['X (Twitter)', 'x.com'],
  linkedin: ['LinkedIn', 'linkedin.com'], salesforce: ['Salesforce', 'salesforce.com'], oracle: ['Oracle', 'oracle.com'],
  ibm: ['IBM', 'ibm.com'], intel: ['Intel', 'intel.com'], nvidia: ['NVIDIA', 'nvidia.com'], amd: ['AMD', 'amd.com'],
  adobe: ['Adobe', 'adobe.com'], shopify: ['Shopify', 'shopify.com'], zoom: ['Zoom', 'zoom.us'],
  slack: ['Slack', 'slack.com'], dropbox: ['Dropbox', 'dropbox.com'], github: ['GitHub', 'github.com'],
  gitlab: ['GitLab', 'gitlab.com'], atlassian: ['Atlassian', 'atlassian.com'], anthropic: ['Anthropic', 'anthropic.com'],
  openai: ['OpenAI', 'openai.com'], tcs: ['Tata Consultancy Services', 'tcs.com'], infosys: ['Infosys', 'infosys.com'],
  wipro: ['Wipro', 'wipro.com'], cognizant: ['Cognizant', 'cognizant.com'], accenture: ['Accenture', 'accenture.com'],
  deloitte: ['Deloitte', 'deloitte.com'], pwc: ['PwC', 'pwc.com'], kpmg: ['KPMG', 'kpmg.com'], ey: ['EY', 'ey.com'],
  mckinsey: ['McKinsey & Company', 'mckinsey.com'], bcg: ['Boston Consulting Group', 'bcg.com'], bain: ['Bain & Company', 'bain.com'],
  flipkart: ['Flipkart', 'flipkart.com'], swiggy: ['Swiggy', 'swiggy.com'], zomato: ['Zomato', 'zomato.com'],
  razorpay: ['Razorpay', 'razorpay.com'], paytm: ['Paytm', 'paytm.com'], phonepe: ['PhonePe', 'phonepe.com'],
  goldman: ['Goldman Sachs', 'goldmansachs.com'], 'goldman sachs': ['Goldman Sachs', 'goldmansachs.com'],
  'jp morgan': ['JPMorgan Chase', 'jpmorganchase.com'], jpmorgan: ['JPMorgan Chase', 'jpmorganchase.com'],
};

export const logoFor = (domain) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
const entry = (name, domain, source) => ({ name, domain, logo_url: logoFor(domain), source });

/** Optional live lookup; any failure silently falls back to heuristics. */
async function lookupRemote(query) {
  if (process.env.COMPANY_LOOKUP === 'off') return [];
  try {
    const res = await fetch(`https://autocomplete.clearbit.com/v1/companies/suggest?query=${encodeURIComponent(query)}`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data.filter((c) => c?.domain).map((c) => entry(c.name, c.domain, 'lookup')) : [];
  } catch {
    return [];
  }
}

export function guessCompanies(query) {
  const q = query.toLowerCase().trim();
  const results = [];
  if (KNOWN[q]) results.push(entry(KNOWN[q][0], KNOWN[q][1], 'known'));
  const slug = q.replace(/[^a-z0-9]/g, '');
  if (slug) results.push(entry(query.trim(), `${slug}.com`, 'guess'));
  const words = q.split(/\s+/).filter(Boolean);
  if (words.length > 1) results.push(entry(query.trim(), `${words.map((w) => w[0]).join('')}.com`, 'guess'));
  return results;
}

router.post('/search', ah(async (req, res) => {
  const query = String(req.body?.company_name ?? '').trim();
  if (query.length < 2) throw new HttpError(400, 'Enter at least 2 characters');
  if (query.length > 100) throw new HttpError(400, 'Company name is too long');

  const key = `company:${query.toLowerCase()}`;
  const cached = await getCache(key);
  if (cached) {
    res.set('X-Cache', 'HIT');
    return res.json(cached);
  }

  const remote = await lookupRemote(query);
  const seen = new Set();
  const results = [...guessCompanies(query).filter((c) => c.source === 'known'), ...remote, ...guessCompanies(query)]
    .filter((c) => !seen.has(c.domain) && seen.add(c.domain))
    .slice(0, 5);

  await setCache(key, results, 24 * 60 * 60);
  res.set('X-Cache', 'MISS');
  res.json(results);
}));

export default router;
