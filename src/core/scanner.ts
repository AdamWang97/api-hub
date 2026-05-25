import * as fs from 'fs';
import * as path from 'path';

// --- Types ---

export interface DiscoveredCredential {
  key: string;
  value: string;
  label: string;
}

export interface DiscoveredEndpoint {
  method: string;
  path: string;
  purpose: string;
}

export interface DiscoveredApi {
  platform: string;
  slug: string;
  baseUrl: string | null;
  authType: string | null;
  docUrl: string | null;
  notes: string;
  credentials: DiscoveredCredential[];
  endpoints: DiscoveredEndpoint[];
}

export interface ScanResult {
  projectName: string;
  projectPath: string;
  apis: DiscoveredApi[];
  skipped: string[];
}

// --- Platform Rules ---

interface PlatformRule {
  platform: string;
  slug: string;
  docUrl: string;
  authType: string;
  keywords: string[];
}

const PLATFORM_RULES: PlatformRule[] = [
  { platform: 'DeepSeek', slug: 'deepseek', docUrl: 'https://platform.deepseek.com/api-docs', authType: 'API Key (Bearer)', keywords: ['deepseek'] },
  { platform: '阿里云 DashScope', slug: 'dashscope', docUrl: 'https://help.aliyun.com/zh/model-studio/', authType: 'API Key (Bearer)', keywords: ['dashscope', 'qwen', 'aliyuncs'] },
  { platform: 'MiniMax', slug: 'minimax', docUrl: 'https://platform.minimaxi.com/document', authType: 'Bearer Token', keywords: ['minimax'] },
  { platform: 'OpenAI', slug: 'openai', docUrl: 'https://platform.openai.com/docs', authType: 'API Key (Bearer)', keywords: ['openai'] },
  { platform: 'Anthropic', slug: 'anthropic', docUrl: 'https://docs.anthropic.com/', authType: 'x-api-key', keywords: ['anthropic', 'claude'] },
  { platform: 'Stripe', slug: 'stripe', docUrl: 'https://docs.stripe.com/', authType: 'API Key', keywords: ['stripe'] },
  { platform: '网易云音乐 API', slug: 'netease', docUrl: 'https://neteasecloudmusicapi.vercel.app/', authType: 'Cookie', keywords: ['netease', 'neteasecloud', 'music.163'] },
  { platform: 'Supabase', slug: 'supabase', docUrl: 'https://supabase.com/docs', authType: 'API Key', keywords: ['supabase'] },
  { platform: 'Firebase', slug: 'firebase', docUrl: 'https://firebase.google.com/docs', authType: 'API Key', keywords: ['firebase', 'googleapis'] },
  { platform: 'Clerk', slug: 'clerk', docUrl: 'https://clerk.com/docs', authType: 'API Key', keywords: ['clerk'] },
  { platform: 'Slack', slug: 'slack', docUrl: 'https://api.slack.com/', authType: 'Bearer Token', keywords: ['slack'] },
  { platform: 'Notion', slug: 'notion', docUrl: 'https://developers.notion.com/', authType: 'Bearer Token', keywords: ['notion'] },
  { platform: 'Telegram', slug: 'telegram', docUrl: 'https://core.telegram.org/bots/api', authType: 'Bearer Token', keywords: ['telegram'] },
  { platform: 'Discord', slug: 'discord', docUrl: 'https://discord.com/developers/docs', authType: 'Bot Token', keywords: ['discord'] },
  { platform: 'Cloudflare', slug: 'cloudflare', docUrl: 'https://developers.cloudflare.com/', authType: 'Bearer Token', keywords: ['cloudflare'] },
  { platform: 'Twilio', slug: 'twilio', docUrl: 'https://www.twilio.com/docs', authType: 'API Key', keywords: ['twilio'] },
  { platform: 'SendGrid', slug: 'sendgrid', docUrl: 'https://docs.sendgrid.com/', authType: 'API Key', keywords: ['sendgrid'] },
  { platform: 'Resend', slug: 'resend', docUrl: 'https://resend.com/docs', authType: 'API Key', keywords: ['resend'] },
];

