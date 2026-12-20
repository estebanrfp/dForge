/**
 * Roles, governance and the adversarial case.
 *
 * Governance onboards a newcomer by time alone; the owner signs each trade; every peer —
 * including one that took no part — reads the same roles. Then the trades are attacked with
 * code we did not write: a second GenosDB instance in the attacker's page, their real key,
 * no interface in the way. Whatever their role does not carry must count for nothing on the
 * owner's screen, and whatever the engine refuses must never reach it.
 */
import { test, expect } from '@playwright/test'
import { ALICE, BOB, ENGINE_URL, OWNER, RUN, abbr, kpi, nav, openPeer, personRow, roleOf } from './peers.js'

const room = `roles-${RUN}`
const DB = `dforja-${room}`
const SO_READY = `${OWNER.address}:order:sample-so4`
const ACTUATOR = 'Linear actuator 1000 N'

/** Free quantity of an item, read off its card in the catalog. */
const freeOf = async (page, name) => {
  await nav(page, 'catalog')
  await page.fill('#catalog-search', name.split(' ')[0])
  await page.locator('#item-list button', { hasText: name }).first().click()
  await expect(page.locator('#item-detail h2')).toHaveText(name)
  return page.locator('#item-detail .fact', { hasText: 'free' }).locator('b')
}

/** Code we did not write: the attacker's own engine instance, signed with their real key. */
const forge = (page, who, writes) => page.evaluate(async ([engineUrl, db, owner, mnemonic, writes]) => {
  const { gdb } = await import(engineUrl)
  const tampered = await gdb(db, { rtc: true, sm: { superAdmins: [owner] } })
  await tampered.sm.loginOrRecoverUserWithMnemonic(mnemonic)
  // A forged op that never left the machine would prove nothing: wait for peers first.
  const deadline = Date.now() + 30_000
  let peers = 0
  while (Date.now() < deadline && !(peers = Object.keys(tampered.room?.getPeers?.() ?? {}).length)) await new Promise(resolve => setTimeout(resolve, 250))
  const results = []
  for (const [id, value] of writes) {
    try { await tampered.put(value, id); results.push('sent') } catch (error) { results.push(`threw: ${error.message}`) }
  }
  await new Promise(resolve => setTimeout(resolve, 3000))   // let the ops travel before the page moves on
  return { peers, results }
}, [ENGINE_URL, DB, OWNER.address, who.mnemonic, writes])

