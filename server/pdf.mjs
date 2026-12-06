// A4 landscape PDF of the report page, printed by a headless browser with the caller's own session.
export async function reportPdf(origin, session) {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })
    await context.addCookies([{ name: 'ks', value: session, url: origin }])
    const page = await context.newPage()
    await page.goto(`${origin}app/#/report`, { waitUntil: 'networkidle', timeout: 60000 })
    await page.locator('article.report').waitFor({ timeout: 30000 })
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(800) // charts resize to the print layout
    return await page.pdf({
      format: 'A4', landscape: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;font-size:8px;color:#555;text-align:center">Karbon Shunya Audit Team · Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
      margin: { top: '10mm', bottom: '14mm', left: '10mm', right: '10mm' },
    })
  } finally {
    await browser.close()
  }
}
