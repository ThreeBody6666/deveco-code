import { useWindowSize } from "@solid-primitives/resize-observer"
import { createSignal, type ParentProps } from "solid-js"
import { useLanguage } from "@/context/language"
import { useLayout } from "@/context/layout"
import "./workspace-sidebar-resize.css"

export function WorkspaceSidebarResize(props: ParentProps) {
  const language = useLanguage()
  const sidebar = useLayout().sidebar
  const viewport = useWindowSize()
  const min = 224
  const max = () => Math.max(min, Math.min(420, Math.floor(viewport.width * 0.34)))
  const clamp = (width: number) => Math.min(max(), Math.max(min, Math.round(width)))
  const [drag, setDrag] = createSignal<{ id: number; start: number; width: number; preview?: number }>()
  const width = () => drag()?.preview ?? sidebar.workspaceWidth()
  const current = () => clamp(width() ?? Math.min(268, viewport.width * 0.19))

  return (
    <div
      class="relative flex flex-1 min-h-0 min-w-0"
      style={{ "--workspace-sidebar-width": width() === undefined ? undefined : `${current()}px` }}
    >
      {props.children}
      <div
        class="workspace-sidebar-resize"
        role="separator"
        aria-label={language.t("sidebar.resize")}
        title={language.t("sidebar.resize")}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max()}
        aria-valuenow={current()}
        tabIndex={0}
        data-prevent-autofocus
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary || drag()) return
          event.currentTarget.setPointerCapture(event.pointerId)
          setDrag({ id: event.pointerId, start: event.clientX, width: current() })
        }}
        onPointerMove={(event) => {
          const active = drag()
          if (active?.id !== event.pointerId) return
          const preview = clamp(active.width + event.clientX - active.start)
          if (preview !== active.preview) setDrag({ ...active, preview })
        }}
        onPointerUp={(event) => {
          const active = drag()
          if (active?.id !== event.pointerId) return
          if (active.preview !== undefined && active.preview !== active.width) sidebar.resizeWorkspace(current())
          setDrag(undefined)
        }}
        onLostPointerCapture={(event) => {
          if (drag()?.id === event.pointerId) setDrag(undefined)
        }}
        onDblClick={() => sidebar.resizeWorkspace()}
        onKeyDown={(event) => {
          if (event.altKey || event.ctrlKey || event.metaKey || drag()) return
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Enter") return
          event.preventDefault()
          event.stopPropagation()
          if (event.key === "Enter") return sidebar.resizeWorkspace()
          sidebar.resizeWorkspace(clamp(current() + (event.key === "ArrowRight" ? 12 : -12)))
        }}
      />
    </div>
  )
}
