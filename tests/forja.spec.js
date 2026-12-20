// End-to-end: every peer in its own BrowserContext (own OPFS, localStorage, IndexedDB), every run in its own room.
import { test, expect } from '@playwright/test'

const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
const room = `forja-test-${runId}`

const watchErrors = (page, tag, errors) => {
  page.on('console', message => { if (message.type() === 'error') errors.push(`${tag}: ${message.text()}`) })
  page.on('pageerror', error => errors.push(`${tag}: ${error.message}`))
}
const nav = (page, view) => page.locator(`.nav-btn[data-view="${view}"]`).click()
const kpi = (page, label) => page.locator('.kpi', { hasText: label }).locator('.kpi-value')

test('a workshop: plan, stock, orders, suppliers, 3D, and a second device in real time', async ({ browser }) => {
  const errors = []
  const contextA = await browser.newContext()
  const a = await contextA.newPage()
  watchErrors(a, 'A', errors)
  await a.goto(`/?room=${room}`)
  await a.getByRole('button', { name: 'Load sample workshop' }).click()
  await expect(a.locator('#status-left')).toContainText('24 items')
  await expect(kpi(a, 'Open orders')).toHaveText('4')

  // Material plan, worked out by hand: actuators 8 needed, 2 free → 6; power supplies 4 needed, 2 free → 2
  await nav(a, 'planning')
  const planRow = name => a.locator('#view-planning tbody tr', { hasText: name }).first()
  await expect(planRow('Linear actuator')).toContainText('6 pcs')
  await expect(planRow('Power supply')).toContainText('2 pcs')
  await expect(planRow('Desk frame')).toContainText('5 pcs')
  await expect(planRow('Steel tube')).toContainText('covered')

  // Catalog search ($text / $like / $startsWith)
  await nav(a, 'catalog')
  await a.fill('#catalog-search', 'oak')
  await expect(a.locator('#item-list li')).toHaveCount(2)

  // A component added with a human click (blur, then a delayed mouseup)
  await a.fill('#catalog-search', 'arc')
  await a.locator('#item-list button', { hasText: 'Standing desk Arc' }).first().click()
  await expect(a.locator('#item-detail h2')).toHaveText('Standing desk Arc')
  await a.locator('.add-row select').selectOption({ label: 'Material · Felt pad' })
  await a.locator('.add-row').getByRole('button', { name: 'Add' }).click({ delay: 150 })
  await expect(a.locator('#item-detail tbody tr', { hasText: 'Felt pad' })).toBeVisible()

  // Ship the ready order: open orders 4 → 3
  await nav(a, 'orders')
  await a.locator('#view-orders tbody tr', { hasText: 'SO-1040' }).getByRole('button', { name: 'Ship' }).click()
  await expect(a.locator('.toast', { hasText: 'SO-1040 shipped' })).toBeVisible()

  // Build a lifting leg from stock, FIFO
  await nav(a, 'catalog')
  await a.fill('#catalog-search', 'lifting')
  await a.locator('#item-list button', { hasText: 'Lifting leg' }).click()
  await a.getByRole('button', { name: 'Build…' }).click()
  await a.locator('#qty-modal').getByRole('button', { name: 'Confirm' }).click()
  await expect(a.locator('.toast', { hasText: 'Lifting leg built' })).toBeVisible()

  // Suppliers: $near within 250 km, then the slider dragged to ~500 km
  await nav(a, 'suppliers')
  const found = a.locator('#view-suppliers .panel-head h3', { hasText: 'found' })
  await expect(found).toHaveText('4 found')
  const range = a.locator('#view-suppliers input[type="range"]')
  // Measure only once the panel's entrance animation has settled
  await range.evaluate(el => Promise.all(el.closest('.panel').getAnimations().map(animation => animation.finished)))
  const box = await range.boundingBox()
  const at = value => box.x + box.width * ((value - 25) / 675)
  await a.mouse.move(at(250), box.y + box.height / 2)
  await a.mouse.down()
  for (const value of [300, 350, 400, 450, 500]) await a.mouse.move(at(value), box.y + box.height / 2, { steps: 3 })
  await a.mouse.up()
  await expect(a.locator('#view-suppliers .range-row span')).toHaveText(/^(4[5-9]\d|5\d\d) km$/)
  await expect(found).toHaveText(/^[78] found$/)

  // 3D: WebGPU on, the whole graph laid out
  await nav(a, 'structure')
  await a.waitForFunction(() => window.forja.graph.state.gpu && window.forja.graph.state.nodes === 24)
  expect((await a.evaluate(() => window.forja.graph.state)).edges).toBe(38)

  // A second device, with its own storage: it catches up, then writes, and A sees it live
  await nav(a, 'overview')
  await expect(kpi(a, 'Open orders')).toHaveText('3')
  const contextB = await browser.newContext()
  const b = await contextB.newPage()
  watchErrors(b, 'B', errors)
  await b.goto(`/?room=${room}`)
  await expect(b.locator('#status-left')).toContainText('24 items', { timeout: 90_000 })
  await expect(kpi(b, 'Open orders')).toHaveText('3')
  await b.getByRole('button', { name: 'New order' }).click()
  const form = b.locator('#order-modal')
  await form.getByLabel('Customer').fill('Retiro Design')
  await form.getByRole('button', { name: 'Create order' }).click()
  await expect(kpi(a, 'Open orders')).toHaveText('4', { timeout: 30_000 })

  await contextA.close()
  await contextB.close()
  expect(errors).toEqual([])
})

test('without WebGPU the structure is a tree', async ({ browser }) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(`/?room=${room}-tree&gpu=0#structure`)
  await page.waitForFunction(() => window.forja)
  await page.evaluate(() => window.forja.seedWorkshop())
  await expect(page.locator('#tree .node', { hasText: 'Workbench Anvil' })).toBeVisible()
  expect(await page.locator('#tree .node').count()).toBeGreaterThan(40)
  await expect(page.locator('#stage-hint')).toContainText('WebGPU is not available')
  await context.close()
})
