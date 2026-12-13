import { createEffect, createMemo, createResource, createSignal, For, mapArray, on, Show, type JSX } from "solid-js"
import { A, useNavigate, useParams } from "@solidjs/router"
import { Dialog } from "@kobalte/core/dialog"
import { makeEventListener } from "@solid-primitives/event-listener"
import { createMediaQuery } from "@solid-primitives/media"
import { base64Encode } from "@opencode-ai/core/util/encode"
import { createSimpleContext } from "@opencode-ai/ui/context"
import { Icon } from "@opencode-ai/ui/icon"
import { IconButtonV2 } from "@opencode-ai/ui/v2/icon-button-v2"
import { Icon as IconV2 } from "@opencode-ai/ui/v2/icon"
import { Spinner } from "@opencode-ai/ui/spinner"
import { ProjectAvatar } from "@opencode-ai/ui/v2/project-avatar-v2"
import { useCommand } from "@/context/command"
import { useGlobal } from "@/context/global"
import { useLanguage } from "@/context/language"
import { getProjectAvatarVariant, useLayout, type LayoutRoute, type LocalProject } from "@/context/layout"
import { ServerConnection, useServer } from "@/context/server"
import { useServerSync } from "@/context/server-sync"
import { tabHref, useTabs, type Tab } from "@/context/tabs"
import { displayName, getProjectAvatarSource, projectForSession } from "@/pages/layout/helpers"
import { useSessionTabAvatarState } from "@/pages/layout/project-avatar-state"
import { decode64 } from "@/utils/base64"
import { pathKey } from "@/utils/path-key"
import { sessionTitle } from "@/utils/session-title"
import { readSessionTabsRemovedDetail, SESSION_TABS_REMOVED_EVENT } from "./titlebar-session-events"
import "./session-navigation.css"

