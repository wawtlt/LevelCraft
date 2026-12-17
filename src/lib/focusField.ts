/**
 * Focuses (and selects the text of) a field after React has rendered it, e.g. the title of a
 * note that was just created. Fields are found by their data-testid.
 */
export function focusField(testId: string): void {
  requestAnimationFrame(() => {
    const element = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-testid="${testId}"]`);
    element?.focus();
    element?.select();
  });
}
