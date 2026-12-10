"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useActionState } from "react";
import { removeAiSettings, saveAiSettings, testAiConnection } from "@/app/(app)/account/ai/actions";
import { Button, buttonClassName } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { SelectField, TextField } from "@/components/ui/text-field";
import type { AiSettingsView } from "@/lib/ai-settings";
import { providerById, providers, searchServices, type ProviderId } from "@/lib/providers";

const emptySettings: AiSettingsView = {
  provider: "anthropic",
  model: "",
  baseUrl: "",
  hasKey: false,
  keyLast4: null,
  sameEvaluator: true,
  evaluatorModel: "",
  searchProvider: "",
  hasSearchKey: false,
  searchKeyLast4: null,
  connectedLabel: null,
};

export function AiSettingsForm({ settings }: { settings: AiSettingsView | null }) {
  const initial = settings ?? emptySettings;
  const [provider, setProvider] = useState<ProviderId>(initial.provider);
  const [sameEvaluator, setSameEvaluator] = useState(initial.sameEvaluator);
  const [useSearchService, setUseSearchService] = useState(initial.searchProvider !== "");
  const [replaceKey, setReplaceKey] = useState(!initial.hasKey);
  const [replaceSearchKey, setReplaceSearchKey] = useState(!initial.hasSearchKey);
  const [testPassed, setTestPassed] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<Record<string, string>>({});
  const [saveState, saveAction, savePending] = useActionState(saveAiSettings, null);
  const formRef = useRef<HTMLFormElement>(null);
  const chosen = providerById(provider);
  const showSearch = useSearchService || !chosen?.hasSearch;
  const useSavedKey = initial.hasKey && !replaceKey;
  const useSavedSearchKey = initial.hasSearchKey && !replaceSearchKey && showSearch;

  function dirty() {
    setTestPassed(false);
    setNotice(null);
    setError(null);
  }

  async function onTest(formData: FormData) {
    setTesting(true);
    setNotice(null);
    setError(null);
    const result = await testAiConnection(null, formData);
    setTesting(false);
    setFieldError(result.fieldErrors ?? {});

    if (result.error) {
      setTestPassed(false);
      setError(result.error);
      return;
    }

    setTestPassed(true);
    setNotice(result.message ?? "Connected. You can save these settings.");
  }

  const shownError = error ?? saveState?.error;
  const shownFields = Object.keys(fieldError).length > 0 ? fieldError : (saveState?.fieldErrors ?? {});

  return (
    <form
      ref={formRef}
      action={saveAction}
      onChange={dirty}
      onSubmit={(event) => {
        if (!testPassed) {
          event.preventDefault();
        }
      }}
      className="flex flex-col gap-4"
    >
      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Model</h2>
        <p className="mt-1 text-sm text-muted">
          Used for checking bullets, reading uploads and job descriptions, and writing tailored
          resumes.
        </p>
        <div className="mt-4 flex flex-col gap-4">
          <SelectField
            label="Provider"
            name="provider"
            value={provider}
            onChange={(event) => setProvider(event.target.value as ProviderId)}
          >
            {providers.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Model"
            name="model"
            defaultValue={initial.model}
            spellCheck={false}
            autoComplete="off"
            hint="Type the model name exactly as your provider lists it. It must support structured answers (tool calling or JSON output)."
            error={shownFields.model}
          />
          {provider === "openai-compatible" ? (
            <TextField
              label="Base address"
              name="baseUrl"
              defaultValue={initial.baseUrl}
              spellCheck={false}
              autoComplete="off"
              hint="The OpenAI-compatible address for this model."
              error={shownFields.baseUrl}
            />
          ) : null}
          {useSavedKey ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">API key</span>
              <p className="text-sm text-ink">
                Saved{initial.keyLast4 ? ` · ends in ${initial.keyLast4}` : ""}{" "}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setReplaceKey(true);
                    dirty();
                  }}
                >
                  Replace key
                </button>
              </p>
              <input type="hidden" name="useSavedKey" value="yes" />
            </div>
          ) : (
            <TextField
              label="API key"
              name="apiKey"
              type="password"
              autoComplete="off"
              spellCheck={false}
              error={shownFields.apiKey}
              hint={
                chosen?.keyUrl ? (
                  <KeyHint href={chosen.keyUrl} />
                ) : (
                  "Create a key in your provider's account settings."
                )
              }
            />
          )}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Checking resumes</h2>
        <p className="mt-1 text-sm text-muted">
          A separate pass reviews each tailored resume for truthfulness and quality before you see
          it.
        </p>
        <label className="mt-4 flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="sameEvaluator"
            value="yes"
            checked={sameEvaluator}
            onChange={(event) => setSameEvaluator(event.target.checked)}
            className="size-4"
          />
          Use the same model to check resumes
        </label>
        {sameEvaluator ? null : (
          <div className="mt-4">
            <TextField
              label="Model for checking"
              name="evaluatorModel"
              defaultValue={initial.evaluatorModel}
              spellCheck={false}
              autoComplete="off"
              error={shownFields.evaluatorModel}
            />
          </div>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold">Company research</h2>
        <p className="mt-1 text-sm text-muted">
          Looks up the company behind a job description, with a source for every fact.
        </p>
        {chosen?.hasSearch && !showSearch ? (
          <p className="mt-4 text-sm">
            {chosen.label} models can search the web, so you don&apos;t need anything else.{" "}
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setUseSearchService(true);
                dirty();
              }}
            >
              Use a search service instead
            </button>
          </p>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            <SelectField
              label="Search service"
              name="searchProvider"
              defaultValue={initial.searchProvider}
              error={shownFields.searchProvider}
            >
              <option value="">No search service</option>
              {searchServices.map((service) => (
                <option key={service.id} value={service.id}>
                  {service.label}
                </option>
              ))}
            </SelectField>
            {useSavedSearchKey ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">Search key</span>
                <p className="text-sm">
                  Saved{initial.searchKeyLast4 ? ` · ends in ${initial.searchKeyLast4}` : ""}{" "}
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      setReplaceSearchKey(true);
                      dirty();
                    }}
                  >
                    Replace key
                  </button>
                </p>
                <input type="hidden" name="useSavedSearchKey" value="yes" />
              </div>
            ) : (
              <TextField
                label="Search key"
                name="searchKey"
                type="password"
                autoComplete="off"
                spellCheck={false}
                error={shownFields.searchKey}
              />
            )}
            {chosen?.hasSearch ? (
              <button
                type="button"
                className="self-start text-sm text-link"
                onClick={() => {
                  setUseSearchService(false);
                  dirty();
                }}
              >
                Use the provider&apos;s search instead
              </button>
            ) : null}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          disabled={testing || savePending}
          onClick={() => {
            const form = formRef.current;

            if (!form) {
              return;
            }

            void onTest(new FormData(form));
          }}
        >
          {testing ? "Testing…" : "Test connection"}
        </Button>
        <button
          type="submit"
          disabled={!testPassed || savePending || testing}
          className={buttonClassName("secondary")}
        >
          {savePending ? "Saving…" : "Save"}
        </button>
        <Link
          href="/account"
          className="inline-flex min-h-11 items-center text-sm text-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          Cancel
        </Link>
      </div>
      <p className="text-sm text-muted">
        Save turns on only after a test passes. Changing the provider, model, or key needs a new
        test.
      </p>
      {notice ? (
        <p role="status" className="text-sm text-good-ink">
          {notice}
        </p>
      ) : null}
      {shownError ? (
        <p role="alert" className="text-sm text-danger">
          {shownError}
        </p>
      ) : null}
    </form>
  );
}

