"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Upload } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { uploadFile } from "@/lib/files/upload-client";
import { deleteLibraryItemAction, markLibraryReadAction, saveLibraryItemAction } from "@/server/library-actions";

type Kind = "file" | "article" | "link" | "video";
type Audience = "all_clients" | "selected" | "team";
type Status = "draft" | "published" | "archived";

export interface LibraryValues {
  id?: string; kind: Kind; title: string; description: string; category: string; tags: string; body: string; url: string;
  status: Status; audience: Audience; availableFrom: string; requireAck: boolean; targetClients: string[]; targetGroups: string[];
}

export function LibraryItemForm({ initial, clients, groups, categories }: {
  initial: LibraryValues; clients: { id: string; name: string }[]; groups: { id: string; name: string }[]; categories: string[];
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveLibraryItemAction, initialState);
  const keep = useKeepForm(action, state);
  const err = useFieldError(state.fieldErrors);
  const [kind, setKind] = useState<Kind>(initial.kind);
  const [audience, setAudience] = useState<Audience>(initial.audience);
  return (
    <form {...keep} className="space-y-5">
      <input type="hidden" name="id" value={initial.id ?? ""} />
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("library.fields.kind")}>{(p) => (
          initial.id
            ? <><Input {...p} readOnly value={t(`library.kinds.${kind}`)} /><input type="hidden" name="kind" value={kind} /></>
            : <Select {...p} name="kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                {(["file", "article", "link", "video"] as const).map((k) => <option key={k} value={k}>{t(`library.kinds.${k}`)}</option>)}
              </Select>
        )}</Field>
        <Field label={t("library.fields.title")} error={err("title")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={initial.title} />}</Field>
      </div>
      <Field label={t("library.fields.description")} optionalLabel={t("common.optional")} error={err("description")}>{(p) => (
        <Textarea {...p} name="description" maxLength={1000} rows={2} defaultValue={initial.description} />
      )}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("library.fields.category")} hint={t("library.fields.categoryHint")} optionalLabel={t("common.optional")} error={err("category")}>{(p) => (
          <>
            <Input {...p} name="category" maxLength={60} defaultValue={initial.category} list="library-categories" />
            <datalist id="library-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </>
        )}</Field>
        <Field label={t("library.fields.tags")} hint={t("library.fields.tagsHint")} optionalLabel={t("common.optional")} error={err("tags")}>{(p) => (
          <Input {...p} name="tags" maxLength={400} defaultValue={initial.tags} />
        )}</Field>
      </div>
      {kind === "article" && (
        <Field label={t("library.fields.body")} hint={t("library.fields.bodyHint")} error={err("body")}>{(p) => (
          <Textarea {...p} name="body" rows={12} maxLength={50000} defaultValue={initial.body} />
        )}</Field>
      )}
      {(kind === "link" || kind === "video") && (
        <Field label={t("library.fields.url")} hint={kind === "video" ? t("library.fields.videoUrlHint") : undefined} error={err("url")}>{(p) => (
          <Input {...p} name="url" type="url" inputMode="url" placeholder="https://" maxLength={500} defaultValue={initial.url} required={kind === "link"} />
        )}</Field>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("library.fields.status")}>{(p) => (
          <Select {...p} name="status" defaultValue={initial.status}>
            {(["draft", "published", "archived"] as const).map((s) => <option key={s} value={s}>{t(`library.statuses.${s}`)}</option>)}
          </Select>
        )}</Field>
        <Field label={t("library.fields.audience")}>{(p) => (
          <Select {...p} name="audience" value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
            {(["all_clients", "selected", "team"] as const).map((a) => <option key={a} value={a}>{t(`library.audiences.${a}`)}</option>)}
          </Select>
        )}</Field>
        <Field label={t("library.fields.availableFrom")} hint={t("library.fields.availableFromHint")} optionalLabel={t("common.optional")} error={err("availableFrom")}>{(p) => (
          <Input {...p} name="availableFrom" type="datetime-local" defaultValue={initial.availableFrom} />
        )}</Field>
      </div>
      {audience === "selected" && (
        <fieldset className="space-y-3 rounded-lg border border-line p-3">
          <legend className="px-1 text-sm font-medium">{t("library.fields.targets")}</legend>
          <p className="text-xs text-fg-3">{t("library.fields.targetsHint")}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-fg-3">{t("library.fields.groups")}</p>
              {groups.length === 0 ? <p className="text-sm text-fg-3">{t("library.fields.noGroups")}</p> : (
                <div className="max-h-56 overflow-y-auto">
                  {groups.map((g) => <Checkbox key={g.id} name="targetGroup" value={g.id} label={g.name} defaultChecked={initial.targetGroups.includes(g.id)} />)}
                </div>
              )}
            </div>
            <div>
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-fg-3">{t("library.fields.clients")}</p>
              <div className="max-h-56 overflow-y-auto">
                {clients.map((c) => <Checkbox key={c.id} name="targetClient" value={c.id} label={c.name} defaultChecked={initial.targetClients.includes(c.id)} />)}
              </div>
            </div>
          </div>
        </fieldset>
      )}
      {audience !== "team" && (
        <div>
          <Checkbox name="requireAck" label={t("library.fields.requireAck")} defaultChecked={initial.requireAck} />
          <p className="pl-7 text-xs text-fg-3">{t("library.fields.requireAckHint")}</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>{t("common.save")}</Button>
        {initial.id && (
          <ConfirmButton variant="danger" size="md" label={t("library.delete")} question={t("library.deleteQuestion")} onConfirm={() => deleteLibraryItemAction(initial.id!)} />
        )}
      </div>
    </form>
  );
}

/** Datei hochladen bzw. neue Version hochladen (über /api/files/upload, Typprüfung serverseitig). */
export function LibraryFileUpload({ itemId, hasFile, accept }: { itemId: string; hasFile: boolean; accept: string }) {
  const { t } = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string }>({});
  const onFile = (f: File) => start(async () => {
    setMsg({});
    const up = await uploadFile(f, "library_file", itemId, f.name);
    if ("error" in up) { setMsg({ error: up.error }); return; }
    setMsg({ ok: true });
    if (input.current) input.current.value = "";
    router.refresh();
  });
  return (
    <div className="space-y-2">
      <input ref={input} type="file" accept={accept} className="sr-only" data-testid="library-file-input" aria-label={hasFile ? t("library.file.replace") : t("library.file.upload")}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" loading={pending} onClick={() => input.current?.click()}>
          <Upload className="size-4" aria-hidden />{pending ? t("files.uploading") : hasFile ? t("library.file.replace") : t("library.file.upload")}
        </Button>
        {msg.ok && <p role="status" className="text-sm text-success">{t("library.file.uploaded")}</p>}
        {msg.error && <p role="alert" className="text-sm text-danger">{t(msg.error as MessageKey)}</p>}
      </div>
      <p className="text-xs text-fg-3">{t("library.file.hint")}</p>
    </div>
  );
}

/** Kunde: Aufruf als gelesen vermerken (einmal pro Seitenaufruf, nicht beim Prefetch). */
export function MarkLibraryRead({ itemId }: { itemId: string }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void markLibraryReadAction(itemId, false);
  }, [itemId]);
  return null;
}

export function AcknowledgeButton({ itemId }: { itemId: string }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button loading={pending} onClick={() => start(async () => {
        setError(null);
        const r = await markLibraryReadAction(itemId, true);
        if (!r.ok) setError(t(r.error as MessageKey)); else router.refresh();
      })}><CheckCircle2 className="size-4" aria-hidden />{t("library.client.acknowledge")}</Button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
