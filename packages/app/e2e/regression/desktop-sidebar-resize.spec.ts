import { expect, test } from "@playwright/test"
import { fixture } from "../performance/timeline/session-timeline-stress.fixture"
import {
  installStressSessionTabs,
  mockStressTimeline,
  stressSessionHref,
} from "../performance/timeline/timeline-test-helpers"
import { expectSessionTitle } from "../utils/waits"

test("remembers sidebar size across home and conversations and restores the responsive default", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockStressTimeline(page)
  await installStressSessionTabs(page)
  await page.addInitScript(() => {
    localStorage.setItem("settings.v3", JSON.stringify({ general: { newLayoutDesigns: true } }))
    localStorage.setItem("opencode.global.dat:language", JSON.stringify({ locale: "en" }))
  })
  await page.goto(stressSessionHref(fixture.sourceID))
  await expectSessionTitle(page, fixture.expected.sourceTitle)
  const sidebar = page.locator('[data-component="workspace-session-sidebar"]')
  const handle = page.getByRole("separator", { name: /resize.*sidebar/i })
  await expect(handle).toBeVisible()
  await expect(sidebar).toHaveCSS("width", "268px")

  const bounds = (await handle.boundingBox())!
  const x = bounds.x + bounds.width / 2
  const y = bounds.y + bounds.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 84, y, { steps: 4 })
  await page.mouse.up()
  await expect(sidebar).toHaveCSS("width", "352px")
  await handle.press("ArrowLeft")
  await expect(sidebar).toHaveCSS("width", "340px")

  await sidebar.getByRole("link", { name: "Home", exact: true }).click()
  const projects = page.locator(".home-project-column")
  await expect(projects).toHaveCSS("width", "340px")
  await page.reload()
  await expect(projects).toHaveCSS("width", "340px")
  await page.setViewportSize({ width: 820, height: 720 })
  await expect.poll(() => projects.evaluate((node) => node.clientWidth)).toBeLessThan(300)
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(projects).toHaveCSS("width", "340px")

  await handle.dblclick()
  await expect(projects).toHaveCSS("width", "268px")
  await page.setViewportSize({ width: 1000, height: 720 })
  await expect(projects).toHaveCSS("width", "224px")
})
