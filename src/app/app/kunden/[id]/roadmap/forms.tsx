"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { Alert } from "@/components/ui/feedback";
import { initialState, type ActionState } from "@/lib/action-state";
import { ROADMAP_KINDS } from "@/lib/roadmap";
import { addRoadmapItemAction, applyRoadmapTemplateAction, saveRoadmapTemplateAction } from "./actions";

function Ok({ state }: { state: ActionState }) {
  const { t } = useT();
  return <>{state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}<FormError error={state.error} /></>;
}

export function AddRoadmapItemForm({ clientId, today, library, programs, plans }: {
  clientId: string; today: string; library: { id: string; title: string }[]; programs: { id: string; name: string }[]; plans: { id: string; name: string }[];
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(addRoadmapItemAction, initialState);
  const keep = useKeepForm(action, state);
  const [kind, setKind] = useState<string>("milestone");
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="clientId" value={clientId} />
      <Ok state={state} />
      <Field label={t("roadmap.kind")}>{(p) => (
        <Select {...p} name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
          {ROADMAP_KINDS.map((k) => <option key={k} value={k}>{t(`roadmap.kinds.${k}`)}</option>)}
        </Select>
      )}</Field>
      <Field label={t("roadmap.itemTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} />}</Field>
      <Field label={t("roadmap.description")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" maxLength={2000} rows={2} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("roadmap.start")}>{(p) => <Input {...p} type="date" name="start_date" required defaultValue={today} />}</Field>
        <Field label={t("roadmap.end")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="date" name="end_date" />}</Field>
      </div>
      {kind === "content" && (
        <Field label={t("roadmap.content")} hint={t("roadmap.contentHint")}>{(p) => (
          <Select {...p} name="library_item_id" required defaultValue="">
            <option value="" disabled>{t("roadmap.choose")}</option>
            {library.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
          </Select>
        )}</Field>
      )}
      {kind === "training_block" && (
        <Field label={t("roadmap.program")} optionalLabel={t("common.optional")}>{(p) => (
          <Select {...p} name="program_id" defaultValue=""><option value="">–</option>{programs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
        )}</Field>
      )}
      {kind === "nutrition_phase" && (
        <Field label={t("roadmap.nutritionPlan")} optionalLabel={t("common.optional")}>{(p) => (
          <Select {...p} name="nutrition_plan_id" defaultValue=""><option value="">–</option>{plans.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
        )}</Field>
      )}
      <Checkbox name="visible_to_client" label={t("roadmap.visible")} defaultChecked />
      <Button type="submit" size="sm" loading={pending}>{t("roadmap.add")}</Button>
    </form>
  );
}

export function ApplyTemplateForm({ clientId, templates, today }: { clientId: string; templates: { id: string; name: string }[]; today: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(applyRoadmapTemplateAction, initialState);
  const keep = useKeepForm(action, state);
  if (!templates.length) return <p className="text-sm text-fg-3">{t("roadmap.noTemplates")}</p>;
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="clientId" value={clientId} />
      <Ok state={state} />
      <Field label={t("roadmap.template")}>{(p) => <Select {...p} name="templateId" required>{templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
      <Field label={t("roadmap.start")}>{(p) => <Input {...p} type="date" name="start" required defaultValue={today} />}</Field>
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("roadmap.apply")}</Button>
    </form>
  );
}

export function SaveTemplateForm({ clientId }: { clientId: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveRoadmapTemplateAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <input type="hidden" name="clientId" value={clientId} />
      <Ok state={state} />
      <Field label={t("roadmap.templateName")}>{(p) => <Input {...p} name="name" required maxLength={120} />}</Field>
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("roadmap.saveTemplate")}</Button>
    </form>
  );
}
