import { expect, test } from '@playwright/test'
import { PLEK, sleep } from './helpers/veld'

/** Het i'tje in de wedstrijdkop: de regels, getoetst op het schema dat op het scherm staat. */

test('regels: met het plan alles gehaald; wie twee blokjes achter elkaar zit, krijgt een kruisje', async ({ page }) => {
  await page.goto('/team/jo8-1')
  await expect(page.getByText('Demo-stand.')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)

  const info = page.getByRole('button', { name: /^Spelregels en wisselregels/ })
  await expect(info).toHaveAttribute('aria-label', 'Spelregels en wisselregels')
  await info.click()
  const regels = page.getByRole('list', { name: 'Regels voor dit schema' }).locator('[data-regel]')
  await expect(regels).toHaveCount(5)
  await expect(page.locator('[data-regel][data-ok="false"]')).toHaveCount(0)

  // Blok 2: wie in blok 1 op de bank zat, staat nu verdediger rechts. Die gaat weer de bank op.
  await page.getByRole('tab', { name: /5–10/ }).click()
  await sleep(page, [300 - PLEK.verdedigerLinks[0], PLEK.verdedigerLinks[1]], PLEK.bank)
  await expect(page.getByRole('button', { name: /Ongedaan: .* naar de bank/ })).toBeVisible()

  const gemist = page.locator('[data-regel="achter-elkaar"]')
  await expect(gemist).toHaveAttribute('data-ok', 'false')
  await expect(gemist).toContainText("bank 0', 5'")
  await expect(info).toHaveAttribute('aria-label', /niet elke regel gehaald/)
})
