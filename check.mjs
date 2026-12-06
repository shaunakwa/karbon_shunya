// Headless check. `npm run check` tests the built site; `npm run check -- <url>` tests a deployed one.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'

Object.assign(process.env, { MANAGER_PASSWORD: 'm-check', AUDITOR_PASSWORD: 'a-check', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '' }) // never calls the paid API
const { start } = await import('./server/index.mjs')

const local = process.argv[2] ? null : await start({ port: 0, database: ':memory:' })
const base = process.argv[2] ?? local.url
const browser = await chromium.launch()
let failed = false
mkdirSync('.screenshots', { recursive: true })

for (const width of [1280, 360]) {
  for (const path of ['', 'app/']) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    const problems = []
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
    page.on('pageerror', (e) => problems.push(e.message))
    page.on('requestfailed', (r) => problems.push(`request failed ${r.url()}`))
    page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`))
    await page.goto(base + path, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    problems.push(...(await page.evaluate(async () => {
      const out = []
      if (!document.querySelector('h1')) out.push('page did not render')
      if (document.documentElement.scrollWidth > innerWidth) out.push('horizontal overflow')
      if ([...document.images].some((i) => !i.naturalWidth)) out.push('broken image')
      const hero = document.querySelector('.hero')
      if (hero && getComputedStyle(hero).backgroundColor !== 'rgb(18, 33, 28)') out.push('hero lost its dark background')
      const cta = document.querySelector('header nav .btn')
      if (cta && innerWidth - cta.getBoundingClientRect().right < 20) out.push('header button touches the edge')
      for (const a of document.querySelectorAll('a[href]')) {
        const href = a.getAttribute('href')
        if (href.startsWith('#/')) continue
        if (href.startsWith('#')) { if (!document.getElementById(href.slice(1))) out.push(`missing anchor ${href}`) }
        else if (!(await fetch(a.href)).ok) out.push(`broken link ${href}`)
      }
      return out
    })))
    await page.screenshot({ path: `.screenshots/${width}-${path ? 'app' : 'home'}.png`, fullPage: true })
    console.log(width, `/${path}`, problems.length ? problems : 'ok')
    failed ||= problems.length > 0
    await page.close()
  }
}
// Demo flow: sign in, filter, approve, upload each file type, sensor feed, switch role.
for (const width of [1280, 360]) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' }) // no chart animation in screenshots
  const problems = []
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()))
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`))
  const expect = (ok, what) => ok || problems.push(what)
  const total = async () => Number((await page.getByTestId('total').textContent()).replaceAll(',', ''))
  const rows = () => page.getByRole('button', { name: 'Approve' }).count()
  const fits = async (view) => {
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth ? null : [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.scroll')).slice(0, 4).map((e) => `${e.tagName}.${e.className} ${Math.round(e.getBoundingClientRect().right)}`).join(', '))
    expect(wide === null, `overflow on ${view}: ${wide}`)
  }
  const shot = (name) => page.screenshot({ path: `.screenshots/${width}-${name}.png`, fullPage: true })
  const drawn = () => page.locator('canvas').evaluateAll((list) => list.filter((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v)).length)
  const signIn = async (role, password) => {
    await page.locator('label.lg-account', { hasText: role === 'manager' ? 'Energy Manager' : 'Auditor' }).click()
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.getByRole('heading', { name: 'Report details' }).waitFor({ timeout: 8000 })
  }
  const signOut = async () => { await menu(); await page.getByRole('button', { name: 'Sign out' }).click() }
  const menu = async () => { if (width < 820) await page.getByRole('button', { name: 'Menu' }).click() }
  const go = async (name) => { await menu(); await page.getByRole('link', { name }).first().click() }
  const importRows = async (count) => {
    await page.getByRole('button', { name: `Import ${count} rows` }).click({ timeout: 15000 })
    await page.getByText(`Imported ${count} rows`).waitFor({ timeout: 3000 })
  }
  try {
    await page.goto(base, { waitUntil: 'networkidle' })
    const advertised = Number((await page.locator('.big').textContent()).split(' ')[0].replaceAll(',', ''))
    await page.goto(`${base}app/`, { waitUntil: 'networkidle' })
    await signIn('auditor', 'a-check')

    // Audit module: lands on manual input, then dashboard and report.
    await page.getByRole('heading', { name: 'Report details' }).waitFor({ timeout: 5000 })
    // Both widths share one server, so start each from a fresh sample.
    await page.evaluate(() => fetch('../api/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }))
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByRole('heading', { name: 'Report details' }).waitFor({ timeout: 5000 })
    await fits('manual input')
    await shot('manual-input')
    for (const step of ['Process flow', 'Energy & production', 'Scope 3', 'Machines & motors', 'Performance', 'Maintenance log', 'ENCON & LCA']) {
      await page.getByRole('button', { name: new RegExp(step) }).first().click()
      await fits(step)
    }
    await go('Dashboard')
    await page.locator('canvas').nth(8).waitFor()
    await page.waitForTimeout(300)
    expect((await drawn()) === 9, `expected 9 audit charts, got ${await drawn()}`)
    expect((await page.getByText('Scope 3 (estimate, value chain)').count()) >= 1 && (await page.getByText('DUMMY / estimate').count()) >= 1, 'Scope 3 box missing on the dashboard')
    expect((await page.getByText(/Gas \d+%.*Electricity \d+%|Electricity \d+%.*Gas \d+%/).count()) >= 2, 'energy split line missing on the dashboard')
    await fits('audit dashboard')
    await shot('audit-dashboard')
    await go('Audit report')
    await page.getByRole('heading', { name: /^Form 3/ }).waitFor()
    // BEE chapter order: front matter, executive summary, chapters 1 to 9, annexures A to F.
    const heads = await page.locator('.report h2').allInnerTexts()
    const at = (re) => heads.findIndex((h) => re.test(h))
    const order = [/^Declaration/, /^Table of Contents/, /^List of Tables/, /^Abbreviations/, /^Executive Summary/, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => new RegExp(`^${n}\. `)), ...'ABCDEF'.split('').map((l) => new RegExp(`^Annexure ${l}:`))].map(at)
    expect(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), `report headings out of order: ${heads.join(' | ')}`)
    // Formula cards live in Annexure B only; the body points to them.
    expect((await page.locator('.report .calcs').count()) > 0 && (await page.locator('.report .calcs').count()) === (await page.locator('#annex-b .calcs').count()), 'formula cards found outside Annexure B')
    expect((await page.locator('.calc-ref').count()) > 5, 'chapters do not refer to the calculation sheets')
    expect((await page.locator('#annex-c').count()) === 1 && (await page.getByRole('heading', { name: /^Form 1/ }).count()) === 1 && (await page.getByRole('heading', { name: /^Form 2/ }).count()) === 1, 'Forms 1 to 3 missing')
    const findingCount = await page.locator('ol.findings li').count()
    expect(findingCount >= 6 && findingCount <= 10, `expected 6 to 10 key findings, got ${findingCount}`)
    expect((await page.locator('#ch8').innerText()).includes('AI recommendations not generated for this version of the report.'), 'chapter 8 AI-off text missing')
    expect((await page.locator('#ch9 p').allInnerTexts()).join(' ').split(/\s+/).length >= 150, 'conclusion is too short')
    expect((await page.locator('#ch4').innerText()).includes('Scope 3 (estimate, value chain)'), 'Scope 3 estimate not shown separately in chapter 4')
    expect((await page.locator('.sample-mark').count()) >= 1, 'sample watermark missing')
    expect((await page.locator('.sec').count()) >= 14, 'report sections missing')
    expect((await page.locator('.watermark').count()) === 1, 'unsigned report must be a draft')
    // Sign-off needs an accreditation number; the signature then fills Form 1 and Form 2, and the Energy Manager lines stay blank.
    await page.getByLabel('Signing auditor name').fill('Check Auditor')
    expect(await page.getByRole('button', { name: 'Sign off report' }).isDisabled(), 'sign-off allowed without an accreditation number')
    await page.getByLabel('Accreditation number').fill('AEA-0001')
    await page.getByLabel('Designation').fill('Accredited Energy Auditor')
    await page.getByRole('button', { name: 'Sign off report' }).click()
    await page.getByText(/Issued · signed off by Check Auditor/).waitFor({ timeout: 5000 })
    expect((await page.getByText('Digitally signed by Check Auditor (AEA-0001), Accredited Energy Auditor').count()) === 2, 'signature missing from Form 1 or Form 2')
    expect(/\d{2}-\d{2}-\d{4}, \d{2}:\d{2} IST/.test(await page.locator('.form').first().innerText()), 'IST date missing')
    expect((await page.getByTestId('manager-line').evaluateAll((l) => l.every((x) => x.textContent.endsWith('______________')))) === true, 'Energy Manager line was filled')
    await fits('report')
    await shot('report')
    if (width > 1000) {
      await page.emulateMedia({ media: 'print' })
      await page.pdf({ path: '.screenshots/report.pdf', format: 'A4', landscape: true, printBackground: true, preferCSSPageSize: true })
      await page.emulateMedia({ media: 'screen' })
      // The signature block must not split: every PDF page that has the signature line also has the Date line.
      const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
      const doc = await getDocument({ data: new Uint8Array(readFileSync('.screenshots/report.pdf')) }).promise
      let signed = 0
      for (let i = 1; i <= doc.numPages; i++) {
        const text = (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ')
        if (text.includes('Digitally signed by Check Auditor')) { signed++; expect(/Date: .*\d{2}-\d{2}-\d{4}/.test(text), `signature split from its date on PDF page ${i}`) }
      }
      expect(signed === 2, `expected the signature on 2 PDF pages, got ${signed}`)
    }
    await go('Ledger overview')
    await page.getByTestId('total').waitFor()
    const start = await total()
    expect(start === advertised, `landing shows ${advertised}, dashboard ${start}`)
    await fits('dashboard')
    await shot('dashboard')
    await page.getByLabel('Period').selectOption('Financial year')
    expect((await total()) > start * 8, 'financial year filter')
    await page.getByLabel('Period').selectOption('This month')
    await page.getByLabel('Job').selectOption('JOB-2291')
    expect((await total()) < start / 2, 'job filter')
    await page.getByLabel('Job').selectOption('')
    expect((await rows()) === 4, 'expected 4 approvals')

    // Analysis pages: charts actually draw, scopes reconcile with the dashboard, filters carry through.
    await go('Analytics')
    await page.locator('canvas').nth(4).waitFor()
    await page.waitForTimeout(300)
    expect((await drawn()) === 5, `expected 5 drawn charts, got ${await drawn()}`)
    await fits('analytics')
    await shot('analytics')
    await page.getByRole('combobox', { name: /^Machine/ }).selectOption('BLR-06')
    await page.getByRole('img', { name: /Monthly output and energy:.* t steam, \d+ SCM/ }).waitFor({ timeout: 3000 })
    await page.getByRole('combobox', { name: /^Machine/ }).selectOption('')
    await go('ESG · Scopes')
    await page.getByTestId('scope-1').waitFor()
    const scopes = await Promise.all([1, 2, 3].map(async (i) => Number((await page.getByTestId(`scope-${i}`).textContent()).replaceAll(',', ''))))
    expect(Math.abs(scopes[0] + scopes[1] + scopes[2] - start) < 0.2, `scopes ${scopes} do not add to ${start}`)
    await page.waitForTimeout(300)
    expect((await drawn()) === 2, 'ESG charts missing')
    await fits('esg')
    await shot('esg')
    await go('Machine footprint')
    await page.locator('.machine').first().waitFor({ timeout: 3000 })
    expect((await page.locator('.machine').count()) === 7, 'expected 7 machine cards')
    await fits('machines')
    await shot('machines')
    await page.getByRole('combobox', { name: /^Machine/ }).selectOption('FUR-03')
    expect((await page.locator('.machine').count()) === 1, 'machine filter ignored')
    await page.getByRole('combobox', { name: /^Machine/ }).selectOption('')

    // LCA page: three tabs. Product footprint -> click a batch -> Material flow; Circularity inputs and warnings.
    await go('Product LCA')
    await page.locator('.batches tbody tr').first().waitFor({ timeout: 5000 })
    const batchCount = await page.locator('.batches tbody tr').count()
    expect(batchCount >= 40, `expected >=40 batches, got ${batchCount}`)
    expect((await page.getByRole('tab').count()) === 3, 'expected three tabs')
    expect(Number((await page.getByTestId('per-unit').textContent()).replaceAll(',', '')) > 0, 'no per-unit footprint')
    await page.getByTestId('hash').waitFor({ timeout: 5000 })
    expect((await page.getByTestId('hash').textContent()).length === 64, 'fingerprint not a SHA-256 hex')
    expect((await page.locator('.stage-bar i').count()) === 3, 'expected materials, process energy and facility overhead in the stage bar')
    await page.getByRole('combobox', { name: 'Product' }).selectOption({ label: 'Colour-coated coil' })
    await page.locator('.batches tbody tr').first().click()
    await page.locator('.flow li').first().waitFor({ timeout: 5000 })
    expect((await page.getByRole('tab', { name: 'Material flow' }).getAttribute('aria-selected')) === 'true', 'clicking a batch did not open Material flow')
    expect((await page.locator('.flow li').count()) === 6, 'expected intake, four lines and dispatch')
    expect((await page.getByTestId('overhead').count()) === 1, 'facility overhead line missing')
    expect(/Stages .* \+ facility overhead .* = batch total/.test(await page.getByTestId('reconcile').textContent()), 'reconcile line missing')
    expect((await page.getByRole('status').filter({ hasText: 'Chain matches ledger' }).count()) === 1, 'ledger badge not shown on an untouched batch')
    expect((await page.getByTestId('balance').textContent()) === 'Mass balanced', 'mass balance not shown')
    expect((await page.getByTestId('with-without').count()) === 1, 'with and without returns not shown on Material flow')
    const before = Number(await page.getByTestId('per-unit').textContent())
    await page.locator('.flow button').nth(4).click()
    await page.getByLabel('Scrap / loss (t)').fill('900')
    expect(Number(await page.getByTestId('per-unit').textContent()) > before, 'extra scrap did not raise the footprint')
    expect((await page.getByRole('status').filter({ hasText: 'not from the ledger' }).count()) === 1, 'what-if badge missing')
    await page.getByRole('button', { name: 'Reset batch' }).click()
    expect(Number(await page.getByTestId('per-unit').textContent()) === before, 'reset batch failed')
    await page.getByRole('button', { name: 'Simulate fix' }).first().click()
    await fits('lca')
    await shot('lca')
    const dlPromise = page.waitForEvent('download', { timeout: 5000 })
    await page.getByRole('button', { name: 'Export audit CSV' }).click()
    const download = await dlPromise
    expect(/-audit\.csv$/.test(download.suggestedFilename()), `bad audit filename ${download.suggestedFilename()}`)

    await page.getByRole('tab', { name: 'Product footprint' }).click()
    expect((await page.getByTestId('with-without').count()) === 1, 'with and without returns not shown on Product footprint')
    expect((await page.locator('.batches th', { hasText: 'Without returns' }).count()) === 1, 'Without returns column missing')

    await page.getByRole('tab', { name: 'Circularity' }).click()
    await page.getByRole('button', { name: 'Add motors from audit' }).click()
    expect((await page.getByLabel(/^Machine, row/).count()) >= 6, 'motors not added')
    // Machine second life: T1 numbers typed into the first row.
    const row = (label) => page.getByLabel(`${label}, row 1`, { exact: true })
    for (const [label, v] of [['Rated kW', '7.5'], ['Load %', '80'], ['Running hours per year', '1000'], ['Old efficiency %', '86'], ['New efficiency %', '90'], ['Embodied carbon (kg CO₂e)', '300']]) await row(label).fill(v)
    await page.getByLabel('Condition, row 1', { exact: true }).selectOption('Good')
    const firstRow = page.locator('table.entry').first().locator('tbody tr').first()
    await page.waitForTimeout(100)
    const text = await firstRow.textContent()
    expect(/Reuse: keep as standby spare/.test(text) && /Rule 3/.test(text) && /1,433/.test(text), `second life row wrong: ${text.slice(-160)}`)
    // Returned material: a row with returned above total input shows a red warning and is not counted.
    await page.getByLabel('Returned used as input (t), row 1', { exact: true }).fill('5000')
    expect((await page.locator('table.entry').nth(1).locator('tbody tr').first().locator('.problem').count()) === 1, 'returned above input did not warn')
    await fits('lca-circular')
    await shot('lca-circular')

    // XYZ Company sample: load it, DUMMY values are listed, audit numbers, LCA plant and circularity rows.
    await go('Manual input')
    page.once('dialog', (d) => d.accept())
    await page.getByRole('button', { name: 'Load XYZ Company sample' }).click()
    await page.getByText('Values in this sample that are not from the source audit report').waitFor({ timeout: 5000 })
    expect((await page.getByText('DUMMY').count()) > 5, 'DUMMY values not marked on screen')
    await go('Dashboard')
    await page.getByText('XYZ Company sample: values come from the audit report').waitFor({ timeout: 5000 })
    { const t = await page.locator('main').textContent(); expect(/18,05[56]/.test(t), `XYZ total TOE not shown: ${t.slice(0, 400)}`) }
    await go('Product LCA')
    await page.locator('.batches tbody tr').first().waitFor({ timeout: 5000 })
    expect((await page.locator('.batches tbody tr').count()) === 48, 'XYZ should show 48 monthly batches')
    expect((await page.getByLabel('Plant').inputValue()) === 'xyz', 'XYZ plant not selected')
    expect((await page.locator('.batches th', { hasText: 'Without returns' }).count()) === 1, 'XYZ with and without returns column missing')
    await page.getByRole('tab', { name: 'Circularity' }).click()
    expect(/Resell/.test(await page.locator('table.entry').first().textContent()), 'XYZ second life did not show Resell')
    await fits('lca-xyz')
    await shot('lca-xyz')
    await page.evaluate(() => fetch('../api/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }))
    await go('Ledger overview')

    await page.getByRole('button', { name: 'Approve' }).first().click()
    const approved = await total()
    expect(approved > start, 'approval did not raise the total')
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByTestId('total').waitFor()
    expect((await rows()) === 3 && (await total()) === approved, 'approval did not persist')

    await go('Meter data')
    const picker = page.getByLabel('Choose a file')
    for (const type of ['csv', 'xlsx', 'pdf']) {
      await picker.setInputFiles(`public/data/upload-examples/example.${type}`)
      await page.getByText('4 valid rows, 0 with problems').waitFor({ timeout: 15000 })
      await importRows(4)
    }
    await picker.setInputFiles('public/data/upload-examples/example.csv')
    await page.getByText('0 valid rows, 4 with problems').waitFor({ timeout: 5000 })
    expect(await page.getByRole('button', { name: 'Import 0 rows' }).isDisabled(), 'duplicates importable')
    await picker.setInputFiles({ name: 'broken.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('not a workbook') })
    await page.getByText('Could not read this input').waitFor({ timeout: 5000 })
    await fits('file upload')
    await shot('upload')

    await page.getByRole('button', { name: 'Sensor feed' }).click()
    await page.getByRole('button', { name: 'Simulate missing readings' }).click()
    await page.getByRole('button', { name: /^Import [1-9]\d* rows/ }).click()
    await page.getByText(/^Imported \d+ rows/).first().waitFor()
    expect(Number(await page.getByTestId('imported-iot').textContent()) > 0, 'no sensor rows')
    expect((await page.getByTestId('imported-manual').textContent()) === '12', 'expected 12 file rows')
    await fits('sensor feed')
    await shot('sensor')

    await go('Ledger overview')
    await page.reload({ waitUntil: 'networkidle' })
    await page.getByTestId('total').waitFor()
    expect((await total()) > approved, 'imports did not raise the total after reload')
    await menu()
    await page.getByRole('button', { name: 'Reset ledger demo data' }).click()
    if (width < 820) await menu()
    expect((await total()) === start && (await rows()) === 4, 'reset failed')

    await signOut()
    await signIn('manager', 'm-check')
    await go('Ledger overview')
    expect((await rows()) === 0, 'energy manager can approve')
    await go('Meter data')
    await page.getByRole('button', { name: 'Manual entry' }).click()
    await page.getByRole('heading', { name: 'Manual entry' }).waitFor({ timeout: 3000 })
    const send = page.getByRole('button', { name: 'Submit for approval' })
    await send.click()
    await page.getByRole('alert').getByText('quantity is empty').waitFor({ timeout: 3000 })
    await page.getByRole('button', { name: /^Fill the first/ }).click()
    await page.getByLabel(/^Quantity/).fill('1000')
    await page.getByLabel(/^Output/).fill('10')
    expect(Number(await page.getByTestId('estimate').textContent()) > 0, 'no live estimate')
    await page.getByText('far from the benchmark').waitFor({ timeout: 3000 })
    await fits('manual entry')
    await shot('entry')
    await send.click()
    await page.getByText('Submitted for approval.').waitFor({ timeout: 3000 })
    expect((await page.locator('.state.pending').count()) >= 1, 'submission not listed')
    await go('Ledger overview')
    expect((await total()) === start, 'unapproved entry changed the total')
    await signOut()
    await signIn('auditor', 'a-check')
    await go('Approvals')
    await page.reload({ waitUntil: 'networkidle' })
    const waiting = async () => Number(await page.getByTestId('pending').textContent())
    await page.getByTestId('pending').waitFor()
    expect((await waiting()) === 5, `expected 5 pending, got ${await waiting()}`)
    await fits('approvals')
    await shot('approvals')
    await page.getByRole('button', { name: /^Approve .*1,000/ }).click()
    await page.getByRole('button', { name: /^Reject / }).first().click()
    expect((await waiting()) === 3, 'queue did not shrink')
    expect((await page.locator('.state.approved').count()) === 1 && (await page.locator('.state.rejected').count()) === 1, 'history wrong')
    await go('Ledger overview')
    expect((await total()) > start, 'approved entry did not raise the total')
    await go('Meter data')
    await page.getByRole('button', { name: 'Manual entry' }).click()
    await page.getByRole('combobox', { name: /^Machine/ }).selectOption('PLANT')
    await page.getByLabel(/^Activity/).selectOption('steel')
    await page.getByLabel(/^Quantity/).fill('500')
    expect((await page.getByTestId('estimate').textContent()) === '1.15', 'plant-level estimate wrong')
    await page.getByLabel('Shift').selectOption('')
    await page.getByLabel(/reference/).fill('BILL-1')
    await send.click()
    await page.getByText('Submitted for approval.').waitFor({ timeout: 3000 })
    await signOut()
    await page.getByRole('button', { name: 'Sign in' }).waitFor({ timeout: 3000 })
  } catch (e) {
    problems.push(e.message.split('\n').slice(0, 4).join(' | '))
    await shot('failure')
  }
  console.log(width, 'demo flow', problems.length ? problems : 'ok')
  failed ||= problems.length > 0
  await page.close()
}

// The published site: files only, served under a repository path on github.io.
if (local) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('request', (r) => r.url().includes('/api/') && problems.push(`static demo called ${r.url()}`))
  await page.route('https://demo.github.io/**', (route) => {
    let path = new URL(route.request().url()).pathname.replace(/^\/repo\//, '')
    if (!path || path.endsWith('/')) path += 'index.html'
    const file = new URL(`./dist/${path}`, import.meta.url)
    const type = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', csv: 'text/csv' }[path.split('.').pop()]
    return existsSync(file) ? route.fulfill({ body: readFileSync(file), contentType: type }) : route.fulfill({ status: 404 })
  })
  try {
    await page.goto('https://demo.github.io/repo/app/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: /^Auditor/ }).click()
    await page.getByRole('heading', { name: 'Report details' }).waitFor({ timeout: 8000 })
    await page.getByLabel('Client / designated consumer').fill('Static Check Plant')
    await page.getByText('Saved', { exact: true }).waitFor({ timeout: 5000 })
    await page.reload({ waitUntil: 'networkidle' })
    if ((await page.getByLabel('Client / designated consumer').inputValue()) !== 'Static Check Plant') problems.push('edit did not persist')
    await page.getByRole('link', { name: 'Audit report' }).click()
    await page.getByLabel('Signing auditor name').fill('Check Auditor')
    await page.getByLabel('Accreditation number').fill('AEA-0001')
    await page.getByRole('button', { name: 'Sign off report' }).click()
    await page.getByText(/Issued · signed off by Check Auditor/).waitFor({ timeout: 5000 })
    if ((await page.getByText('Digitally signed by Check Auditor (AEA-0001)').count()) !== 2) problems.push('static demo: signature missing from Form 1 or Form 2')
  } catch (e) { problems.push(e.message.split('\n')[0]) }
  console.log('static demo', problems.length ? problems : 'ok')
  failed ||= problems.length > 0
  await page.close()
}

await browser.close()
local?.server.close()
process.exit(failed ? 1 : 0)