const { provider: SessionNavigationProvider, use: useSessionNavigation } = createSimpleContext({
  name: "SessionNavigation",
  init: () => {
    const serverSync = useServerSync()
    const navigate = useNavigate()
    const params = useParams()
    const server = useServer()
    const command = useCommand()
    const language = useLanguage()
    const layout = useLayout()

    const tabs = useTabs()
    const tabsStore = tabs.store

    const newSessionHref = () => {
      if (params.dir) return `/${params.dir}/session`

      const route = layout.route()
      if (route.type === "draft") {
        const draft = tabsStore.find((tab) => tab.type === "draft" && tab.draftID === route.draftID)
        if (draft?.type === "draft" && draft.directory) return `/${base64Encode(draft.directory)}/session`
      }

      const project = layout.projects.list()[0]
      if (!project) return "/"

      return `/${base64Encode(project.worktree)}/session`
    }

    const matchRoute = (route: LayoutRoute) => {
      if (route.type === "home") return
      if (route.type === "draft") {
        return tabsStore.find((item) => item.type === "draft" && item.draftID === route.draftID)
      }
      if (route.type === "session") {
        const main = tabsStore.find(
          (item) => item.type === "session" && item.server === route.server && item.sessionId === route.sessionId,
        )
        if (main) return main
        const sync = serverSync().createDirSyncContext(route.dir)
        const session = sync.session.get(route.sessionId)
        if (session?.parentID) {
          const parentID = session.parentID
          const parent = tabsStore.find(
            (item) => item.type === "session" && item.server === route.server && item.sessionId === parentID,
          )
          if (parent) return parent
        }
      }
    }

    const currentTab = createMemo(() => matchRoute(layout.route()))

    createEffect(() => {
      const route = layout.route()
      if (!tabs.ready()) return
      const tab = currentTab()
      if (tab) {
        tabs.remember(tab)
        return
      }

      if (route.type === "session") {
        const sync = serverSync().createDirSyncContext(route.dir)
        const session = sync.session.get(route.sessionId)
        if (!session) return
        const sessionId = session.parentID ?? session.id
        const next = {
          server: route.server ?? server.key,
          dirBase64: route.dirBase64,
          sessionId,
        }
        tabs.addSessionTab(next)
      }
    })

    makeEventListener(window, SESSION_TABS_REMOVED_EVENT, (event) => {
      const detail = readSessionTabsRemovedDetail(event)
      if (!detail) return
      tabs.removeSessions(detail)
    })

    const openNewTab = () => navigate(newSessionHref())
    const toggleHome = () => tabs.toggleHome({ home: layout.route().type === "home", current: currentTab() })

    command.register("session-navigation-home", () => [
      {
        id: "home.toggle",
        title: language.t("home.title"),
        category: language.t("command.category.view"),
        keybind: "mod+b",
        hidden: true,
        onSelect: toggleHome,
      },
    ])

    command.register("tabs", () => {
      const current = currentTab()

      return [
        {
          id: "tab.new",
          category: "tab",
          title: language.t("command.session.new"),
          keybind: "mod+t",
          hidden: true,
          onSelect: openNewTab,
        },
        current && {
          id: "tab.close",
          category: "tab",
          title: language.t("command.tab.close"),
          keybind: "mod+w",
          hidden: true,
          onSelect: () => {
            tabs.removeTab(tabsStore.findIndex((tab) => current === tab))
          },
        },
        {
          id: `tab.prev`,
          category: "tab",
          title: "",
          keybind: `mod+option+ArrowLeft`,
          hidden: true,
          onSelect: () => {
            let index = tabsStore.findIndex((tab) => tab === currentTab())
            if (index === -1) return

            index -= 1
            if (index === -1) index = tabsStore.length - 1

            const next = tabsStore[index]
            if (next) tabs.select(next)
          },
        },
        {
          id: `tab.next`,
          category: "tab",
          title: "",
          keybind: `mod+option+ArrowRight`,
          hidden: true,
          onSelect: () => {
            let index = tabsStore.findIndex((tab) => tab === currentTab())
            if (index === -1) return

            index += 1
            if (index === tabsStore.length) index = 0

            const next = tabsStore[index]
            if (next) tabs.select(next)
          },
        },
        ...Array.from({ length: 9 }, (_, i) => {
          const index = i
          const number = index + 1
          return {
            id: `tab.${number}`,
            category: "tab",
            title: "",
            keybind: `mod+${number}`,
            disabled: tabsStore.length <= index,
            hidden: true,
            onSelect: () => {
              const tab = tabsStore[index]
              if (tab) tabs.select(tab)
            },
          }
        }),
      ].filter((v) => v !== undefined)
    })

    const home = () => layout.route().type === "home"
    const newConversation = () => {
      const route = layout.route()
      return route.type === "dir-new-sesssion" ? `/${route.dirBase64}/session` : undefined
    }
    const compact = createMediaQuery("(max-width: 760px)")
    return { tabs, currentTab, newConversation, newSessionHref, home, compact, navigate }
  },
})

export { SessionNavigationProvider }

export function WorkspaceSessionSidebar(props: { onOpenSettings: () => void }) {
  const language = useLanguage()
  const navigation = useSessionNavigation()
  const server = useServer()
  return (
    <Show when={!navigation.home() && !navigation.compact()}>
      <aside class="workspace-session-sidebar" data-component="workspace-session-sidebar">
        <SessionNavigationActions />
        <OpenSessionList filterable />
        <div class="session-navigation-footer">
          <button
            type="button"
            class="session-navigation-action session-navigation-settings"
            onClick={props.onOpenSettings}
          >
            <IconV2 name="settings-gear" />
            {language.t("sidebar.settings")}
          </button>
          <WorkspaceConnection server={server.key} />
        </div>
      </aside>
    </Show>
  )
}

export function WorkspaceConnection(props: { server: ServerConnection.Key }) {
  const language = useLanguage()
  const global = useGlobal()
  const health = () => global.servers.health[props.server]?.healthy
  return (
    <div class="workspace-connection" data-healthy={health()} title={language.t("home.workbench.service")}>
      {health() === undefined
        ? language.t("home.workbench.connecting")
        : language.t(health() ? "home.workbench.connected" : "home.workbench.disconnected")}
    </div>
  )
}

export function HomeOpenSessions() {
  const navigation = useSessionNavigation()
  return (
    <Show when={!navigation.compact() && navigation.tabs.store.length > 0}>
      <div class="home-open-sessions">
        <OpenSessionList />
      </div>
    </Show>
  )
}

