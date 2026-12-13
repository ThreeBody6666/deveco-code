import { expect, test, type Locator, type Page } from "@playwright/test"
import { mockOpenCodeServer } from "../utils/mock-server"
import { expectAppVisible } from "../utils/waits"

const directory = "C:/OpenCode/WorkspaceSettingsRegression"
const projectID = "proj_workspace_settings_regression"
const settingsTest = test.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))
      await use(errors)
      expect(errors, "settings interactions should not raise browser errors").toEqual([])
    },
    { auto: true },
  ],
})

settingsTest.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await mockOpenCodeServer(page, {
    directory,
    project: {
      id: projectID,
      worktree: directory,
      vcs: "git",
      name: "Workspace settings regression",
      time: { created: 1700000000000, updated: 1700000000000 },
      sandboxes: [],
    },
    provider: {
      all: [
        {
          id: "opencode",
          name: "DevEco Code",
          models: { "settings-model": { id: "settings-model", name: "Settings Model", limit: { context: 200_000 } } },
        },
      ],
      connected: ["opencode"],
      default: { providerID: "opencode", modelID: "settings-model" },
    },
    sessions: [],
    pageMessages: () => ({ items: [] }),
  })
  await page.addInitScript((directory) => {
    localStorage.setItem("settings.v3", JSON.stringify({ general: { newLayoutDesigns: true } }))
    localStorage.setItem("opencode.global.dat:language", JSON.stringify({ locale: "en" }))
    localStorage.setItem(
      "opencode.global.dat:server",
      JSON.stringify({
        projects: { local: [{ worktree: directory, expanded: true }] },
        lastProject: { local: directory },
      }),
    )
  }, directory)
  await page.goto("/")
  const settings = page.locator(".home-project-utilities").getByRole("button", { name: "Settings", exact: true })
  await expectAppVisible(settings)
  await settings.click()
  await expect(settingsDialog(page)).toBeVisible()
  await expect(settingsDialog(page)).toHaveAccessibleName("Settings")
})

settingsTest("navigates the desktop settings sidebar with vertical arrow keys", async ({ page }) => {
  const dialog = settingsDialog(page)
  const navigation = dialog.getByRole("tablist", { name: "Settings" })
  const tabs = navigation.getByRole("tab")
  await expect(navigation).toHaveAttribute("aria-orientation", "vertical")
  await expect(tabs).toHaveCount(7)
  await tabs.first().focus()
  await tabs.first().press("ArrowDown")
  await expect(tabs.nth(1)).toBeFocused()
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true")
  await tabs.nth(1).press("ArrowUp")
  await expect(tabs.first()).toBeFocused()
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true")
  await tabs.first().press("End")
  await expect(tabs.last()).toBeFocused()
  await expect(tabs.last()).toHaveAttribute("aria-selected", "true")
  await tabs.last().press("Home")
  await expect(tabs.first()).toBeFocused()
  await expect(dialog.getByRole("heading", { name: "General", exact: true })).toBeVisible()
  await expectDialogFitsViewport(dialog)
  await captureSettings(page, dialog, "desktop-keyboard")
})

settingsTest("switches to a scrollable horizontal rail and reaches every tab on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const dialog = settingsDialog(page)
  const navigation = dialog.getByRole("tablist", { name: "Settings" })
  const tabs = navigation.getByRole("tab")
  const close = dialog.locator('[data-slot="dialog-close-button"]')
  await expect(navigation).toHaveAttribute("aria-orientation", "horizontal")
  await tabs.first().focus()

  for (let index = 0; index < 7; index++) {
    await expect(tabs.nth(index)).toBeFocused()
    await expect(tabs.nth(index)).toHaveAttribute("aria-selected", "true")
    await expect(tabs.nth(index)).toBeInViewport({ ratio: 0.98 })
    await expectVisibleWithin(tabs.nth(index), navigation)
    await expectDialogFitsViewport(dialog)
    await expect
      .poll(() =>
        dialog
          .locator(".settings-v2-panel[data-selected]")
          .evaluate((element) => element.scrollWidth - element.clientWidth),
      )
      .toBeLessThanOrEqual(1)
    if (index < 6) await tabs.nth(index).press("ArrowRight")
  }

  await expect.poll(() => navigation.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0)
  await expect
    .poll(async () => {
      const rail = await navigation.boundingBox()
      const button = await close.boundingBox()
      if (!rail || !button) throw new Error("Settings navigation and close button must be visible")
      return rail.x + rail.width - button.x
    })
    .toBeLessThanOrEqual(1)
  await expect(close).toBeInViewport()
  await tabs.last().press("ArrowLeft")
  await expect(tabs.nth(5)).toBeFocused()
  await tabs.nth(5).press("Home")
  await expect(tabs.first()).toBeFocused()
  await expectVisibleWithin(tabs.first(), navigation)
  await captureSettings(page, dialog, "mobile-keyboard")
})

