// Shared by the specs: every peer in its own BrowserContext (own OPFS, localStorage, IndexedDB),
// every run in its own room, every identity signed in through the door a visitor uses.
import { expect } from '@playwright/test'

/** The ecosystem's public, throwaway demo identities (GenosDB design guide §4.5). */
export const OWNER = { button: 'Owner (demo)', address: '0xbfDe0eCEC5332Fd86D2570085571D6051Df098dA', mnemonic: 'panic now afford carbon donate lecture drift excite collect essay stuff prosper' }
export const ALICE = { button: 'Alice (demo)', address: '0x3546D4BA0ac3bfDea3F1511F82a078DDdb3F4931', mnemonic: 'prosper fossil kitten crisp view spread jeans shield prosper myself awake usage' }
export const BOB = { button: 'Bob (demo)', address: '0x8089C0480139d85D82c1E20eeF08a77EF8cD7DEC', mnemonic: 'salmon grant recall neutral banner glow pluck divert cactus theory rally ship captain shaft cactus' }
/** The engine the page loads, from the same URL: a tampered client is ordinary code with a real key. */
export const ENGINE_URL = 'https://cdn.jsdelivr.net/npm/genosdb@0.39.0/dist/index.min.js'

export const RUN = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

export const watchErrors = (page, tag, errors) => {
  page.on('console', message => { if (message.type() === 'error') errors.push(`${tag}: ${message.text()}`) })
  page.on('pageerror', error => errors.push(`${tag}: ${error.message}`))
}

/** A device of its own, signed in with one click on the identity door. */
export const openPeer = async (browser, who, room, errors, tag = who.button) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  if (errors) watchErrors(page, tag, errors)
  await page.goto(`./?room=${room}`)
  const door = page.locator('#identity-modal')
  await expect(door).toBeVisible()
  await door.getByRole('button', { name: who.button }).click()
  await expect(door).toBeHidden()
  return { context, page }
}

export const nav = (page, view) => page.locator(`.nav-btn[data-view="${view}"]`).click()
export const kpi = (page, label) => page.locator('.kpi', { hasText: label }).locator('.kpi-value')
/** The role the graph agrees on, as the session chip renders it. */
export const roleOf = page => page.locator('#session-chip .role-tag')
/** Someone's row in the Team view. */
export const personRow = (page, who) => page.locator(`#view-team [data-person="${who.address}"]`)
export const abbr = address => `${address.slice(0, 6)}...${address.slice(-4)}`
