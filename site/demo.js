// The practice form at the top of the page. It works like the extension: it fills empty fields and keeps yours.
const form = document.getElementById('demo');
const button = document.getElementById('fill');
const result = document.getElementById('result');
const fields = [...form.querySelectorAll('[data-fill]')];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let full = false;

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  if (full) {
    form.reset();
    fields.forEach((el) => el.classList.remove('filled'));
    full = false;
    button.textContent = 'Fill this form';
    result.textContent = 'Type something first, and it will be kept.';
    return;
  }
  button.disabled = true;
  let filled = 0;
  let kept = 0;
  for (const el of fields) {
    if (el.value) { kept++; continue; }
    el.value = el.dataset.fill;
    el.classList.add('filled');
    filled++;
    if (!calm.matches && !document.hidden) await new Promise((next) => setTimeout(next, 70));
  }
  full = true;
  result.textContent = `Filled ${filled} ${filled === 1 ? 'field' : 'fields'}${kept ? ` and kept ${kept} you typed` : ''}. The code is yours to type.`;
  button.textContent = 'Start over';
  button.disabled = false;
});

// Offer the right download first.
if (/firefox/i.test(navigator.userAgent)) {
  const [main, other] = [document.getElementById('download'), document.getElementById('other')];
  [main.href, other.href] = [other.href, main.href];
  main.textContent = 'Download for Firefox';
  other.textContent = 'Get it for Chrome or Brave';
}
