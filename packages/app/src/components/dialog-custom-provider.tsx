import { Button } from "@opencode-ai/ui/button"
import { useDialog } from "@opencode-ai/ui/context/dialog"
import { Dialog } from "@opencode-ai/ui/dialog"
import { IconButton } from "@opencode-ai/ui/icon-button"
import { ProviderIcon } from "@opencode-ai/ui/provider-icon"
import { useMutation } from "@tanstack/solid-query"
import { TextField } from "@opencode-ai/ui/text-field"
import { showToast } from "@/utils/toast"
import { batch, For } from "solid-js"
import { createStore, produce } from "solid-js/store"
import { Link } from "@/components/link"
import { useServerSDK } from "@/context/server-sdk"
import { useServerSync } from "@/context/server-sync"
import { useLanguage } from "@/context/language"
import {
  customProviderForm,
  type EditableCustomProvider,
  type FormState,
  headerRow,
  modelRow,
  validateCustomProvider,
} from "./dialog-custom-provider-form"
import { DialogSelectProvider } from "./dialog-select-provider"
import "./dialog-custom-provider.css"

type Props = {
  back?: "providers" | "close"
  provider?: EditableCustomProvider
}

export function DialogCustomProvider(props: Props) {
  const dialog = useDialog()
  const serverSync = useServerSync()
  const serverSDK = useServerSDK()
  const language = useLanguage()

  const [form, setForm] = createStore<FormState>(customProviderForm(props.provider))

  const goBack = () => {
    if (props.back === "close") {
      dialog.close()
      return
    }
    dialog.show(() => <DialogSelectProvider />)
  }

  const addModel = () => {
    setForm(
      "models",
      produce((rows) => {
        rows.push(modelRow())
      }),
    )
  }

  const removeModel = (index: number) => {
    if (form.models.length <= 1) return
    setForm(
      "models",
      produce((rows) => {
        rows.splice(index, 1)
      }),
    )
  }

  const addHeader = () => {
    setForm(
      "headers",
      produce((rows) => {
        rows.push(headerRow())
      }),
    )
  }

  const removeHeader = (index: number) => {
    if (form.headers.length <= 1) return
    setForm(
      "headers",
      produce((rows) => {
        rows.splice(index, 1)
      }),
    )
  }

  const setField = (key: "providerID" | "name" | "baseURL" | "apiKey", value: string) => {
    setForm(key, value)
    if (key === "apiKey") return
    setForm("err", key, undefined)
  }

  const setModel = (index: number, key: "id" | "name" | "contextWindow" | "maxOutput", value: string) => {
    batch(() => {
      setForm("models", index, key, value)
      setForm("models", index, "err", key, undefined)
    })
  }

  const setHeader = (index: number, key: "key" | "value", value: string) => {
    batch(() => {
      setForm("headers", index, key, value)
      setForm("headers", index, "err", key, undefined)
    })
  }

  const validate = () => {
    const output = validateCustomProvider({
      form,
      t: language.t,
      disabledProviders: serverSync().data.config.disabled_providers ?? [],
      existingProviderIDs: new Set(
        [...serverSync().data.provider.all.keys()].filter((id) => id !== props.provider?.providerID),
      ),
    })
    batch(() => {
      setForm("err", output.err)
      output.models.forEach((err, index) => setForm("models", index, "err", err))
      output.headers.forEach((err, index) => setForm("headers", index, "err", err))
    })
    return output.result
  }

  const saveMutation = useMutation(() => ({
    mutationFn: async (result: NonNullable<ReturnType<typeof validate>>) => {
      const disabledProviders = serverSync().data.config.disabled_providers ?? []
      const nextDisabled = disabledProviders.filter((id) => id !== result.providerID)

      if (result.key) {
        await serverSDK().client.auth.set({
          providerID: result.providerID,
          auth: {
            type: "api",
            key: result.key,
          },
        })
      }

      await serverSync().updateConfig({
        provider: { [result.providerID]: result.config },
        disabled_providers: nextDisabled,
      })
      await serverSDK().client.global.dispose()
      return result
    },
    onSuccess: (result) => {
      dialog.close()
      showToast({
        variant: "success",
        icon: "circle-check",
        title: language.t("provider.connect.toast.connected.title", { provider: result.name }),
        description: language.t("provider.connect.toast.connected.description", { provider: result.name }),
      })
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : String(err)
      showToast({ title: language.t("common.requestFailed"), description: message })
    },
  }))

  const save = (e: SubmitEvent) => {
    e.preventDefault()
    if (saveMutation.isPending) return

    const result = validate()
    if (!result) {
      if (e.currentTarget instanceof HTMLFormElement) {
        e.currentTarget.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus()
      }
      return
    }
    saveMutation.mutate(result)
  }

  return (
    <Dialog
      size="large"
      class="custom-provider-dialog"
      title={
        <span class="custom-provider-heading">
          <IconButton
            type="button"
            icon="arrow-left"
            variant="ghost"
            onClick={goBack}
            aria-label={language.t("common.goBack")}
          />
          <ProviderIcon id="synthetic" class="custom-provider-heading-icon" />
          <span>{language.t("provider.custom.title")}</span>
        </span>
      }
      transition
    >
      <form onSubmit={save} class="custom-provider-form">
        <div class="custom-provider-scroll">
          <p class="custom-provider-description">
            {language.t("provider.custom.description.prefix")}
            <Link href="https://opencode.ai/docs/providers/#custom-provider">
              {language.t("provider.custom.description.link")}
            </Link>
            {language.t("provider.custom.description.suffix")}
          </p>

          <div class="custom-provider-details">
            <div class="custom-provider-field">
              <TextField
                autofocus={!props.provider}
                label={language.t("provider.custom.field.providerID.label")}
                placeholder={language.t("provider.custom.field.providerID.placeholder")}
                description={language.t("provider.custom.field.providerID.description")}
                value={form.providerID}
                onChange={(v) => setField("providerID", v)}
                disabled={Boolean(props.provider)}
                validationState={form.err.providerID ? "invalid" : undefined}
                error={form.err.providerID}
                spellcheck={false}
                autocapitalize="off"
              />
            </div>
            <div class="custom-provider-field">
              <TextField
                autofocus={Boolean(props.provider)}
                label={language.t("provider.custom.field.name.label")}
                placeholder={language.t("provider.custom.field.name.placeholder")}
                value={form.name}
                onChange={(v) => setField("name", v)}
                validationState={form.err.name ? "invalid" : undefined}
                error={form.err.name}
              />
            </div>
            <div class="custom-provider-field custom-provider-field-wide">
              <TextField
                label={language.t("provider.custom.field.baseURL.label")}
                placeholder={language.t("provider.custom.field.baseURL.placeholder")}
                value={form.baseURL}
                onChange={(v) => setField("baseURL", v)}
                validationState={form.err.baseURL ? "invalid" : undefined}
                error={form.err.baseURL}
                spellcheck={false}
                autocapitalize="off"
              />
            </div>
            <div class="custom-provider-field custom-provider-field-wide">
              <TextField
                label={language.t("provider.custom.field.apiKey.label")}
                placeholder={language.t("provider.custom.field.apiKey.placeholder")}
                description={language.t("provider.custom.field.apiKey.description")}
                value={form.apiKey}
                onChange={(v) => setField("apiKey", v)}
                type="password"
                autocomplete="new-password"
                spellcheck={false}
                autocapitalize="off"
              />
            </div>
          </div>

          <section class="custom-provider-section">
            <div class="custom-provider-section-heading">
              <h3>{language.t("provider.custom.models.label")}</h3>
              <p>{language.t("provider.custom.models.limits.description")}</p>
            </div>
            <For each={form.models}>
              {(m, i) => (
                <div class="custom-provider-model-card" data-row={m.row}>
                  <div class="custom-provider-model-identity">
                    <div class="custom-provider-field">
                      <TextField
                        label={language.t("provider.custom.models.id.label")}
                        placeholder={language.t("provider.custom.models.id.placeholder")}
                        value={m.id}
                        onChange={(v) => setModel(i(), "id", v)}
                        validationState={m.err.id ? "invalid" : undefined}
                        error={m.err.id}
                        spellcheck={false}
                        autocapitalize="off"
                      />
                    </div>
                    <div class="custom-provider-field">
                      <TextField
                        label={language.t("provider.custom.models.name.label")}
                        placeholder={language.t("provider.custom.models.name.placeholder")}
                        value={m.name}
                        onChange={(v) => setModel(i(), "name", v)}
                        validationState={m.err.name ? "invalid" : undefined}
                        error={m.err.name}
                      />
                    </div>
                    <IconButton
                      type="button"
                      icon="trash"
                      variant="ghost"
                      class="custom-provider-remove"
                      onClick={() => removeModel(i())}
                      disabled={form.models.length <= 1}
                      aria-label={language.t("provider.custom.models.remove")}
                    />
                  </div>
                  <div class="custom-provider-model-limits">
                    <div class="custom-provider-field">
                      <TextField
                        label={language.t("provider.custom.models.contextWindow.label")}
                        placeholder={language.t("provider.custom.models.contextWindow.placeholder")}
                        value={m.contextWindow}
                        onChange={(v) => setModel(i(), "contextWindow", v)}
                        validationState={m.err.contextWindow ? "invalid" : undefined}
                        error={m.err.contextWindow}
                      />
                    </div>
                    <div class="custom-provider-field">
                      <TextField
                        label={language.t("provider.custom.models.maxOutput.label")}
                        placeholder={language.t("provider.custom.models.maxOutput.placeholder")}
                        value={m.maxOutput}
                        onChange={(v) => setModel(i(), "maxOutput", v)}
                        validationState={m.err.maxOutput ? "invalid" : undefined}
                        error={m.err.maxOutput}
                      />
                    </div>
                  </div>
                </div>
              )}
            </For>
            <Button
              type="button"
              size="small"
              variant="secondary"
              icon="plus-small"
              onClick={addModel}
              class="custom-provider-add"
            >
              {language.t("provider.custom.models.add")}
            </Button>
          </section>

          <section class="custom-provider-section">
            <div class="custom-provider-section-heading">
              <h3>{language.t("provider.custom.headers.label")}</h3>
            </div>
            <For each={form.headers}>
              {(h, i) => (
                <div class="custom-provider-header-row" data-row={h.row}>
                  <div class="custom-provider-field">
                    <TextField
                      label={language.t("provider.custom.headers.key.label")}
                      placeholder={language.t("provider.custom.headers.key.placeholder")}
                      value={h.key}
                      onChange={(v) => setHeader(i(), "key", v)}
                      validationState={h.err.key ? "invalid" : undefined}
                      error={h.err.key}
                    />
                  </div>
                  <div class="custom-provider-field">
                    <TextField
                      label={language.t("provider.custom.headers.value.label")}
                      placeholder={language.t("provider.custom.headers.value.placeholder")}
                      value={h.value}
                      onChange={(v) => setHeader(i(), "value", v)}
                      validationState={h.err.value ? "invalid" : undefined}
                      error={h.err.value}
                    />
                  </div>
                  <IconButton
                    type="button"
                    icon="trash"
                    variant="ghost"
                    class="custom-provider-remove"
                    onClick={() => removeHeader(i())}
                    disabled={form.headers.length <= 1}
                    aria-label={language.t("provider.custom.headers.remove")}
                  />
                </div>
              )}
            </For>
            <Button
              type="button"
              size="small"
              variant="ghost"
              icon="plus-small"
              onClick={addHeader}
              class="custom-provider-add"
            >
              {language.t("provider.custom.headers.add")}
            </Button>
          </section>
        </div>

        <div class="custom-provider-footer">
          <Button type="button" size="large" variant="ghost" onClick={() => dialog.close()}>
            {language.t("common.cancel")}
          </Button>
          <Button type="submit" size="large" variant="primary" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? language.t("common.saving") : language.t("common.submit")}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
