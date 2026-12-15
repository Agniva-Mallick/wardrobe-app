/** After a failed save: focus (which also scrolls to) the first field marked data-invalid. */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  form?.querySelector<HTMLElement>('[data-invalid] input:not(:disabled)')?.focus();
}
