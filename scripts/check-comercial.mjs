// Verificare automată a filei Comercial (0035): NIMENI în afara listei de acces
// nu vede, nu scrie și nu urcă fișiere. Se rulează cu conturile demo (toate
// în afara listei), inclusiv un admin.
// Rulare: npm run check:comercial
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const env = Object.fromEntries(
  readFileSync(join(root, '.env.local'), 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => l.split('=').map((s) => s.trim()))
)
const URL_ = env.VITE_SUPABASE_URL
const KEY = env.VITE_SUPABASE_PUBLISHABLE_KEY
const PASSWORD = 'CvrDemo!2026'

async function login(email) {
  const res = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  })
  const body = await res.json()
  if (!body.access_token) throw new Error(`Login eșuat pentru ${email}`)
  return body.access_token
}

const h = (token, extra = {}) => ({ apikey: KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra })

let fails = 0
function check(name, ok, detail = '') {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` (${detail})` : ''}`)
  if (!ok) fails++
}

async function probe(who, token) {
  // 1. funcția de acces spune „nu"
  const rpc = await fetch(`${URL_}/rest/v1/rpc/cvr_comercial_access`, { method: 'POST', headers: h(token, { 'Content-Type': 'application/json' }), body: '{}' })
  const rpcBody = rpc.ok ? await rpc.json() : null
  check(`${who}: fără acces`, rpcBody !== true, `răspuns ${rpc.status} ${JSON.stringify(rpcBody)}`)

  // 2. citirea dă 0 rânduri
  for (const t of ['cvr_partners', 'cvr_contracts']) {
    const r = await fetch(`${URL_}/rest/v1/${t}?select=id`, { headers: h(token) })
    const n = r.ok ? (await r.json()).length : 0
    check(`${who}: ${t} citește 0 rânduri`, n === 0, `status ${r.status}`)
  }

  // 3. scrierea e refuzată
  const ins = await fetch(`${URL_}/rest/v1/cvr_partners`, {
    method: 'POST',
    headers: h(token, { 'Content-Type': 'application/json', Prefer: 'return=minimal' }),
    body: JSON.stringify({ name: `test-intrus-${Date.now()}`, kind: 'client' }),
  })
  check(`${who}: adăugarea unui partener e refuzată`, !ins.ok, `status ${ins.status}`)

  // 4. urcarea unui fișier e refuzată
  const up = await fetch(`${URL_}/storage/v1/object/cvr-contracte/test/intrus-${Date.now()}.pdf`, {
    method: 'POST',
    headers: h(token, { 'Content-Type': 'application/pdf' }),
    body: '%PDF-1.4 test',
  })
  check(`${who}: urcarea în cvr-contracte e refuzată`, !up.ok, `status ${up.status}`)

  // 5. lista fișierelor e goală
  const ls = await fetch(`${URL_}/storage/v1/object/list/cvr-contracte`, {
    method: 'POST',
    headers: h(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ prefix: '', limit: 100 }),
  })
  const files = ls.ok ? await ls.json() : []
  check(`${who}: lista fișierelor e goală`, Array.isArray(files) && files.length === 0, `status ${ls.status}`)
}

await probe('anonim', null)
for (const email of ['admin@cvr.demo', 'finance@cvr.demo', 'site@cvr.demo']) {
  await probe(email, await login(email))
}

console.log(fails === 0 ? '\nToate verificările trec.' : `\n${fails} verificări eșuate.`)
process.exit(fails === 0 ? 0 : 1)
