import { expect, test, type Page } from "@playwright/test"
import { base64Encode } from "@opencode-ai/core/util/encode"
import type { QuestionInfo, QuestionRequest } from "@opencode-ai/sdk/v2"
import { mockOpenCodeServer } from "../utils/mock-server"
import { expectAppVisible } from "../utils/waits"

const directory = "C:/OpenCode/SessionQuestionDockRegression"
const projectID = "proj_session_question_dock_regression"
const sessionID = "ses_session_question_dock_regression"
const requestID = "question_session_question_dock_regression"
const question = "Which language should the project use?"
const options = [
  { label: "TypeScript", description: "Use static types" },
  { label: "JavaScript", description: "Use plain JavaScript" },
]

async function setup(page: Page, info: Partial<QuestionInfo> = {}) {
  const replies: unknown[] = []
  const rejections: string[] = []
  const events: { directory: string; payload: Record<string, unknown> }[] = []
  let request: QuestionRequest = {
    id: requestID,
    sessionID,
    questions: [{ header: "Language", question, options, ...info }],
  }
  await mockOpenCodeServer(page, {
    directory,
    project: {
      id: projectID,
      worktree: directory,
      vcs: "git",
      name: "session-question-dock-regression",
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
    sessions: [
      {
        id: sessionID,
        slug: "session-question-dock-regression",
        projectID,
        directory,
        title: "Session question dock regression",
        version: "dev",
        time: { created: 1700000000000, updated: 1700000000000 },
      },
    ],
    pageMessages: () => ({ items: [] }),
    events: () => events.splice(0, 1),
    eventRetry: 16,
  })
  await page.route(
    (url) => url.pathname === "/question" || url.pathname.startsWith(`/question/${requestID}/`),
    async (route) => {
      const path = new URL(route.request().url()).pathname
      const body = path === "/question" ? [request] : true
      if (path.endsWith("/reply")) replies.push(route.request().postDataJSON())
      if (path.endsWith("/reject")) rejections.push(path)
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify(body),
      })
    },
  )
  await page.addInitScript(() => {
    localStorage.setItem("settings.v3", JSON.stringify({ general: { newLayoutDesigns: true } }))
  })
  await page.goto(`/${base64Encode(directory)}/session/${sessionID}`)
  const dock = page.locator('[data-component="dock-prompt"][data-kind="question"]')
  await expectAppVisible(dock)
  return {
    dock,
    replies,
    rejections,
    removeQuestion: () => {
      events.push({ directory, payload: { type: "question.rejected", properties: { sessionID, requestID } } })
    },
    updateQuestion: (update: Partial<QuestionInfo>) => {
      request = { ...request, questions: [{ ...request.questions[0], ...update }] }
      events.push({ directory, payload: { type: "question.asked", properties: request } })
    },
  }
}

test("keeps custom answer editing and shortcuts inactive during IME composition", async ({ page }) => {
  const { dock, replies, rejections } = await setup(page)
  await dock.locator('button[data-custom="true"]').click()
  const input = dock.locator('textarea[data-slot="question-custom-input"]')
  await expect(input).toBeFocused()
  await input.fill("中文答案")

  await input.dispatchEvent("compositionstart", { data: "中文" })
  for (const event of [
    { key: "Enter", isComposing: true },
    { key: "Enter", ctrlKey: true, isComposing: true },
    { key: "Enter", metaKey: true },
    { key: "Escape", isComposing: true },
    { key: "Enter" },
  ]) {
    await input.dispatchEvent("keydown", event)
    await expect(input).toBeVisible()
    await expect(input).toBeFocused()
    await expect(input).toHaveValue("中文答案")
    expect(replies).toEqual([])
    expect(rejections).toEqual([])
  }
  await input.dispatchEvent("compositionend", { data: "中文答案" })
  await input.dispatchEvent("keydown", { key: "Enter", keyCode: 229 })
  await expect(input).toBeVisible()
  await input.dispatchEvent("keydown", { key: "Enter", ctrlKey: true, keyCode: 229 })
  await expect(input).toBeVisible()
  expect(replies).toEqual([])

  await input.press("Enter")
  await expect(input).toBeHidden()
  const custom = dock.locator('button[data-custom="true"]')
  await expect(custom).toBeFocused()
  await expect(custom).toHaveAttribute("aria-checked", "true")
  await expect(custom).toContainText("中文答案")
  await custom.press("Control+Enter")
  await expect.poll(() => replies).toEqual([{ answers: [["中文答案"]] }])
  expect(rejections).toEqual([])
})

