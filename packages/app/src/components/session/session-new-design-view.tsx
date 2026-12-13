import type { JSX } from "solid-js"
import { useLanguage } from "@/context/language"
import { NEW_SESSION_CONTENT_WIDTH } from "@/pages/session/new-session-layout"

export function NewSessionDesignView(props: { children: JSX.Element }) {
  const language = useLanguage()

  return (
    <div data-component="session-new-design" class="relative size-full overflow-y-auto">
      <div data-slot="session-new-content" class={NEW_SESSION_CONTENT_WIDTH}>
        <div data-slot="session-new-welcome">
          <span class="workspace-mark workspace-mark-large" aria-hidden="true" />
          <h1>{language.t("session.new.welcome.title")}</h1>
        </div>
        {props.children}
      </div>
    </div>
  )
}