const SKIP_DIRS = new Set(['node_modules', '.git', '.claude', 'dist', 'build', '__pycache__', '.next', '.venv', 'venv']);
const ENV_KEY_PATTERNS = [
  { suffix: '_API_KEY', label: 'API Key' },
  { suffix: '_SECRET_KEY', label: 'Secret Key' },
  { suffix: '_SECRET', label: 'Secret' },
  { suffix: '_TOKEN', label: 'Token' },
  { suffix: '_BASE_URL', label: 'Base URL' },
  { suffix: '_ENDPOINT', label: 'Endpoint' },
  { suffix: '_MODEL', label: '模型' },
  { suffix: '_GROUP_ID', label: 'Group ID' },
  { suffix: '_ACCOUNT_ID', label: 'Account ID' },
];
const PLACEHOLDER_VALUES = /^(xxx|your[-_]?key|sk[-_]xxx|placeholder|changeme|todo|tbd|\*)$/i;

// --- Helpers ---

function isInternalUrl(url: string): boolean {
  return /localhost|127\.0\.0\.1|192\.168\.|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\./.test(url);
}

function identifyPlatform(text: string): PlatformRule | null {
  const lower = text.toLowerCase();
  for (const rule of PLATFORM_RULES) {
    if (rule.keywords.some(kw => lower.includes(kw))) return rule;
  }
  return null;
}

function extractBaseUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s"'`<>,;)\]]+/);
  return m ? m[0].replace(/['"`]$/, '') : null;
}

// --- Scanning Steps ---

function walkDir(dir: string): string[] {
  const results: string[] = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...walkDir(full));
      } else {
        results.push(full);
      }
    }
  } catch { /* permission errors etc */ }
  return results;
}

function parseEnvFiles(files: string[]): { envVars: Map<string, string>; platformHints: Map<string, string[]> } {
  const envVars = new Map<string, string>();
  const platformHints = new Map<string, string[]>(); // platform slug → env keys

  for (const file of files) {
    if (!path.basename(file).startsWith('.env')) continue;
    if (file.endsWith('.example') || file.endsWith('.template')) continue;
    try {
      const content = fs.readFileSync(file, 'utf-8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx < 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        const value = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (!value || PLACEHOLDER_VALUES.test(value)) continue;
        envVars.set(key, value);

        // Try to identify platform from key name
        const upperKey = key.toUpperCase();
        for (const rule of PLATFORM_RULES) {
          if (rule.keywords.some(kw => upperKey.includes(kw.toUpperCase()))) {
            const existing = platformHints.get(rule.slug) || [];
            if (!existing.includes(key)) existing.push(key);
            platformHints.set(rule.slug, existing);
          }
        }
      }
    } catch { /* skip unreadable */ }
  }
  return { envVars, platformHints };
}

function parseDependencies(files: string[]): Map<string, string[]> {
  // slug → dependency names that indicate this platform
  const sdkMap = new Map<string, string[]>();

  for (const file of files) {
    const base = path.basename(file);

    if (base === 'package.json') {
      try {
        const pkg = JSON.parse(fs.readFileSync(file, 'utf-8'));
        const deps = { ...pkg.dependencies, ...pkg.devDependencies };
        for (const [name] of Object.entries(deps)) {
          const lower = name.toLowerCase();
          if (lower === 'openai') { push(sdkMap, 'openai', name); }
          if (lower === '@anthropic-ai/sdk') { push(sdkMap, 'anthropic', name); }
          if (lower === 'stripe') { push(sdkMap, 'stripe', name); }
          if (lower.includes('dashscope')) { push(sdkMap, 'dashscope', name); }
          if (lower.includes('supabase')) { push(sdkMap, 'supabase', name); }
          if (lower.includes('firebase')) { push(sdkMap, 'firebase', name); }
          if (lower.includes('clerk')) { push(sdkMap, 'clerk', name); }
          if (lower.includes('stripe')) { push(sdkMap, 'stripe', name); }
        }
      } catch { /* skip */ }
    }

    if (base === 'requirements.txt' || base === 'pyproject.toml') {
      try {
        const content = fs.readFileSync(file, 'utf-8');
        const lines = base === 'pyproject.toml'
          ? content.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#') && !l.startsWith('['))
          : content.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
        for (const line of lines) {
          const depName = line.split(/[=<>[\]~]/)[0].trim().toLowerCase();
          if (depName === 'openai') { push(sdkMap, 'openai', depName); }
          if (depName === 'langchain-openai') { push(sdkMap, 'openai', depName); }
          if (depName === 'anthropic') { push(sdkMap, 'anthropic', depName); }
          if (depName === 'stripe') { push(sdkMap, 'stripe', depName); }
          if (depName === 'dashscope') { push(sdkMap, 'dashscope', depName); }
        }
      } catch { /* skip */ }
    }
  }
  return sdkMap;
}

