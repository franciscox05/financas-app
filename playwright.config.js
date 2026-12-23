import { execSync } from 'node:child_process'
import { defineConfig, devices } from '@playwright/test'

// Teste de ecrã (`npm run test:ecra`): a app construída, contra a base de dados local (`supabase start`),
// no Chrome que já está instalado e com o tamanho de um iPhone.
const ci = Boolean(process.env.CI)
const app = 'http://127.0.0.1:4173'

function localSupabase() {
  const { VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY } = process.env
  if (VITE_SUPABASE_URL) return { VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY }
  const status = execSync('supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const read = (name) => status.match(new RegExp(`^${name}="(.+)"`, 'm'))?.[1]
  return { VITE_SUPABASE_URL: read('API_URL'), VITE_SUPABASE_ANON_KEY: read('ANON_KEY') }
}

const supabase = localSupabase()
// O teste cria e apaga uma conta: nunca contra a base de dados a sério.
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(supabase.VITE_SUPABASE_URL ?? '')) {
  throw new Error('O teste de ecrã só corre contra o Supabase local (supabase start).')
}

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/resultados',
  timeout: 120_000,
  expect: { timeout: 10_000 },
  retries: ci ? 1 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    ...devices['iPhone 14'],
    browserName: 'chromium',
    channel: 'chrome',
    baseURL: app,
    actionTimeout: 10_000,
    locale: 'pt-PT',
    timezoneId: 'Europe/Lisbon',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npx vite build --outDir e2e/build --emptyOutDir && npx vite preview --outDir e2e/build --host 127.0.0.1 --port 4173 --strictPort',
    url: app,
    env: supabase,
    timeout: 120_000,
  },
})