test('governance onboards, the owner signs trades, and forged facts count for nothing', async ({ browser }) => {
  test.setTimeout(300_000)
  const errors = []

  // The owner opens the workshop; this window runs the governance engine for the whole test.
  const owner = await openPeer(browser, OWNER, room, errors, 'owner')
  await expect(roleOf(owner.page)).toHaveText('owner')
  await owner.page.getByRole('button', { name: 'Load sample workshop' }).click()
  await expect(owner.page.locator('#status-left')).toContainText('24 items')
  await nav(owner.page, 'team')
  await expect(owner.page.locator('#view-team [data-engine="on"]')).toBeVisible()

  // Alice arrives as a guest: she reads everything and signs nothing.
  const alice = await openPeer(browser, ALICE, room, errors, 'alice')
  await expect(roleOf(alice.page)).toHaveText('guest')
  await expect(alice.page.locator('#status-left')).toContainText('24 items', { timeout: 90_000 })
  await nav(alice.page, 'orders')
  await expect(alice.page.getByRole('button', { name: 'New order' })).toBeDisabled()

  // Governance: after 8 s watched unchanged, the owner's window signs her in as a member.
  await expect(roleOf(alice.page)).toHaveText('member', { timeout: 60_000 })

  // She asks for a trade; the owner sees the request and signs it.
  await nav(alice.page, 'team')
  await alice.page.locator('#view-team select[aria-label="Trade to ask for"]').selectOption('operator')
  await alice.page.locator('#view-team').getByRole('button', { name: 'Ask', exact: true }).click()
  await expect(personRow(owner.page, ALICE)).toContainText('asks for operator', { timeout: 60_000 })
  await personRow(owner.page, ALICE).getByRole('button', { name: 'Make operator' }).click()
  await expect(roleOf(alice.page)).toHaveText('operator', { timeout: 60_000 })

  // A third peer that took no part reads the same role: the decision is the graph's.
  const bob = await openPeer(browser, BOB, room, errors, 'bob')
  await nav(bob.page, 'team')
  await expect(personRow(bob.page, ALICE).locator('.role-tag')).toHaveText('operator', { timeout: 90_000 })
  await expect(roleOf(bob.page)).toHaveText('member', { timeout: 60_000 })

  // Alice builds a lifting leg; the owner sees the lot, signed by her.
  const legsBefore = Number(await (await freeOf(owner.page, 'Lifting leg')).textContent())
  await freeOf(alice.page, 'Lifting leg')
  await alice.page.locator('#item-detail').getByRole('button', { name: 'Build…' }).click()
  await alice.page.locator('#qty-modal').getByRole('button', { name: 'Confirm' }).click()
  await expect(alice.page.locator('.toast', { hasText: 'Lifting leg built' })).toBeVisible()
  await expect(await freeOf(owner.page, 'Lifting leg')).toHaveText(String(legsBefore + 1), { timeout: 60_000 })
  await expect(owner.page.locator('#item-detail .signed-by', { hasText: abbr(ALICE.address) }).first()).toBeVisible()

  // An operator does not ship: the control says what it costs.
  await nav(alice.page, 'orders')
  const ship = alice.page.locator('#view-orders tbody tr', { hasText: 'SO-1040' }).getByRole('button', { name: 'Ship' })
  await expect(ship).toBeDisabled()
  await expect(ship).toHaveAttribute('title', /sales role — you are operator/)

  // What the owner sees before the attacks.
  const actuators = await (await freeOf(owner.page, ACTUATOR)).textContent()
  await nav(owner.page, 'overview')
  const openOrders = await kpi(owner.page, 'Open orders').textContent()

  expect(errors).toEqual([])

  // ── The tampered clients ──────────────────────────────────────────────────
  const now = Date.now()
  const fromAlice = await forge(alice.page, ALICE, [
    // A shipment by an operator: the engine carries it (her own node), the books refuse it.
    [`${ALICE.address}:shipment:sample-so4`, { type: 'shipment', order: SO_READY, cogs: 0, at: now, owner: ALICE.address }],
    // An order by an operator: the same.
    [`${ALICE.address}:order:forged`, { type: 'order', number: 'SO-6666', item: `${OWNER.address}:item:sample-arc`, qty: 50, price: 1, customer: 'Forged Ltd', due: '2030-01-01', dueAt: now + 9e9, createdAt: now, owner: ALICE.address }],
    // The owner's own settings: every peer refuses a write to a node she does not own.
    [`${OWNER.address}:settings`, { type: 'settings', name: 'Hijacked', laborRate: 999, overhead: 0, city: 'Nowhere', location: { latitude: 0, longitude: 0 }, owner: OWNER.address }],
    // A lot in the owner's name, under her own id: authorship is the id, not the field.
    [`${ALICE.address}:lot:impersonated`, { type: 'lot', item: `${OWNER.address}:item:sample-actuator`, qty: 500, unitCost: 0, source: 'opening', at: now, owner: OWNER.address }]
  ])
  const fromBob = await forge(bob.page, BOB, [
    // A member receiving goods: no trade, no stock.
    [`${BOB.address}:lot:forged`, { type: 'lot', item: `${OWNER.address}:item:sample-actuator`, qty: 500, unitCost: 0, source: 'purchase', at: now, owner: BOB.address }]
  ])
  expect(fromAlice.peers).toBeGreaterThan(0)
  expect(fromBob.peers).toBeGreaterThan(0)

  // On the owner's screen nothing moved: the ready order is still ready, the open orders are
  // as many, the actuators as few, the workshop its own.
  await nav(owner.page, 'orders')
  await expect(owner.page.locator('#view-orders tbody tr', { hasText: 'SO-1040' }).locator('.pill')).toHaveText('ready')
  await expect(owner.page.locator('#view-orders tbody tr', { hasText: 'SO-6666' })).toHaveCount(0)
  await nav(owner.page, 'overview')
  await expect(kpi(owner.page, 'Open orders')).toHaveText(openOrders)
  await expect(owner.page.locator('#workshop-name')).toContainText('Forja Works')
  await expect(await freeOf(owner.page, ACTUATOR)).toHaveText(actuators)
  // The facts the engine carried are in the replica, and named as not counted.
  await nav(owner.page, 'team')
  await expect(owner.page.locator('#view-team')).toContainText(/\d+ facts in this replica are not counted/, { timeout: 30_000 })

  // Revoking a trade keeps its history and takes its pen.
  await personRow(owner.page, ALICE).locator('select').selectOption({ label: 'Revoke' })
  await expect(personRow(owner.page, ALICE).locator('.role-tag')).toHaveText('former operator', { timeout: 60_000 })
  await expect(await freeOf(owner.page, 'Lifting leg')).toHaveText(String(legsBefore + 1))

  for (const peer of [owner, alice, bob]) await peer.context.close()
  // A second engine instance in one page replaces its Security Manager: errors from the
  // attackers' own pages after the forgery are theirs, not the workshop's.
  expect(errors.filter(error => error.startsWith('owner'))).toEqual([])
})
