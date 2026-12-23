// Corre os testes SQL (`npm run test:db`) contra a base de dados local, vazia e com todas as migrações:
//   supabase db start && npm run test:db
// Cada ficheiro é uma transação que termina em rollback: não deixa nada na base de dados.
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'

const here = new URL('./', import.meta.url)
const projectId = readFileSync(new URL('../config.toml', here), 'utf8').match(/^project_id = "(.+)"/m)[1]
const container = process.env.DB_CONTAINER ?? `supabase_db_${projectId}`
// Superuser: um dos testes troca a função que envia pedidos para a rede.
const psql = ['exec', '-i', container, 'psql', '-v', 'ON_ERROR_STOP=1', '-q', '-U', 'supabase_admin', '-d', 'postgres']

let failed = 0
for (const file of readdirSync(here).filter((f) => f.endsWith('.sql')).sort()) {
  const run = spawnSync('docker', psql, { input: readFileSync(new URL(file, here)), encoding: 'utf8' })
  if (run.error) throw run.error
  if (run.status !== 0) failed += 1
  console.log(run.status === 0 ? `ok     ${file}` : `FALHOU ${file}\n${run.stderr.trim()}\n`)
}
if (failed > 0) {
  console.error(`${failed} testes falharam.`)
  process.exit(1)
}
