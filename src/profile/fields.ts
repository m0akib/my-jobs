import { combobox } from './combobox.ts';

export interface FieldOptions {
  kind?: 'text' | 'date' | 'datetime-local' | 'area' | 'number' | 'tel' | 'email';
  /** Makes the field a list. It may depend on other answers. */
  options?: () => string[];
  /** Allows a value that is not in the list; forms take it as "Other". */
  other?: boolean;
  show?: () => boolean;
  check?: (value: string) => string | false | undefined;
  optional?: boolean;
  hint?: string;
  wide?: boolean;
  max?: number;
  bangla?: boolean;
}
export interface Field { el: HTMLElement; update(): void; missing(): boolean; counts(): boolean }

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

export type TextKeys<T> = { [K in keyof T]: T[K] extends string ? K : never }[keyof T] & string;
let count = 0;

export function field<T extends object>(target: T, key: TextKeys<T>, label: string, o: FieldOptions, changed: () => void): Field {
  const id = `${key}-${++count}`;
  const read = () => target[key] as string;
  const store = (value: string) => { (target as Record<string, unknown>)[key] = value; };
  const long = !!o.options && (o.other || o.options().length > 12 || o.options().length === 0);

  const control = o.options && !long ? h('select') : o.kind === 'area' ? h('textarea', { rows: 3 }) : h('input');
  control.id = id;
  if (control instanceof HTMLInputElement) {
    // Numbers stay text: IDs and phone numbers can start with zero and must not scroll-change.
    control.type = o.options || o.kind === 'number' ? 'text' : (o.kind ?? 'text') as string;
    if (o.kind === 'number') control.inputMode = 'decimal';
  }
  if (o.max && !(control instanceof HTMLSelectElement)) control.maxLength = o.max;
  if (o.bangla) control.lang = 'bn';

  const note = h('p', { className: 'note', id: `${id}-note` });
  control.setAttribute('aria-describedby', note.id);
  const caption = h('label', { htmlFor: id }, label);
  if (o.optional) caption.append(h('span', { className: 'optional' }, ' optional'));
  const el = h('div', { className: o.wide ? 'field wide' : 'field' }, caption);

  let touched = !!read();
  const problem = () => {
    const value = read();
    if (!value) return '';
    if (o.options && !o.other && !o.options().includes(value)) return 'Choose one from the list';
    return (o.check && o.check(value)) || '';
  };
  const showNote = () => {
    const text = touched ? problem() : '';
    note.textContent = text || o.hint || '';
    note.classList.toggle('error', !!text);
    control.setAttribute('aria-invalid', String(!!text));
  };
  const set = (value: string) => { store(value.trim()); showNote(); changed(); };

  control.addEventListener(control instanceof HTMLSelectElement ? 'change' : 'input', () => set(control.value));
  control.addEventListener('blur', () => { touched = true; showNote(); });

  if (long) {
    const list = combobox(control as HTMLInputElement, o.options!, (value) => { touched = true; set(value); });
    el.append(h('div', { className: 'combo' }, control, list));
  } else el.append(control);
  el.append(note);

  let known: string[] = [];
  const update = () => {
    el.hidden = !!o.show && !o.show();
    if (o.options) {
      const next = o.options();
      if (next.join('|') !== known.join('|')) {
        // A choice from the old list no longer applies, such as an upazila after the district changes.
        if (known.includes(read()) && !next.includes(read())) store('');
        known = next;
        if (control instanceof HTMLSelectElement) {
          control.replaceChildren(h('option', { value: '' }, 'Select'), ...next.map((t) => h('option', { value: t }, t)));
        }
      }
    }
    if (document.activeElement !== control || control instanceof HTMLSelectElement) control.value = read();
    showNote();
  };
  return { el, update, counts: () => !el.hidden && !o.optional, missing: () => !el.hidden && (read() ? !!problem() : !o.optional) };
}
