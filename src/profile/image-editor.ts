import { encode, MASTER, resized, TELETALK, toDataUrl, whitenPhoto, whitenSignature, type ImageKind, type Images, type Size } from '../core/image.ts';
import { h } from './fields.ts';

const TEXT = {
  photo: { title: 'Photo', choose: 'Choose a photo', tip: 'Frame your face and shoulders. A plain wall behind you works best.', name: 'photo' },
  signature: { title: 'Signature', choose: 'Choose a signature', tip: 'Sign in dark ink on plain white paper, then photograph it in bright light.', name: 'signature' },
};

/** One picture: choose, crop, whiten, save, and download in the sizes the sites ask for. */
export function imageCard(kind: ImageKind, images: Images, save: () => Promise<void>, report: (problem: string) => void): HTMLElement {
  const text = TEXT[kind];
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const card = h('fieldset', { id: `image-${kind}` });
  const button = (label: string, run: () => unknown, className = '') => {
    const el = h('button', { type: 'button', className }, label);
    el.addEventListener('click', () => void Promise.resolve(run()).catch((error) => { console.error(error); report('That didn’t work. Try another picture.'); }));
    return el;
  };
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      edit(await createImageBitmap(file));
    } catch {
      report('That file isn’t a picture this browser can open. Choose a JPG, PNG or WEBP file.');
    }
  });

  async function download(size: Size) {
    const url = URL.createObjectURL(await resized(images[kind]!, size));
    h('a', { href: url, download: `${text.name}-${size.width}x${size.height}.jpg` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function saved() {
    const picture = images[kind];
    const sizes = kind === 'photo' ? [['Teletalk', TELETALK.photo], ['Bangladesh Bank', MASTER.photo]] as const : [['all sites', MASTER.signature]] as const;
    card.replaceChildren(
      h('legend', {}, text.title),
      picture ? h('img', { src: picture, alt: `Your saved ${text.name}`, className: `picture ${kind}` }) : h('p', { className: 'empty' }, text.tip),
      h('div', { className: 'actions' },
        button(picture ? `Change ${text.name}` : text.choose, () => input.click()),
        ...(picture ? [
          ...sizes.map(([site, s]) => button(`Download ${s.width} × ${s.height} for ${site}`, () => download(s))),
          button('Remove', async () => {
            if (!confirm(`Remove your saved ${text.name}?`)) return;
            delete images[kind];
            saved();
            await save();
          }, 'quiet'),
        ] : [])),
      input);
  }

  function edit(bitmap: ImageBitmap) {
    const { width, height, maxKb } = MASTER[kind];
    const canvas = h('canvas', { width, height, className: `picture ${kind}`, tabIndex: 0 });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${text.title} preview. Drag, or use the arrow keys, to move it.`);
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    let turns = 0, zoom = 1, x = 0, y = 0, frame = 0;

    const slider = (label: string, min: number, max: number, value: number, step: number, change: (v: number) => void) => {
      const range = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), value: String(value) });
      range.addEventListener('input', () => { change(Number(range.value)); draw(); });
      return h('label', { className: 'slider' }, label, range);
    };
    // Photos start filling the frame; signatures start fully visible.
    const fit = () => {
      const [w, tall] = turns % 2 ? [bitmap.height, bitmap.width] : [bitmap.width, bitmap.height];
      const [a, b] = [width / w, height / tall];
      return kind === 'photo' ? Math.max(a, b) : Math.min(a, b);
    };
    let strength = kind === 'photo' ? 36 : 165;
    const white = h('input', { type: 'checkbox', checked: kind === 'signature' });
    const strengthSlider = kind === 'photo'
      ? slider('Background removal', 8, 90, strength, 1, (v) => { strength = v; })
      : slider('Paper whitening', 90, 230, 320 - strength, 1, (v) => { strength = 320 - v; });
    const paint = () => {
      frame = 0;
      strengthSlider.hidden = !white.checked;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, width, height);
      g.imageSmoothingQuality = 'high';
      g.translate(width / 2 + x, height / 2 + y);
      g.rotate((turns * Math.PI) / 2);
      g.scale(fit() * zoom, fit() * zoom);
      g.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
      if (!white.checked) return;
      const picture = g.getImageData(0, 0, width, height);
      if (kind === 'photo') whitenPhoto(picture.data, width, height, strength);
      else whitenSignature(picture.data, strength);
      g.putImageData(picture, 0, 0);
    };
    const draw = () => { frame ||= requestAnimationFrame(paint); };
    white.addEventListener('change', draw);

    canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId));
    canvas.addEventListener('pointermove', (e) => {
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      const ratio = width / canvas.clientWidth;
      x += e.movementX * ratio;
      y += e.movementY * ratio;
      draw();
    });
    canvas.addEventListener('keydown', (e) => {
      const move = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
      if (!move) return;
      e.preventDefault();
      x += move[0] * 5;
      y += move[1] * 5;
      draw();
    });

    card.replaceChildren(
      h('legend', {}, text.title),
      canvas,
      h('p', { className: 'note' }, 'Drag the picture to position it.'),
      slider('Zoom', -1, 2.5, 0, 0.01, (v) => { zoom = 2 ** v; }),
      h('label', { className: 'check' }, white, 'Make the background white'),
      strengthSlider,
      ...(kind === 'photo' ? [h('p', { className: 'note' }, 'This works on plain walls. For a busy background, use ',
        h('a', { href: 'https://erecruitment.bb.org.bd/onlineapp/resizer.php', target: '_blank', rel: 'noreferrer' }, 'Bangladesh Bank’s background remover'), ' first.')] : []),
      h('div', { className: 'actions' },
        button(`Save ${text.name}`, async () => {
          if (frame) { cancelAnimationFrame(frame); paint(); }
          images[kind] = await toDataUrl(await encode(canvas, maxKb));
          bitmap.close();
          saved();
          await save();
        }, 'primary'),
        button('Rotate', () => { turns = (turns + 1) % 4; x = y = 0; draw(); }),
        button('Cancel', () => { bitmap.close(); saved(); }, 'quiet')),
      input);
    paint();
    canvas.focus();
  }
  saved();
  return card;
}
