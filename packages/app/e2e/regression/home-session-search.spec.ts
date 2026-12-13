import { expect, test, type Locator, type Page } from "@playwright/test"
import { base64Encode } from "@opencode-ai/core/util/encode"
import { mockOpenCodeServer } from "../utils/mock-server"
import { expectAppVisible } from "../utils/waits"

const directory = String.raw`C:\OpenCode\Search "quoted" project`
const projectID = "proj_home_session_search_regression"
const sessions = Array.from({ length: 24 }, (_, index) => ({
  id: `ses_home_session_search_${String(index + 1).padStart(2, "0")}`,
  slug: `home-session-search-${index + 1}`,
  projectID,
  directory,
  title: `Search result ${String(index + 1).padStart(2, "0")}`,
  version: "dev",
  time: { created: 1700000000000, updated: 1700000000024 - index },
}))

const homeTest = test.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on("pageerror", (error) => errors.push(error.message))
      await use(errors)
      expect(errors, "session search should not raise browser errors").toEqual([])
    },
    { auto: true },
  ],
})

homeTest.beforeEach(async ({ page }) => {
  await mockOpenCodeServer(page, {
    directory,
    project: {
      id: projectID,
      worktree: directory,
      vcs: "git",
      name: 'Search "quoted" project',
      time: { created: 1700000000000, updated: 1700000000000 },
      sandboxes: [],
    },
    provider: {
      all: [
        {
          id: "opencode",
          name: "DevEco Code",
          models: {
            "search-model": {
              id: "search-model",
              name: "Search Model",
              limit: { context: 200_000 },
            },
          },
        },
      ],
      connected: ["opencode"],
      default: { providerID: "opencode", modelID: "search-model" },
    },
    sessions,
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
  await expectAppVisible(searchInput(page))
})

homeTest(
  "navigates and scrolls Windows session results before opening the selected session",
  async ({ page, pageErrors }) => {
    const input = await openSearch(page)
    const options = searchResults(page).getByRole("option")
    const selected = searchResults(page).getByRole("option", { selected: true })
    const scrollport = options.first().locator("..")

    await expect(selected).toContainText(sessions[0].title)
    await captureSearchGeometry(page, selected, pageErrors, "opened")
    await input.press("ArrowUp")
    await expect(selected).toContainText(sessions[sessions.length - 1].title)
    await expect.poll(() => scrollport.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
    try {
      await expectSearchFitsViewport(page)
      await expectInputFitsViewport(input)
      await expect(selected).toBeInViewport({ ratio: 0.95 })
    } finally {
      await captureSearchGeometry(page, selected, pageErrors, "initial")
    }

    const viewport = page.viewportSize()
    if (!viewport) throw new Error("Session search resize regression requires a fixed viewport")
    await page.setViewportSize({ width: viewport.width, height: viewport.height - 120 })
    try {
      await expectSearchFitsViewport(page)
      await expectInputFitsViewport(input)
      await expect(selected).toBeInViewport({ ratio: 0.95 })
    } finally {
      await captureSearchGeometry(page, selected, pageErrors, "resized")
    }

    await input.press("ArrowDown")
    await expect(selected).toContainText(sessions[0].title)
    await expect.poll(() => scrollport.evaluate((element) => element.scrollTop)).toBe(0)
    await expect(selected).toBeInViewport({ ratio: 0.95 })

    await input.press("ArrowDown")
    await expect(selected).toContainText(sessions[1].title)
    await input.press("Enter")
    await expect(page).toHaveURL(new URL(`/${base64Encode(directory)}/session/${sessions[1].id}`, page.url()).href)
  },
)

homeTest("leaves composition keys to the IME without closing or changing the selected result", async ({ page }) => {
  const input = await openSearch(page)
  const activeID = await selectedOptionID(page)
  const homeURL = page.url()

  for (const composition of [{ isComposing: true }, { keyCode: 229 }]) {
    for (const key of ["Escape", "ArrowDown", "ArrowUp", "Enter"]) {
      await homeTest.step(`${"isComposing" in composition ? "composing" : "keyCode 229"} ${key}`, async () => {
        const event = await dispatchKey(input, { key, ...composition })
        expect(event.defaultPrevented).toBe(false)
        if ("isComposing" in composition) expect(event.isComposing).toBe(true)
        else expect(event.keyCode).toBe(229)
        await expectUnchangedSearch(page, activeID, homeURL)
      })
    }
  }

  await input.press("ArrowDown")
  await expect(searchResults(page).getByRole("option", { selected: true })).toContainText(sessions[1].title)
  await input.press("Escape")
  await expect(searchResults(page)).toBeHidden()
  await expect(input).toHaveValue("")
})

homeTest("does not change search selection for Control, Alt, or Meta arrow shortcuts", async ({ page }) => {
  const input = await openSearch(page)
  const activeID = await selectedOptionID(page)
  const homeURL = page.url()

  for (const modifier of ["ctrlKey", "altKey", "metaKey"] as const) {
    for (const key of ["ArrowDown", "ArrowUp"]) {
      await homeTest.step(`${modifier} ${key}`, async () => {
        await dispatchKey(input, { key, [modifier]: true })
        await expectUnchangedSearch(page, activeID, homeURL)
      })
    }
  }
})

homeTest("closes after Tab leaves the search component", async ({ page }) => {
  const input = await openSearch(page)
  const root = page.locator('[data-component="home-session-search"]')
  const clear = page.getByRole("button", { name: "Clear session search" })

  await input.press("Tab")
  await expect(clear).toBeFocused()
  await expect(searchResults(page)).toBeVisible()

  await page.keyboard.press("Tab")
  await expect.poll(() => root.evaluate((element) => element.contains(document.activeElement))).toBe(false)
  await expect(input).toHaveAttribute("aria-expanded", "false")
  await expect(searchResults(page)).toBeHidden()
})

homeTest("clears the query and accepts typing again", async ({ page }) => {
  const input = await openSearch(page)

  await page.getByRole("button", { name: "Clear session search" }).click()
  await expect(input).toHaveValue("")
  await expect(input).toBeFocused()
  await expect(input).toHaveAttribute("aria-expanded", "false")
  await expect(searchResults(page)).toBeHidden()
  await expect(page.locator(".home-session-scroll")).toBeVisible()
  await expect(input).not.toHaveAttribute("aria-controls", /.+/)
  await expect(input).not.toHaveAttribute("aria-activedescendant", /.+/)

  await input.pressSequentially(sessions[1].title)
  await expect(searchResults(page)).toBeVisible()
  await expect(searchResults(page).getByRole("option")).toHaveCount(1)
  await expect(searchResults(page).getByRole("option", { selected: true })).toContainText(sessions[1].title)
})

homeTest("maintains combobox relationships for matching and empty results", async ({ page }) => {
  const input = searchInput(page)
  await expect(input).toHaveAttribute("aria-expanded", "false")
  await expect(input).toHaveAttribute("aria-autocomplete", "list")
  await expect(input).not.toHaveAttribute("aria-controls", /.+/)
  await expect(input).not.toHaveAttribute("aria-activedescendant", /.+/)

  await openSearch(page)
  const listbox = searchResults(page)
  const listboxID = await listbox.getAttribute("id")
  if (!listboxID) throw new Error("Search listbox must have an ID")
  await expect(input).toHaveAttribute("aria-expanded", "true")
  await expect(input).toHaveAttribute("aria-controls", listboxID)
  await expect(input).toHaveAttribute("aria-activedescendant", await selectedOptionID(page))
  const optionIDs = await listbox.getByRole("option").evaluateAll((options) => options.map((option) => option.id))
  expect(optionIDs.every((id) => id.length > 0 && !/\s/.test(id))).toBe(true)
  expect(new Set(optionIDs).size).toBe(sessions.length)

  await input.fill("No matching session 999")
  await expect(input).toHaveAttribute("aria-expanded", "true")
  await expect(input).toHaveAttribute("aria-controls", listboxID)
  await expect(input).not.toHaveAttribute("aria-activedescendant", /.+/)
  const empty = listbox.getByRole("option")
  await expect(empty).toHaveCount(1)
  await expect(empty).toHaveAttribute("aria-disabled", "true")
  await expect(empty).toContainText("No sessions found for No matching session 999")
})

function searchInput(page: Page) {
  return page.getByRole("combobox", { name: "Search sessions", exact: true })
}

function searchResults(page: Page) {
  return page.getByRole("listbox", { name: "Sessions", exact: true })
}

async function openSearch(page: Page) {
  const input = searchInput(page)
  await input.fill("Search result")
  await expect(searchResults(page)).toBeVisible()
  await expect(searchResults(page)).toHaveAttribute("aria-busy", "false")
  await expect(page.locator(".home-session-scroll")).toBeHidden()
  await expect(searchResults(page).getByRole("option")).toHaveCount(sessions.length)
  await expect(searchResults(page).getByRole("option", { selected: true })).toHaveCount(1)
  // Measure the input and results after the home entrance animation settles.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => Number.isFinite(Number(animation.effect?.getComputedTiming().endTime)))
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  )
  return input
}

async function selectedOptionID(page: Page) {
  const id = await searchResults(page).getByRole("option", { selected: true }).getAttribute("id")
  if (!id) throw new Error("Selected search option must have an ID")
  return id
}

async function dispatchKey(input: Locator, init: KeyboardEventInit) {
  return input.evaluate((element, init) => {
    const event = new KeyboardEvent("keydown", { ...init, bubbles: true, cancelable: true })
    element.dispatchEvent(event)
    return { defaultPrevented: event.defaultPrevented, isComposing: event.isComposing, keyCode: event.keyCode }
  }, init)
}

async function expectUnchangedSearch(page: Page, activeID: string, homeURL: string) {
  const input = searchInput(page)
  await expect(input).toBeFocused()
  await expect(input).toHaveValue("Search result")
  await expect(input).toHaveAttribute("aria-expanded", "true")
  await expect(input).toHaveAttribute("aria-activedescendant", activeID)
  await expect(searchResults(page).getByRole("option", { selected: true })).toHaveAttribute("id", activeID)
  await expect(page).toHaveURL(homeURL)
}

async function expectSearchFitsViewport(page: Page) {
  const panel = page.locator('[data-component="home-session-search-panel"]')
  await expect
    .poll(() =>
      panel.evaluate((element) => {
        const input = document.querySelector('[data-component="home-session-search"] input')
        if (!input) throw new Error("Session search input is missing")
        return element.getBoundingClientRect().top - input.getBoundingClientRect().bottom
      }),
    )
    .toBeGreaterThanOrEqual(0)
  await expect
    .poll(() => panel.evaluate((element) => element.getBoundingClientRect().bottom - window.innerHeight + 8))
    .toBeLessThanOrEqual(0)
  await expect
    .poll(() =>
      panel.evaluate((element) => {
        const workspace = element.closest(".home-workspace")
        if (!workspace) throw new Error("Search results must be inside the home workspace")
        return element.getBoundingClientRect().top - workspace.getBoundingClientRect().top
      }),
    )
    .toBeGreaterThanOrEqual(0)
}

async function expectInputFitsViewport(input: Locator) {
  await expect
    .poll(() =>
      input.evaluate((element) => {
        const workspace = element.closest(".home-workspace")
        if (!workspace) throw new Error("Search input must be inside the home workspace")
        return (
          element.getBoundingClientRect().bottom -
          Math.min(window.innerHeight, workspace.getBoundingClientRect().bottom)
        )
      }),
    )
    .toBeLessThanOrEqual(0)
  await expect
    .poll(() =>
      input.evaluate((element) => {
        const workspace = element.closest(".home-workspace")
        if (!workspace) throw new Error("Search input must be inside the home workspace")
        return element.getBoundingClientRect().top - Math.max(0, workspace.getBoundingClientRect().top)
      }),
    )
    .toBeGreaterThanOrEqual(0)
}

async function captureSearchGeometry(page: Page, selected: Locator, pageErrors: string[], name: string) {
  const geometry = await selected.evaluate((element) => {
    const ancestors = []
    let parent = element.parentElement
    while (parent) {
      const style = getComputedStyle(parent)
      ancestors.push({
        tag: parent.tagName,
        class: parent.className,
        component: parent.dataset.component,
        overflowX: style.overflowX,
        overflowY: style.overflowY,
        scrollTop: parent.scrollTop,
        scrollLeft: parent.scrollLeft,
        transform: style.transform,
        position: style.position,
        rect: parent.getBoundingClientRect().toJSON(),
      })
      parent = parent.parentElement
    }
    const panel = element.closest<HTMLElement>('[data-component="home-session-search-panel"]')
    const root = element.closest('[data-component="home-session-search"]')
    const workspace = element.closest(".home-workspace")
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      option: element.getBoundingClientRect().toJSON(),
      scrollport: element.parentElement?.getBoundingClientRect().toJSON(),
      scrollTop: element.parentElement?.scrollTop,
      panel: panel?.getBoundingClientRect().toJSON(),
      panelInlineStyle: panel?.getAttribute("style"),
      panelMaxHeight: panel && getComputedStyle(panel).maxHeight,
      root: root?.getBoundingClientRect().toJSON(),
      workspace: workspace?.getBoundingClientRect().toJSON(),
      input: document.querySelector('[data-component="home-session-search"] input')?.getBoundingClientRect().toJSON(),
      ancestors,
    }
  })
  await homeTest.info().attach(`search-scroll-geometry-${name}`, {
    body: JSON.stringify({ ...geometry, pageErrors }, null, 2),
    contentType: "application/json",
  })
  await homeTest.info().attach(`search-scroll-viewport-${name}`, {
    body: await page.screenshot(),
    contentType: "image/png",
  })
}