for (const multiple of [false, true]) {
  test(`excludes disabled custom answers from ${multiple ? "multiple" : "single"} choice navigation`, async ({
    page,
  }) => {
    const { dock, replies } = await setup(page, { custom: false, multiple })
    await expect(dock.locator('[data-custom="true"]')).toHaveCount(0)
    const choices = dock.locator('button[data-slot="question-option"]')
    await expect(choices).toHaveCount(options.length)
    await choices.first().focus()
    await choices.first().press("End")
    await expect(choices.last()).toBeFocused()
    await choices.last().press("ArrowDown")
    await expect(choices.last()).toBeFocused()
    await choices.last().press("Enter")
    await expect(choices.last()).toHaveAttribute("aria-checked", "true")
    await choices.last().press("Control+Enter")
    await expect.poll(() => replies).toEqual([{ answers: [["JavaScript"]] }])
  })
}

for (const multiple of [false, true]) {
  test(`discards cached custom answers when ${multiple ? "multiple" : "single"} choices disallow them`, async ({
    page,
  }) => {
    const { dock, replies, removeQuestion, updateQuestion } = await setup(page, { custom: true, multiple })
    await dock.locator('button[data-custom="true"]').click()
    const input = dock.getByRole("textbox")
    await input.fill("陈旧自定义答案")
    await input.press("Enter")
    await expect(dock.locator('[data-slot="question-progress-segment"]')).toHaveAttribute("data-answered", "true")
    removeQuestion()
    await expect(dock).toBeHidden()
    updateQuestion({ custom: false })
    await expect(dock).toBeVisible()
    await expect(dock.locator('[data-custom="true"]')).toHaveCount(0)
    await expect(dock.locator('[data-slot="question-progress-segment"]')).toHaveAttribute("data-answered", "false")
    const choice = dock.locator('button[data-slot="question-option"]').first()
    if (multiple) await choice.click()
    await choice.press("Control+Enter")
    await expect.poll(() => replies).toEqual([{ answers: [multiple ? ["TypeScript"] : []] }])
  })

  test(`filters custom answers when active ${multiple ? "multiple" : "single"} choices change`, async ({ page }) => {
    const { dock, replies, updateQuestion } = await setup(page, { custom: true, multiple })
    await dock.locator('button[data-custom="true"]').click()
    const input = dock.getByRole("textbox")
    await input.fill("当前自定义答案")
    await input.dispatchEvent("compositionstart", { data: "答案" })
    updateQuestion({ custom: false })
    await expect(dock.locator('[data-custom="true"]')).toHaveCount(0)
    await expect(dock.locator('[data-slot="question-progress-segment"]')).toHaveAttribute("data-answered", "false")
    const choices = dock.locator('button[data-slot="question-option"]')
    const choice = choices.first()
    await choice.focus()
    await choice.press("ArrowDown")
    await expect(choices.last()).toBeFocused()
    if (multiple) await choice.click()
    await choice.press("Control+Enter")
    await expect.poll(() => replies).toEqual([{ answers: [multiple ? ["TypeScript"] : []] }])
  })

  test(`names ${multiple ? "multiple" : "single"} choice controls and submits standard answers`, async ({ page }) => {
    const { dock, replies } = await setup(page, { custom: true, multiple })
    const group = dock.getByRole(multiple ? "group" : "radiogroup", { name: question })
    await expect(group).toBeVisible()
    const role = multiple ? "checkbox" : "radio"
    await group.locator('button[data-custom="true"]').click()
    const input = dock.getByRole("textbox")
    await expect(input).toHaveAccessibleName(/\S/)
    await input.press("Escape")
    await group.getByRole(role, { name: /^TypeScript/ }).click()
    await group.getByRole(role, { name: /^JavaScript/ }).click()
    await expect(group.getByRole(role, { name: /^TypeScript/ })).toHaveAttribute("aria-checked", String(multiple))
    await expect(group.getByRole(role, { name: /^JavaScript/ })).toHaveAttribute("aria-checked", "true")
    await group.getByRole(role, { name: /^JavaScript/ }).press("Control+Enter")
    await expect.poll(() => replies).toEqual([{ answers: [multiple ? ["TypeScript", "JavaScript"] : ["JavaScript"]] }])
  })
}