function push(map: Map<string, string[]>, key: string, value: string) {
  const arr = map.get(key) || [];
  if (!arr.includes(value)) arr.push(value);
  map.set(key, arr);
}

function scanSourceCode(files: string[]): { platformUrls: Map<string, string[]>; endpoints: Map<string, DiscoveredEndpoint[]> } {
  const platformUrls = new Map<string, string[]>();   // slug → base URLs
  const endpoints = new Map<string, DiscoveredEndpoint[]>(); // slug → endpoints

  const sourceExts = new Set(['.ts', '.js', '.tsx', '.jsx', '.py', '.go', '.java', '.rb', '.php']);

  for (const file of files) {
    if (!sourceExts.has(path.extname(file))) continue;
    try {
      const content = fs.readFileSync(file, 'utf-8');
      if (content.length > 500_000) continue; // skip huge files

      // Extract URLs from source
      const urlMatches = content.matchAll(/https?:\/\/[^\s"'`<>,;)\]]+/g);
      for (const m of urlMatches) {
        const url = m[0].replace(/['"`\)]+$/, '');
        if (isInternalUrl(url)) continue;
        const rule = identifyPlatform(url);
        if (rule) {
          const existing = platformUrls.get(rule.slug) || [];
          // Extract base URL (scheme + host)
          try {
            const u = new URL(url);
            const base = `${u.protocol}//${u.host}`;
            if (!existing.includes(base)) existing.push(base);
          } catch { /* skip invalid */ }
          platformUrls.set(rule.slug, existing);
        }
      }

      // Extract endpoint patterns: fetch("...", axios.post("...", etc.
      const endpointPatterns = [
        /(?:fetch|axios\.\w+|requests\.\w+|http\.\w+)\s*\(\s*['"`]([^'"`\s]+)['"`]/gi,
        /\.(?:get|post|put|delete|patch)\s*\(\s*['"`](\/[^'"`\s]*)['"`]/gi,
      ];
      for (const pattern of endpointPatterns) {
        let epMatch;
        while ((epMatch = pattern.exec(content)) !== null) {
          const epPath = epMatch[1];
          if (!epPath.startsWith('/') && !epPath.startsWith('http')) continue;
          if (epPath.startsWith('http') && isInternalUrl(epPath)) continue;

          // Try to determine method
          const methodMatch = content.slice(Math.max(0, epMatch.index - 30), epMatch.index).match(/\.(get|post|put|delete|patch)\s*\(/i);
          const method = methodMatch ? methodMatch[1].toUpperCase() : 'GET';

          // Determine which platform this endpoint belongs to
          const fullUrl = epPath.startsWith('http') ? epPath : '';
          const rule = fullUrl ? identifyPlatform(fullUrl) : null;
          if (rule) {
            try {
              const u = new URL(fullUrl);
              const ep = { method, path: u.pathname, purpose: '' };
              const arr = endpoints.get(rule.slug) || [];
              if (!arr.find(e => e.path === ep.path && e.method === ep.method)) arr.push(ep);
              endpoints.set(rule.slug, arr);
            } catch { /* skip */ }
          }
        }
      }
    } catch { /* skip */ }
  }
  return { platformUrls, endpoints };
}

// --- Main Scanner ---

export function scanProject(projectPath: string): ScanResult {
  const resolved = path.resolve(projectPath);
  const projectName = path.basename(resolved);

  if (!fs.existsSync(resolved)) {
    throw new Error(`项目路径不存在: ${resolved}`);
  }

  const allFiles = walkDir(resolved);
  const skipped: string[] = [];

  // Step 1: Parse .env files
  const { envVars, platformHints } = parseEnvFiles(allFiles);

  // Step 2: Parse dependencies
  const sdkMap = parseDependencies(allFiles);

  // Step 3: Scan source code
  const { platformUrls, endpoints: sourceEndpoints } = scanSourceCode(allFiles);

  // Step 4: Aggregate into DiscoveredApi[]
  const apis: DiscoveredApi[] = [];
  const seenSlugs = new Set<string>();

  // From env hints
  for (const [slug, envKeys] of platformHints) {
    if (seenSlugs.has(slug)) continue;
    const rule = PLATFORM_RULES.find(r => r.slug === slug);
    if (!rule) continue;

    const credentials: DiscoveredCredential[] = [];
    let baseUrl: string | null = null;

    for (const key of envKeys) {
      const value = envVars.get(key);
      if (!value) continue;
      if (isInternalUrl(value)) { skipped.push(value); continue; }

      // Classify the credential
      const upperKey = key.toUpperCase();
      if (upperKey.endsWith('_BASE_URL') || upperKey.endsWith('_ENDPOINT')) {
        baseUrl = value;
      } else {
        const label = ENV_KEY_PATTERNS.find(p => upperKey.endsWith(p.suffix))?.label || key;
        credentials.push({ key, value, label });
      }
    }

    // Also check source URLs
    if (!baseUrl && platformUrls.has(slug)) {
      baseUrl = platformUrls.get(slug)![0];
    }

    if (credentials.length === 0 && !baseUrl) continue; // no real data found

    const eps = sourceEndpoints.get(slug) || [];

    apis.push({
      platform: rule.platform,
      slug,
      baseUrl,
      authType: rule.authType,
      docUrl: rule.docUrl,
      notes: '',
      credentials,
      endpoints: eps,
    });
    seenSlugs.add(slug);
  }

  // From SDK deps that weren't caught by env (e.g. openai SDK used with non-obvious env key)
  for (const [slug] of sdkMap) {
    if (seenSlugs.has(slug)) continue;
    const rule = PLATFORM_RULES.find(r => r.slug === slug);
    if (!rule) continue;

    const urls = platformUrls.get(slug) || [];
    const baseUrl = urls[0] || null;
    const eps = sourceEndpoints.get(slug) || [];

    if (!baseUrl && eps.length === 0) continue;

    apis.push({
      platform: rule.platform,
      slug,
      baseUrl,
      authType: rule.authType,
      docUrl: rule.docUrl,
      notes: '通过 SDK 依赖检测到',
      credentials: [],
      endpoints: eps,
    });
    seenSlugs.add(slug);
  }

  // From source URLs that weren't matched by env or deps
  for (const [slug, urls] of platformUrls) {
    if (seenSlugs.has(slug)) continue;
    const rule = PLATFORM_RULES.find(r => r.slug === slug);
    if (!rule) continue;

    const eps = sourceEndpoints.get(slug) || [];

    apis.push({
      platform: rule.platform,
      slug,
      baseUrl: urls[0],
      authType: rule.authType,
      docUrl: rule.docUrl,
      notes: '通过源码 URL 检测到',
      credentials: [],
      endpoints: eps,
    });
    seenSlugs.add(slug);
  }

  return { projectName, projectPath: resolved, apis, skipped };
}
