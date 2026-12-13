"use client";

import { startTransition, useEffect, useRef, type FormEvent } from "react";

/**
 * React 19 setzt ein Formular mit `action={…}` nach JEDER Server Action zurück – auch wenn sie mit
 * Fehler endet. Dann sind alle Eingaben weg, und die Fehlermeldung steht unter Feldern mit alten Werten.
 * Dieser Hook sendet per onSubmit (ohne automatisches Zurücksetzen) und leert das Formular nur nach
 * Erfolg (`state.ok`), außer `resetOnSuccess` ist false. `action` bleibt für Browser ohne JavaScript gesetzt.
 */
export function useKeepForm<S extends { ok?: boolean }>(
  formAction: (form: FormData) => void,
  state: S,
  { resetOnSuccess = true }: { resetOnSuccess?: boolean } = {},
) {
  const ref = useRef<HTMLFormElement>(null);
  const submitted = useRef(false);
  useEffect(() => {
    if (submitted.current && state.ok && resetOnSuccess) ref.current?.reset();
    submitted.current = false;
  }, [state, resetOnSuccess]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    submitted.current = true;
    startTransition(() => formAction(fd));
  };
  return { ref, action: formAction, onSubmit };
}
