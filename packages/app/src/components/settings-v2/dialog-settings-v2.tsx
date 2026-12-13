import { Component, Show } from "solid-js"
import { createMediaQuery } from "@solid-primitives/media"
import { Dialog } from "@opencode-ai/ui/v2/dialog-v2"
import { TabsV2 } from "@opencode-ai/ui/v2/tabs-v2"
import { Icon } from "@opencode-ai/ui/icon"
import { useLanguage } from "@/context/language"
import { usePlatform } from "@/context/platform"
import { SettingsGeneralV2 } from "./general"
import { SettingsKeybinds } from "../settings-keybinds"
import { SettingsProvidersV2 } from "./providers"
import { SettingsModelsV2 } from "./models"
import "./settings-v2.css"
import { SettingsServersV2 } from "./servers"
import { SettingsRemoteV2 } from "./remote"
import { SettingsCapabilitiesV2 } from "./capabilities"

export const DialogSettings: Component = () => {
  const language = useLanguage()
  const platform = usePlatform()
  const compact = createMediaQuery("(max-width: 760px)")

  return (
    <Dialog size="x-large" variant="settings" class="settings-v2-dialog" title={language.t("sidebar.settings")}>
      <TabsV2
        orientation={compact() ? "horizontal" : "vertical"}
        variant="settings"
        defaultValue="general"
        class="settings-v2"
      >
        <TabsV2.List aria-label={language.t("sidebar.settings")}>
          <div class="settings-v2-nav-shell">
            <div class="settings-v2-nav-main">
              <div class="settings-v2-nav-hero">
                <div class="settings-v2-nav-hero-title">{language.t("sidebar.settings")}</div>
              </div>
              <div class="settings-v2-nav-groups">
                <div class="settings-v2-nav-group">
                  <TabsV2.SectionTitle>{language.t("settings.section.desktop")}</TabsV2.SectionTitle>
                  <div class="settings-v2-nav-items">
                    <TabsV2.Trigger value="general">
                      <Icon name="sliders" />
                      {language.t("settings.tab.general")}
                    </TabsV2.Trigger>
                    <TabsV2.Trigger value="shortcuts">
                      <Icon name="keyboard" />
                      {language.t("settings.tab.shortcuts")}
                    </TabsV2.Trigger>
                    <TabsV2.Trigger value="remote">
                      <Icon name="speech-bubble" />
                      {language.t("settings.tab.remote")}
                    </TabsV2.Trigger>
                  </div>
                </div>

                <div class="settings-v2-nav-group">
                  <TabsV2.SectionTitle>{language.t("settings.section.server")}</TabsV2.SectionTitle>
                  <div class="settings-v2-nav-items">
                    <TabsV2.Trigger value="servers">
                      <Icon name="server" />
                      {language.t("status.popover.tab.servers")}
                    </TabsV2.Trigger>
                    <TabsV2.Trigger value="providers">
                      <Icon name="providers" />
                      {language.t("settings.providers.title")}
                    </TabsV2.Trigger>
                    <TabsV2.Trigger value="models">
                      <Icon name="models" />
                      {language.t("settings.models.title")}
                    </TabsV2.Trigger>
                    <TabsV2.Trigger value="capabilities">
                      <Icon name="brain" />
                      {language.t("settings.tab.capabilities")}
                    </TabsV2.Trigger>
                  </div>
                </div>
              </div>
            </div>
            <div class="settings-v2-nav-footer">
              <div class="settings-v2-nav-footer-card">
                <span>{language.t("app.name.desktop")}</span>
                <Show when={platform.version}>{(version) => <strong>v{version()}</strong>}</Show>
              </div>
            </div>
          </div>
        </TabsV2.List>
        <TabsV2.Content value="general" class="settings-v2-panel">
          <SettingsGeneralV2 />
        </TabsV2.Content>
        <TabsV2.Content value="shortcuts" class="settings-v2-panel">
          <SettingsKeybinds v2 />
        </TabsV2.Content>
        <TabsV2.Content value="remote" class="settings-v2-panel">
          <SettingsRemoteV2 />
        </TabsV2.Content>
        <TabsV2.Content value="servers" class="settings-v2-panel">
          <SettingsServersV2 />
        </TabsV2.Content>
        <TabsV2.Content value="providers" class="settings-v2-panel">
          <SettingsProvidersV2 />
        </TabsV2.Content>
        <TabsV2.Content value="models" class="settings-v2-panel">
          <SettingsModelsV2 />
        </TabsV2.Content>
        <TabsV2.Content value="capabilities" class="settings-v2-panel">
          <SettingsCapabilitiesV2 />
        </TabsV2.Content>
      </TabsV2>
    </Dialog>
  )
}