export function SessionNavigationToggle() {
  const navigation = useSessionNavigation()
  const language = useLanguage()
  const [open, setOpen] = createSignal(false)

  createEffect(() => {
    if (!navigation.compact()) setOpen(false)
  })

  return (
    <Show when={navigation.compact()}>
      <Dialog open={open()} onOpenChange={setOpen}>
        <Dialog.Trigger
          as={IconButtonV2}
          data-action="open-session-navigation"
          variant="ghost-muted"
          size="large"
          icon={<Icon name="sidebar" />}
          aria-label={language.t("sidebar.openSessions")}
          title={language.t("sidebar.openSessions")}
        />
        <Dialog.Portal>
          <Dialog.Overlay class="session-navigation-overlay" />
          <Dialog.Content class="session-navigation-drawer">
            <div class="session-navigation-drawer-header">
              <Dialog.Title>{language.t("sidebar.openSessions")}</Dialog.Title>
              <Dialog.CloseButton
                as={IconButtonV2}
                size="normal"
                variant="ghost-muted"
                icon={<IconV2 name="close" />}
                aria-label={language.t("common.close")}
              />
            </div>
            <SessionNavigationActions onNavigate={() => setOpen(false)} />
            <OpenSessionList hideHeading onNavigate={() => setOpen(false)} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog>
    </Show>
  )
}

function SessionNavigationActions(props: { onNavigate?: () => void }) {
  const language = useLanguage()
  const navigation = useSessionNavigation()
  const command = useCommand()
  return (
    <div class="session-navigation-actions">
      <Show when={navigation.newSessionHref() !== "/"}>
        <A
          href={navigation.newSessionHref()}
          class="session-navigation-action session-navigation-new"
          onClick={props.onNavigate}
        >
          <IconV2 name="edit" aria-hidden="true" />
          {language.t("command.session.new")}
          <Show when={!navigation.compact()}>
            <kbd aria-hidden="true">{command.keybind("tab.new")}</kbd>
          </Show>
        </A>
      </Show>
      <Show when={!navigation.home()}>
        <A href="/" class="session-navigation-action" onClick={props.onNavigate}>
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            stroke-width="1.45"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M3 8.6 10 2.8l7 5.8v7.1a1.5 1.5 0 0 1-1.5 1.5H12v-5.7H8v5.7H4.5A1.5 1.5 0 0 1 3 15.7Z" />
          </svg>
          {language.t("home.title")}
          <Show when={!navigation.compact()}>
            <kbd aria-hidden="true">{command.keybind("home.toggle")}</kbd>
          </Show>
        </A>
      </Show>
    </div>
  )
}

