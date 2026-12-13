import { expect, test as base, type Page } from "@playwright/test"
import { mockOpenCodeServer } from "../utils/mock-server"
import { expectAppVisible } from "../utils/waits"

const directory = String.raw`C:\Projects\Harmony Notes`
const test = base.extend<{ hasOpenProject: boolean }>({ hasOpenProject: [true, { option: true }] })

test.beforeEach(async ({ page, hasOpenProject }) => {
  await setup(page, { hasOpenProject })
  await page.goto("/")
  await expectAppVisible(page.getByRole("textbox", { name: "Describe your task" }))
})

test("hands a multiline task to the conversation draft without starting model execution", async ({ page }) => {
  const writes: string[] = []
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname.startsWith("/session"))
      writes.push(request.url())
  })
  const input = page.getByRole("textbox", { name: "Describe your task" })
  const submit = page.getByRole("button", { name: "Continue in conversation" })
  await expect(submit).toBeDisabled()
  await input.fill("   \n  ")
  await expect(submit).toBeDisabled()
  await input.fill("Build a notes screen")
  await input.press("Shift+Enter")
  await input.pressSequentially("Keep the draft local")
  await expect(input).toHaveValue("Build a notes screen\nKeep the draft local")
  await expect(submit).toBeEnabled()
  await input.press("Enter")
  await expect(page).toHaveURL(/\/new-session\?draftId=[^&]+$/)
  await expect(page.locator('[data-action="prompt-project"]')).toContainText("Harmony Notes")
  await expect(page.locator('[contenteditable="true"][data-component="prompt-input"]')).toContainText(
    "Build a notes screen",
  )
  await expect(page.locator('[contenteditable="true"][data-component="prompt-input"]')).toContainText(
    "Keep the draft local",
  )
  expect(writes).toEqual([])
})

test("leaves composition and modified Enter keys in the task draft", async ({ page }) => {
  const input = page.getByRole("textbox", { name: "Describe your task" })
  const before = page.url()
  await input.fill("为鸿蒙应用创建首页")
  for (const init of [
    { key: "Enter", isComposing: true },
    { key: "Enter", keyCode: 229 },
    { key: "Enter", ctrlKey: true },
    { key: "Enter", altKey: true },
    { key: "Enter", metaKey: true },
  ]) {
    const prevented = await input.evaluate((element, init) => {
      const event = new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true })
      element.dispatchEvent(event)
      return event.defaultPrevented
    }, init)
    expect(prevented).toBe(false)
    await expect(page).toHaveURL(before)
    await expect(input).toHaveValue("为鸿蒙应用创建首页")
  }
  const picker = page.getByRole("button", { name: "Choose a project: Harmony Notes", exact: true })
  await expect(picker).toHaveAccessibleName("Choose a project: Harmony Notes")
  await picker.click()
  await expect(page.getByRole("menuitem", { name: "Harmony Notes", exact: true })).toBeVisible()
  await page.getByRole("menuitem", { name: "Harmony Notes", exact: true }).click()
  await expect(input).toHaveValue("为鸿蒙应用创建首页")
})

test("sidebar search shortcut brings keyboard focus to recent conversation search", async ({ page }) => {
  await page.getByRole("button", { name: /^Search sessions/ }).click()
  await expect(page.getByRole("combobox", { name: "Search sessions", exact: true })).toBeFocused()
})

test("keeps icon-only settings and help buttons named at narrow widths", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const utilities = page.locator(".home-project-utilities")
  for (const name of ["Settings", "Help"]) {
    const button = utilities.getByRole("button", { name, exact: true })
    await expect(button).toBeVisible()
    await expect(button).toHaveAccessibleName(name)
    await expect(button.locator("span")).toBeHidden()
    await button.focus()
    await expect(button).toBeFocused()
  }
})

test.describe("without an opened project", () => {
  test.use({ hasOpenProject: false })

  test("opens an empty conversation immediately after choosing a directory", async ({ page }) => {
    const writes: string[] = []
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname.startsWith("/session")) {
        writes.push(request.url())
      }
    })
    await expect(page.locator('[data-component="home-project-row"]')).toHaveCount(0)
    await page
      .getByLabel("Projects", { exact: true })
      .getByRole("button", { name: "New conversation", exact: true })
      .click()
    const picker = page.getByRole("dialog", { name: "New project", exact: true })
    await expect(picker).toBeVisible()
    await picker.getByPlaceholder("Search folders").fill("Harmony Notes")
    await picker.getByRole("button", { name: /Harmony Notes/ }).click()
    await expect(picker).toBeHidden()
    await expect(page).toHaveURL(/\/new-session\?draftId=[^&]+$/)
    const input = page.locator('[contenteditable="true"][data-component="prompt-input"]')
    await expectAppVisible(input)
    await expect(input).toHaveText("")
    await expect(page.locator('[data-action="prompt-project"]')).toContainText("Harmony Notes")
    await expect(page.locator('[data-action="prompt-submit"]')).toBeDisabled()
    expect(writes).toEqual([])
  })
})

async function setup(page: Page, options: { hasOpenProject: boolean }) {
  await mockOpenCodeServer(page, {
    directory,
    project: {
      id: "proj_workspace_composer",
      worktree: directory,
      vcs: "git",
      name: "Harmony Notes",
      time: { created: 1700000000000, updated: 1700000000000 },
      sandboxes: [],
    },
    provider: {
      all: [
        {
          id: "opencode",
          name: "DevEco Code",
          models: { "test-model": { id: "test-model", name: "Test Model", limit: { context: 200_000 } } },
        },
      ],
      connected: ["opencode"],
      default: { providerID: "opencode", modelID: "test-model" },
    },
    sessions: [],
    pageMessages: () => ({ items: [] }),
  })
  if (!options.hasOpenProject) {
    await page.route(/\/(?:path|find\/file|file)(?:\?.*)?$/, async (route) => {
      const path = new URL(route.request().url()).pathname
      const body =
        path === "/path"
          ? { state: directory, config: directory, worktree: directory, directory, home: String.raw`C:\Projects` }
          : path === "/find/file"
            ? ["Harmony Notes"]
            : [{ name: "Harmony Notes", path: "Harmony Notes", absolute: directory, type: "directory" }]
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify(body),
      })
    })
  }
  await page.addInitScript(
    ({ directory, hasOpenProject }) => {
      localStorage.setItem("settings.v3", JSON.stringify({ general: { newLayoutDesigns: true } }))
      localStorage.setItem("opencode.global.dat:language", JSON.stringify({ locale: "en" }))
      localStorage.setItem(
        "opencode.global.dat:server",
        JSON.stringify({
          projects: { local: hasOpenProject ? [{ worktree: directory, expanded: true }] : [] },
          lastProject: hasOpenProject ? { local: directory } : {},
        }),
      )
    },
    { directory, hasOpenProject: options.hasOpenProject },
  )
}
