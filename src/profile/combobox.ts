import { normalize } from '../core/match.ts';

let count = 0;
/** A text box that filters a long list as you type. */
export function combobox(input: HTMLInputElement, options: () => string[], onPick: (value: string) => void): HTMLElement {
  const list = document.createElement('ul');
  list.id = `list-${++count}`;
  list.role = 'listbox';
  list.hidden = true;
  input.role = 'combobox';
  input.autocomplete = 'off';
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');
  let active = -1;

  const close = () => {
    list.hidden = true;
    active = -1;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  };
  const mark = (index: number) => {
    const items = [...list.children] as HTMLElement[];
    if (!items.length) return;
    active = (index + items.length) % items.length;
    items.forEach((item, i) => item.setAttribute('aria-selected', String(i === active)));
    items[active].scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', items[active].id);
  };
  const open = (all: boolean) => {
    const key = all ? '' : normalize(input.value);
    const matches = options().filter((o) => normalize(o).includes(key));
    matches.sort((a, b) => Number(normalize(b).startsWith(key)) - Number(normalize(a).startsWith(key)));
    list.replaceChildren(...matches.map((text, i) => {
      const item = document.createElement('li');
      item.id = `${list.id}-${i}`;
      item.role = 'option';
      item.textContent = text;
      item.setAttribute('aria-selected', 'false');
      return item;
    }));
    active = -1;
    input.removeAttribute('aria-activedescendant');
    list.hidden = !matches.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
  };
  const pick = (value: string) => {
    input.value = value;
    close();
    onPick(value);
  };

  input.addEventListener('input', () => open(false));
  input.addEventListener('click', () => (list.hidden ? open(true) : close()));
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (list.hidden) open(true);
      mark(event.key === 'ArrowDown' ? active + 1 : active < 0 ? -1 : active - 1);
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      pick(list.children[active].textContent ?? '');
    } else if (event.key === 'Escape') close();
  });
  // mousedown keeps focus in the text box, so blur does not close the list first.
  list.addEventListener('mousedown', (event) => {
    event.preventDefault();
    const item = (event.target as HTMLElement).closest('li');
    if (item) pick(item.textContent ?? '');
  });
  return list;
}
