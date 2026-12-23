import { findOption } from './match.ts';

export type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
export interface Issue { label: string; reason: string; el: HTMLElement }
export const FILLED = 'data-autofilled';

export const isVisible = (el: HTMLElement) => el.getClientRects().length > 0;
export const isControl = (el: Element | null): el is Control =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;

export function labelOf(el: HTMLElement): string {
  const label = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('.form-group')?.querySelector('label');
  const text = label?.textContent?.replace(/[*:]/g, '').replace(/^\s*\d+\s*[).]/, '').replace(/\s+/g, ' ').trim();
  return text || el.getAttribute('name') || 'Unnamed field';
}

/** Sets values the way a person would, so the page's own change handlers run. */
export class Filler {
  readonly reviewing: boolean = false;
  readonly issues: Issue[] = [];
  readonly filled = new Set<Control>();
  private root: ParentNode;
  constructor(root: ParentNode) { this.root = root; }

  find(name: string): Control | null {
    const el = this.root.querySelector(`[name="${CSS.escape(name)}"]:not([type="hidden"])`);
    return isControl(el) ? el : null;
  }
  issue(el: HTMLElement, reason: string, label = labelOf(el)) {
    this.issues.push({ el, reason, label });
  }
  private commit(el: Control, value: string) {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  protected done(el: Control, label?: string) {
    this.filled.add(el);
    el.setAttribute(FILLED, '');
    if (!el.validity.valid) this.issue(el, el.validationMessage || 'The form does not accept this value', label);
  }

  /** Fields this form does not have, or has hidden or locked, are not errors. */
  text(el: Control | null, value: string, label?: string) {
    if (!el || !value || el.disabled || !isVisible(el)) return;
    const max = 'maxLength' in el && el.maxLength > 0 ? el.maxLength : Infinity;
    if (value.length > max) return this.issue(el, `Too long: this form allows ${max} characters`, label);
    this.commit(el, value);
    if (el.value !== value) return this.issue(el, 'The form did not accept this value', label);
    this.done(el, label);
  }

  /** With `other`, a value missing from the list goes into the form's "Other" box. */
  async select(el: Control | null, value: string, other?: () => Control | null) {
    if (!el || !value || el.disabled || !isVisible(el)) return;
    if (!(el instanceof HTMLSelectElement)) return this.text(el, value);
    // Some sites load dependent lists over the network.
    for (let i = 0; i < 15 && el.options.length < 2; i++) await new Promise((r) => setTimeout(r, 100));
    const options = [...el.options];
    const index = findOption(options, value);
    if (index >= 0) {
      this.commit(el, options[index].value);
      return this.done(el);
    }
    const otherIndex = other ? findOption(options, 'Other') : -1;
    if (otherIndex >= 0) {
      this.commit(el, options[otherIndex].value);
      const box = other!();
      if (box && isVisible(box)) {
        this.done(el);
        this.text(box, value, labelOf(el));
        return this.issue(el, `"${value}" is not in the list, so it was entered as Other`);
      }
    }
    // Never leave an earlier or half-made choice behind.
    this.commit(el, '');
    this.issue(el, `"${value}" is not in this form's list`);
  }

  toggle(el: Control | null, on: boolean) {
    if (el instanceof HTMLInputElement && !el.disabled && el.checked !== on) el.click();
  }
}

/** Walks the same fields as the Filler, but only compares them. */
export class Checker extends Filler {
  override readonly reviewing = true;
  private same(el: Control, a: string, b: string) {
    if (el.type === 'number' && a && b) return Number(a) === Number(b);
    // Teletalk capitalises names when it validates the form.
    return a.trim().toLowerCase() === b.trim().toLowerCase();
  }
  private differs(el: Control, shown: string, wanted: string, label?: string) {
    this.issue(el, shown ? `The form has "${shown}". Your profile has "${wanted}".` : `Empty here. Your profile has "${wanted}".`, label);
  }
  private skip = (el: Control | null, value: string) => !el || !value || !isVisible(el) || (el.disabled && !el.value);

  override text(el: Control | null, value: string, label?: string) {
    if (this.skip(el, value)) return;
    if (this.same(el!, el!.value, value)) this.filled.add(el!);
    else this.differs(el!, el!.value, value, label);
  }
  override async select(el: Control | null, value: string, other?: () => Control | null) {
    if (this.skip(el, value)) return;
    if (!(el instanceof HTMLSelectElement)) return this.text(el, value);
    const options = [...el.options];
    const index = findOption(options, value);
    if (index >= 0 && options[index].value === el.value) return void this.filled.add(el);
    const box = index < 0 ? other?.() : null;
    if (box && isVisible(box)) return this.text(box, value, labelOf(el));
    this.differs(el, el.value && el.selectedOptions[0].text.trim(), value);
  }
  override toggle(el: Control | null, on: boolean) {
    if (el instanceof HTMLInputElement && !el.disabled && el.checked !== on) {
      this.issue(el, on ? 'Not ticked, but your profile has details for it' : 'Ticked, but not in your profile');
    }
  }
}