function OpenSessionList(props: { hideHeading?: boolean; filterable?: boolean; onNavigate?: () => void }) {
  const navigation = useSessionNavigation()
  const language = useLanguage()
  const command = useCommand()
  const [filter, setFilter] = createSignal("")
  const query = createMemo(() => filter().trim().toLowerCase())
  const rows = createMemo(mapArray(() => navigation.tabs.store, createSessionRow))
  const multiple = createMemo(() => props.filterable && new Set(rows().map((row) => row.projectKey())).size > 1)
  const matches = createMemo(() => {
    const text = query()
    if (!text) return rows()
    return rows().filter((row) => row.search().includes(text))
  })
  const newSessionLabel = () => language.t("command.session.new")
  const newConversation = () => newSessionLabel().toLowerCase().includes(query()) && navigation.newConversation()
  const count = () => matches().length + Number(!!newConversation())
  let input: HTMLInputElement | undefined
  let list: HTMLUListElement | undefined
  const clear = () => {
    setFilter("")
    input?.focus()
  }

  if (props.filterable) {
    command.register("open-session-filter", () => [
      {
        id: "sidebar.openSessions.filter",
        title: language.t("sidebar.openSessions.filter"),
        keybind: "mod+f",
        hidden: true,
        onSelect: () => {
          input?.focus()
          input?.select()
        },
      },
    ])
    createEffect(on(navigation.currentTab, () => setFilter(""), { defer: true }))
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!input || !list || event.isComposing || event.keyCode === 229 || event.defaultPrevented) return
    if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    const target = event.target
    if (target !== input && !(target instanceof HTMLAnchorElement)) return
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      return clear()
    }
    if (event.key === "Enter" && target === input) {
      event.preventDefault()
      event.stopPropagation()
      list.querySelector<HTMLAnchorElement>("li > a")?.click()
      return
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    event.preventDefault()
    event.stopPropagation()
    const items = [input, ...list.querySelectorAll<HTMLAnchorElement>("li > a")]
    const index = items.findIndex((item) => item === target)
    if (index === -1) return
    items[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus()
  }

  return (
    <nav class="open-session-navigation" aria-label={language.t("sidebar.openSessions")} onKeyDown={onKeyDown}>
      <Show when={props.filterable}>
        <div class="open-session-filter">
          <IconV2 name="magnifying-glass" aria-hidden="true" />
          <input
            ref={input}
            type="search"
            aria-label={language.t("sidebar.openSessions.filter")}
            placeholder={language.t("sidebar.openSessions.placeholder")}
            value={filter()}
            spellcheck={false}
            autocomplete="off"
            onInput={(event) => setFilter(event.currentTarget.value)}
          />
          <Show
            when={filter()}
            fallback={<kbd aria-hidden="true">{command.keybind("sidebar.openSessions.filter")}</kbd>}
          >
            <IconButtonV2
              size="small"
              variant="ghost-muted"
              icon={<IconV2 name="xmark-small" />}
              aria-label={language.t("home.sessions.search.clear")}
              onClick={clear}
            />
          </Show>
        </div>
      </Show>
      <Show when={!props.hideHeading}>
        <h2 class="open-session-heading">
          {language.t("sidebar.openSessions")}
          <Show when={props.filterable}>
            <span aria-hidden="true">{count()}</span>
          </Show>
        </h2>
      </Show>
      <ul ref={list} class="open-session-list" data-slot="open-session-list">
        <For each={matches()}>
          {(row) => (
            <SessionNavigationRow
              active={navigation.currentTab() === row.tab}
              href={tabHref(row.tab)}
              title={row.title()}
              projectName={row.name()}
              showProject={multiple()}
              textFallback={row.placeholder()}
              icon={row.icon()}
              onNavigate={() => {
                setFilter("")
                navigation.tabs.select(row.tab)
                props.onNavigate?.()
              }}
              onClose={() => {
                navigation.tabs.removeTab(row.index(), { keepCurrent: navigation.currentTab() !== row.tab })
                props.onNavigate?.()
              }}
            />
          )}
        </For>
        <Show when={newConversation()}>
          {(href) => (
            <SessionNavigationRow
              href={href()}
              title={newSessionLabel()}
              active
              icon={<IconV2 name="edit" />}
              onNavigate={() => {
                setFilter("")
                props.onNavigate?.()
              }}
              onClose={() => {
                const tab = navigation.tabs.store.at(-1)
                if (tab) navigation.tabs.select(tab)
                else navigation.navigate("/")
                props.onNavigate?.()
              }}
            />
          )}
        </Show>
      </ul>
      <Show when={navigation.tabs.ready() && !count()}>
        <p class="open-session-empty" role="status">
          {language.t(query() ? "sidebar.openSessions.noResults" : "sidebar.openSessions.empty")}
        </p>
      </Show>
    </nav>
  )
}

type SessionNavigationRowProps = {
  href: string
  title: string
  active: boolean
  projectName?: string
  showProject?: boolean
  textFallback?: boolean
  icon: JSX.Element
  onNavigate: () => void
  onClose: () => void
}

