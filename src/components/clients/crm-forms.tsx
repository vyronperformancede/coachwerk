"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { CUSTOM_FIELD_TYPES } from "@/lib/custom-fields";
import { CLIENT_STATUSES } from "@/lib/validation/clients";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { bulkClientsAction, createCustomFieldAction, createGroupAction, deleteCustomFieldAction, deleteGroupAction, saveCustomValuesAction, setClientGroupsAction } from "@/app/app/kunden/crm-actions";

function Result({ state }: { state: { ok?: boolean; error?: string; message?: string } }) {
  const { t } = useT();
  return <>{state.error && <FormError error={state.error} />}{state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}</>;
}

export function NewGroupForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(createGroupAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <Result state={state} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1"><Field label={t("clients.groups.name")}>{(p) => <Input {...p} name="name" required maxLength={80} />}</Field></div>
        <Button type="submit" loading={pending}>{t("clients.groups.create")}</Button>
      </div>
    </form>
  );
}

export function ClientGroupsForm({ clientId, groups, selected }: { clientId: string; groups: { id: string; name: string }[]; selected: string[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(setClientGroupsAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-2">
      <Result state={state} />
      <input type="hidden" name="clientId" value={clientId} />
      <div className="grid gap-x-4 sm:grid-cols-2">
        {groups.map((g) => <Checkbox key={g.id} name="group" value={g.id} defaultChecked={selected.includes(g.id)} label={g.name} />)}
      </div>
      <Button type="submit" variant="secondary" size="sm" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}

/** Leiste für Sammelaktionen; Checkboxen in der Tabelle gehören per form-Attribut zu diesem Formular. */
export function BulkBar({ groups }: { groups: { id: string; name: string }[] }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(bulkClientsAction, initialState);
  const keep = useKeepForm(action, state);
  const [choice, setChoice] = useState("");
  const router = useRouter();
  return (
    <form id="bulk" {...keep} className="mb-3 space-y-2">
      <Result state={state} />
      <div className="flex flex-wrap items-end gap-2">
        <div className="w-64"><Field label={t("clients.bulk.title")}>{(p) => (
          <Select {...p} name="bulk_action" required value={choice} onChange={(e) => setChoice(e.target.value)}>
            <option value="" disabled>{t("clients.bulk.choose")}</option>
            <optgroup label={t("clients.bulk.setStatus")}>
              {CLIENT_STATUSES.map((s) => <option key={s} value={`status:${s}`}>{t(`clients.statuses.${s}`)}</option>)}
            </optgroup>
            {groups.length > 0 && <optgroup label={t("clients.bulk.addToGroup")}>{groups.map((g) => <option key={g.id} value={`group_add:${g.id}`}>{g.name}</option>)}</optgroup>}
            {groups.length > 0 && <optgroup label={t("clients.bulk.removeFromGroup")}>{groups.map((g) => <option key={g.id} value={`group_remove:${g.id}`}>{g.name}</option>)}</optgroup>}
            <option value="tag_add">{t("clients.bulk.addTag")}</option>
          </Select>
        )}</Field></div>
        {choice === "tag_add" && <div className="w-48"><Field label={t("clients.tags")}>{(p) => <Input {...p} name="tag" required maxLength={40} />}</Field></div>}
        <Button type="submit" variant="secondary" loading={pending}>{t("clients.bulk.apply")}</Button>
        <Button type="button" variant="ghost" data-testid="compare-selected" onClick={() => {
          // Kundenvergleich mit den angehakten Kunden (2–4) öffnen
          const ids = [...document.querySelectorAll<HTMLInputElement>('input[form="bulk"][name="ids"]:checked')].map((i) => i.value).slice(0, 4);
          router.push(`/app/kunden/vergleich${ids.length ? `?ids=${ids.join(",")}` : ""}`);
        }}>{t("coachExtra.compare.selected")}</Button>
      </div>
    </form>
  );
}

export function NewFieldForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(createCustomFieldAction, initialState);
  const keep = useKeepForm(action, state);
  const [type, setType] = useState("text");
  return (
    <form {...keep} className="space-y-3">
      <Result state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("clients.fields.label")}>{(p) => <Input {...p} name="label" required maxLength={80} />}</Field>
        <Field label={t("clients.fields.type")}>{(p) => (
          <Select {...p} name="field_type" value={type} onChange={(e) => setType(e.target.value)}>
            {CUSTOM_FIELD_TYPES.map((ft) => <option key={ft} value={ft}>{t(`clients.fields.types.${ft}`)}</option>)}
          </Select>
        )}</Field>
      </div>
      {type === "select" && <Field label={t("clients.fields.options")} hint={t("clients.fields.optionsHint")}>{(p) => <Input {...p} name="options" required maxLength={1000} />}</Field>}
      <Button type="submit" loading={pending}>{t("clients.fields.create")}</Button>
    </form>
  );
}

export interface FieldDef { key: string; label: string; field_type: string; options: string[] }

export function CustomValuesForm({ clientId, defs, values, canEdit }: { clientId: string; defs: FieldDef[]; values: Record<string, unknown>; canEdit: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveCustomValuesAction, initialState);
  const keep = useKeepForm(action, state);
  const str = (k: string) => (values[k] === undefined || values[k] === null ? "" : String(values[k]));
  return (
    <form {...keep} className="space-y-3">
      <Result state={state} />
      <input type="hidden" name="clientId" value={clientId} />
      <fieldset disabled={!canEdit} className="grid gap-3 sm:grid-cols-2">
        {defs.map((d) => d.field_type === "boolean" ? (
          <Checkbox key={d.key} name={`cf_${d.key}`} defaultChecked={values[d.key] === true} label={d.label} />
        ) : d.field_type === "select" ? (
          <Field key={d.key} label={d.label}>{(p) => (
            <Select {...p} name={`cf_${d.key}`} defaultValue={str(d.key)}>
              <option value="">–</option>
              {d.options.map((o) => <option key={o} value={o}>{o}</option>)}
            </Select>
          )}</Field>
        ) : (
          <Field key={d.key} label={d.label}>{(p) => <Input {...p} name={`cf_${d.key}`} type={d.field_type === "date" ? "date" : d.field_type === "number" ? "number" : "text"} step={d.field_type === "number" ? "any" : undefined} maxLength={d.field_type === "text" ? 500 : undefined} defaultValue={str(d.key)} />}</Field>
        ))}
      </fieldset>
      {canEdit && <Button type="submit" variant="secondary" size="sm" loading={pending}>{t("common.save")}</Button>}
    </form>
  );
}

export function DeleteGroupButton({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("common.delete")} question={t("clients.groups.confirmDelete")} onConfirm={() => deleteGroupAction(id)} />;
}

export function DeleteFieldButton({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("common.delete")} question={t("clients.fields.confirmDelete")} onConfirm={() => deleteCustomFieldAction(id)} />;
}