settingsTest(
  "keeps appearance and all three font fields editable within the narrow settings panel",
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const dialog = settingsDialog(page)
    for (const action of ["settings-color-scheme", "settings-theme"]) {
      const select = dialog.locator(`[data-action="${action}"]`)
      await select.scrollIntoViewIfNeeded()
      await expect(select).toBeVisible()
      await expectVisibleWithin(select, dialog)
    }

    for (const [action, value] of [
      ["settings-ui-font", "Georgia"],
      ["settings-code-font", "Consolas"],
      ["settings-terminal-font", "monospace"],
    ]) {
      const input = dialog.locator(`input[data-action="${action}"]`)
      const original = await input.inputValue()
      await input.scrollIntoViewIfNeeded()
      await input.fill(value)
      await expect(input).toBeFocused()
      await expect(input).toHaveValue(value)
      await expectVisibleWithin(input, dialog)
      await input.fill(original)
    }
    await expectDialogFitsViewport(dialog)
    await captureSettings(page, dialog, "mobile-appearance")
  },
)

settingsTest(
  "scrolls the first invalid custom provider field into view and focuses it after submit",
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await settingsDialog(page).getByRole("tab", { name: "Providers", exact: true }).click()
    await settingsDialog(page)
      .locator('[data-component="custom-provider-section"]')
      .getByRole("button", { name: "Connect", exact: true })
      .click()

    const dialog = page.locator(".custom-provider-dialog")
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAccessibleName(/Custom provider/)
    for (let index = 0; index < 4; index++) await dialog.getByRole("button", { name: "Add model", exact: true }).click()
    await expect(dialog.locator(".custom-provider-model-card")).toHaveCount(5)
    const scrollport = dialog.locator(".custom-provider-scroll")
    await scrollport.evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    await expect.poll(() => scrollport.evaluate((element) => element.scrollTop)).toBeGreaterThan(200)
    const submit = dialog.getByRole("button", { name: "Submit", exact: true })
    await expect(submit).toBeInViewport()
    await submit.click()

    const providerID = dialog.getByRole("textbox", { name: "Provider ID", exact: true })
    await expect(providerID).toHaveAttribute("aria-invalid", "true")
    await expect(providerID).toBeFocused()
    await expectVisibleWithin(providerID, scrollport)
    await expect.poll(() => scrollport.evaluate((element) => element.scrollTop)).toBeLessThan(20)
    await expect(dialog.getByText("Provider ID is required", { exact: true })).toBeVisible()
    await expectDialogFitsViewport(dialog)
    await expect
      .poll(() => scrollport.evaluate((element) => element.scrollWidth - element.clientWidth))
      .toBeLessThanOrEqual(1)
    await captureSettings(page, dialog, "mobile-provider-validation")
  },
)

function settingsDialog(page: Page) {
  return page.locator(".settings-v2-dialog")
}

async function expectDialogFitsViewport(dialog: Locator) {
  await expect
    .poll(() =>
      dialog.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        return Math.max(-rect.left, -rect.top, rect.right - window.innerWidth, rect.bottom - window.innerHeight)
      }),
    )
    .toBeLessThanOrEqual(1)
  await expect
    .poll(() => dialog.evaluate((element) => element.scrollWidth - element.clientWidth))
    .toBeLessThanOrEqual(1)
}

async function expectVisibleWithin(target: Locator, container: Locator) {
  await expect
    .poll(async () => {
      const child = await target.boundingBox()
      const parent = await container.boundingBox()
      if (!child || !parent) throw new Error("Settings control and its container must be visible")
      return Math.max(
        parent.x - child.x,
        parent.y - child.y,
        child.x + child.width - parent.x - parent.width,
        child.y + child.height - parent.y - parent.height,
      )
    })
    .toBeLessThanOrEqual(1)
}

async function captureSettings(page: Page, dialog: Locator, name: string) {
  await settingsTest.info().attach(`${name}-geometry`, {
    body: JSON.stringify(
      await dialog.evaluate((element) => ({
        viewport: { width: window.innerWidth, height: window.innerHeight },
        dialog: element.getBoundingClientRect().toJSON(),
        focused: document.activeElement?.outerHTML,
        selectedTab: element.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
        scrollports: [
          ...element.querySelectorAll<HTMLElement>(".settings-v2-panel, .custom-provider-scroll, [role=tablist]"),
        ].map((panel) => ({
          class: panel.className,
          rect: panel.getBoundingClientRect().toJSON(),
          scrollTop: panel.scrollTop,
          scrollLeft: panel.scrollLeft,
          width: panel.clientWidth,
          scrollWidth: panel.scrollWidth,
        })),
      })),
      null,
      2,
    ),
    contentType: "application/json",
  })
  await settingsTest.info().attach(name, { body: await page.screenshot(), contentType: "image/png" })
}
