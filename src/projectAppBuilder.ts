/**
 * P58 — App Builder helpers for Project Mode.
 * Pure client helpers: question sets, passport mapping, deploy instructions.
 * Does not touch Simple/Expert. No network. No secrets.
 */

export type BuilderPath = 'novice' | 'professional';

export type StackId = 'node_express_react' | 'node_express_api' | 'static_site' | 'auto';

export interface NoviceAnswers {
  idea: string;
  kind: 'website' | 'app' | 'bot' | 'utility' | 'other';
  needsAuth: 'yes' | 'no' | 'unsure';
  needsDb: 'yes' | 'no' | 'unsure';
  language: 'en' | 'ru' | 'other';
  constraints: string;
  stack: StackId;
}

export interface StackTemplate {
  id: StackId;
  label: string;
  summary: string;
  /** Hints embedded into the code-build goal so the model fills a coherent scaffold. */
  buildHints: string;
}

export const STACK_TEMPLATES: StackTemplate[] = [
  {
    id: 'node_express_react',
    label: 'Web app (Node + Express + React)',
    summary: 'Frontend + API server + optional database. Good default for interactive sites.',
    buildHints:
      'Create a small full-stack app: Node.js Express API, React (Vite) frontend, package.json, .env.example, README. Include GET /api/health. Source only; do not run code.',
  },
  {
    id: 'node_express_api',
    label: 'API only (Node + Express)',
    summary: 'Backend API without a complex UI. Suitable for services and bots.',
    buildHints:
      'Create a small Node.js Express API: package.json, src/server entry, .env.example, README. Include GET /health. Source only; never run on the host.',
  },
  {
    id: 'static_site',
    label: 'Static site (HTML/CSS/JS)',
    summary: 'Simple pages without a heavy backend.',
    buildHints:
      'Create a static site: index.html, styles, minimal JS, README with local-open and static-hosting steps. Source only.',
  },
  {
    id: 'auto',
    label: 'Choose for me',
    summary: 'Pick the simplest stack that fits the idea.',
    buildHints:
      'Choose the simplest stack: Node+Express+React for interactive sites, static for pure pages, Express-only for APIs. Add .env.example for servers, and a README. Source only.',
  },
];

export const NOVICE_KIND_OPTIONS: { id: NoviceAnswers['kind']; label: string; hint: string }[] = [
  { id: 'website', label: 'Website / web app', hint: 'People open it in a browser' },
  { id: 'app', label: 'Personal cabinet / app', hint: 'Users sign in and work with their data' },
  { id: 'bot', label: 'Bot or automation', hint: 'Reacts to messages or schedules' },
  { id: 'utility', label: 'Small utility', hint: 'Script or tool, not a full product' },
  { id: 'other', label: 'Something else', hint: 'Describe in the idea text' },
];

export function emptyNoviceAnswers(): NoviceAnswers {
  return {
    idea: '',
    kind: 'website',
    needsAuth: 'unsure',
    needsDb: 'unsure',
    language: 'en',
    constraints: '',
    stack: 'auto',
  };
}

/** Map wizard answers into a Project Passport shape (existing schema). */
/** Passport fields without status — caller sets proposed | confirmed. */
export type NovicePassportFields = {
  projectType: string;
  goal: string;
  users: string;
  inputsOutputs: string;
  constraints: string;
  securityData: string;
  successCriteria: string;
  budget: { calls: number; tokens: number; executorRuns: number };
  executor: 'model_patch' | 'manual';
  humanLevel: 'supervised';
};

export function passportFromNoviceAnswers(a: NoviceAnswers): NovicePassportFields {
  const stack = STACK_TEMPLATES.find((s) => s.id === a.stack) ?? STACK_TEMPLATES[3];
  const authLine =
    a.needsAuth === 'yes' ? 'Users must sign in.' : a.needsAuth === 'no' ? 'No user accounts required.' : 'Auth: decide during design.';
  const dbLine =
    a.needsDb === 'yes' ? 'Needs persistent storage (database).' : a.needsDb === 'no' ? 'No database required.' : 'Storage: decide during design.';
  const lang =
    a.language === 'ru' ? 'Russian UI preferred.' : a.language === 'en' ? 'English UI.' : 'UI language as stated in the idea.';

  return {
    projectType: `${a.kind} · stack hint: ${stack.label}`,
    goal: a.idea.trim(),
    users: a.kind === 'utility' || a.kind === 'bot' ? 'Operator / developer' : 'End users in a browser',
    inputsOutputs: `Kind: ${a.kind}. ${authLine} ${dbLine} ${lang}`,
    constraints: [a.constraints.trim(), 'No automatic GitHub or Render integration — deliver a source ZIP and clear manual deploy steps only.', stack.summary]
      .filter(Boolean)
      .join(' '),
    securityData: 'Do not embed secrets. Use .env.example. No production credentials in source.',
    successCriteria:
      'A source ZIP that runs locally with documented commands, has a README with manual deploy steps, and matches the stated goal.',
    budget: { calls: 40, tokens: 200000, executorRuns: 8 },
    executor: 'model_patch',
    humanLevel: 'supervised',
  };
}