function SessionNavigationRow(props: SessionNavigationRowProps) {
  const language = useLanguage()
  let row: HTMLLIElement | undefined
  createEffect(() => {
    if (props.active) row?.scrollIntoView({ block: "nearest", inline: "nearest" })
  })

  return (
    <li
      ref={row}
      class="open-session-row"
      data-active={props.active}
      onMouseDown={(event) => {
        if (event.button !== 1) return
        event.preventDefault()
        props.onClose()
      }}
    >
      <a
        href={props.href}
        aria-label={props.title}
        aria-description={props.projectName}
        aria-current={props.active ? "page" : undefined}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          props.onNavigate()
        }}
      >
        <span class="open-session-icon" aria-hidden="true">
          {props.icon}
        </span>
        <span
          class="open-session-text"
          title={props.projectName ? `${props.projectName} / ${props.title}` : props.title}
        >
          <span class="open-session-name" data-placeholder={props.textFallback}>
            {props.title}
          </span>
          <Show when={props.showProject && props.projectName}>
            <span class="open-session-project">{props.projectName}</span>
          </Show>
        </span>
      </a>
      <IconButtonV2
        class="open-session-close"
        size="small"
        variant="ghost-muted"
        icon={<IconV2 name="xmark-small" />}
        aria-label={language.t("sidebar.openSessions.close")}
        onClick={props.onClose}
      />
    </li>
  )
}

function createSessionRow(tab: Tab, index: () => number) {
  const global = useGlobal()
  const active = useServer()
  const language = useLanguage()
  const directory = createMemo(() => (tab.type === "session" ? (decode64(tab.dirBase64) ?? "") : tab.directory))
  const server = createMemo(() => {
    const conn = global.servers.list().find((item) => ServerConnection.key(item) === tab.server)
    if (conn) return global.createServerCtx(conn)
  })
  const dirSync = createMemo(() => {
    const dir = directory()
    if (tab.type === "session" && dir) return server()?.sync.createDirSyncContext(dir)
  })
  const id = tab.type === "session" ? tab.sessionId : undefined
  const [session] = createResource(
    () => {
      const ctx = dirSync()
      if (ctx && id) return [id, ctx] as const
    },
    async ([id, ctx]) => {
      await ctx.session.sync(id).catch(() => {})
      return ctx.session.get(id)
    },
    { initialValue: id ? dirSync()?.session.get(id) : undefined },
  )
  const info = () => (id ? (dirSync()?.session.get(id) ?? session.latest) : undefined)
  const project = createMemo(() => {
    const item = info()
    const projects = server()?.projects.list() ?? []
    if (item) return projectForSession(item, projects)
    return projects.find((project) => pathKey(project.worktree) === pathKey(directory()))
  })
  const name = createMemo(() =>
    displayName({
      name:
        project()?.name ||
        dirSync()?.project?.name ||
        server()?.sync.data.project.find((p) => pathKey(p.worktree) === pathKey(directory()))?.name,
      worktree: directory(),
    }),
  )
  const title = createMemo(() =>
    id ? sessionTitle(info()?.title) || language.t("home.sessions.search.sessions") : language.t("command.session.new"),
  )
  const search = createMemo(() => [title(), name(), directory()].join("\n").toLowerCase())
  const icon = () =>
    id && directory() ? (
      <SessionIndicator
        project={project()}
        directory={directory()}
        sessionId={id}
        activeServer={tab.server === active.key}
      />
    ) : (
      <IconV2 name="edit" />
    )
  return {
    tab,
    index,
    directory,
    projectKey: () => pathKey(project()?.worktree ?? directory()),
    name,
    title,
    search,
    icon,
    placeholder: () => !!id && !info(),
  }
}

export function SessionIndicator(props: {
  project?: LocalProject
  directory: string
  sessionId: string
  activeServer: boolean
}) {
  const directory = () => props.directory
  const sessionId = () => props.sessionId
  const state = useSessionTabAvatarState(directory, sessionId, () => props.activeServer)
  const src = () => getProjectAvatarSource(props.project?.id, props.project?.icon)
  return (
    <span class="session-indicator" data-unread={state.unread()} aria-hidden="true">
      <Show when={!state.loading()} fallback={<Spinner class="size-4" />}>
        <Show when={src()} fallback={<Icon name="bubble-5" size="small" />}>
          <ProjectAvatar
            fallback={displayName(props.project ?? { worktree: props.directory })}
            src={src()}
            variant={getProjectAvatarVariant(props.project?.icon?.color)}
          />
        </Show>
      </Show>
    </span>
  )
}