function KeyHint({ href }: { href: string }) {
  return (
    <>
      Create a key in your provider&apos;s account settings.{" "}
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="text-link"
      >
        How to get a key
      </a>
    </>
  );
}

export function RemoveAiSettings() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(removeAiSettings, null);

  return (
    <section className="mt-8 border-t border-line pt-6">
      <h2 className="text-lg font-semibold">Remove AI settings</h2>
      <p className="mt-1 text-sm text-muted">
        Deletes your saved keys. Your resumes stay, and you can still edit them by hand.
      </p>
      <Button variant="danger" className="mt-4" onClick={() => setOpen(true)}>
        Remove AI settings
      </Button>
      <Dialog open={open} title="Remove AI settings?" onClose={() => setOpen(false)}>
        <form action={action} className="flex flex-col gap-4">
          <p className="text-sm">
            This deletes your saved keys. Your resumes stay, and you can still edit them by hand.
          </p>
          {state?.error ? (
            <p role="alert" className="text-sm text-danger">
              {state.error}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" data-safe-choice onClick={() => setOpen(false)}>
              Keep AI settings
            </Button>
            <Button type="submit" variant="danger" disabled={pending}>
              {pending ? "Removing…" : "Remove AI settings"}
            </Button>
          </div>
        </form>
      </Dialog>
    </section>
  );
}