/** Goal string passed to existing /code/build so the model produces a more complete scaffold. */
export function buildGoalFromNoviceAnswers(a: NoviceAnswers): string {
  const stack = STACK_TEMPLATES.find((s) => s.id === a.stack) ?? STACK_TEMPLATES[3];
  const parts = [
    `Build a complete small project as source files only (ZIP). Goal: ${a.idea.trim()}`,
    `Product kind: ${a.kind}.`,
    `Auth: ${a.needsAuth}. Database: ${a.needsDb}. UI language: ${a.language}.`,
    a.constraints.trim() ? `Constraints: ${a.constraints.trim()}` : '',
    stack.buildHints,
    'Always include README.md: what this is, how to run locally, how to put the code on GitHub and connect a host by hand.',
    'Always include .env.example when there is a server. Never put real secrets in the ZIP.',
    'Keep the project small and runnable. Prefer clarity over features.',
  ];
  return parts.filter(Boolean).join('\n');
}

/**
 * Post-download usage text. Static sites open locally; server stacks may mention hosting.
 * P127.12: do not push hosting as the default for browser-only ZIPs.
 */
export function manualDeployInstructions(projectName: string, options?: { stack?: string | null }): string {
  const name = projectName.trim() || 'your-project';
  const stack = (options?.stack || '').toLowerCase();
  const looksStatic =
    !stack ||
    stack.includes('static') ||
    stack === 'auto' ||
    stack === 'static_site';
  if (looksStatic) {
    return [
      `## How to use this ZIP (${name})`,
      '',
      '1. Download and unpack the archive on your computer or tablet.',
      '2. Open `index.html` in a browser (double-click or “Open with”).',
      '3. If the app uses ES modules, prefer a tiny local static server only when the browser blocks `file://` imports.',
      '4. To change the program in BiForge: use **Improve this program** with this ZIP selected, or upload your own ZIP on the Files tab.',
      '',
      'BiForge does not publish this ZIP for you. Nothing is pushed to GitHub or a host unless you do it yourself.',
    ].join('\n');
  }
  return [
    `## How to use this ZIP (${name})`,
    '',
    '1. Unpack the archive on your computer.',
    '2. Read README.md inside — it lists local run commands.',
    '3. Copy `.env.example` to `.env` and fill in values if needed (never commit real secrets).',
    '4. Create a new empty repository on GitHub and upload the unpacked files.',
    '5. On Render: create a Web Service and connect that GitHub repo.',
    '6. Set build and start commands from the README; add variables from `.env.example`.',
    '7. Deploy. Open the health URL if the README mentions one.',
    '',
    'BiForge does not push to GitHub or a host for you. You stay in control of the account and the merge.',
  ].join('\n');
}

/** Suggested project name from the idea (safe, short, readable in the project list). */
export function suggestProjectName(idea: string): string {
  const tokens = idea
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9а-яё\s-]/gi, '')
    .split(/\s+/)
    .filter((t) => t && !/^(создай|сделай|напиши|построй|create|make|build|write|me|мне|a|an|the|и|or|for|with|simple|простую|простое|простой)$/i.test(t));
  // Drop generic kind words ("игру", "app") when something more specific is left, so "создай игру тетрис" becomes "тетрис".
  const specific = tokens.filter((t) => !/^(игру|игра|игры|программу|программа|приложение|сайт|game|app|program|website)$/i.test(t));
  const base = (specific.length ? specific : tokens).slice(0, 3).join('-').slice(0, 28);
  return base || 'my-app';
}

export const BUILDER_STATE_KEY = 'appBuilder';

export type AppBuilderState = {
  path: BuilderPath;
  answers?: NoviceAnswers;
  phase?: 'choose' | 'wizard' | 'workspace';
};
