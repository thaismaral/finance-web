import type { CardIcon } from '@/lib/types';

/**
 * The drawings you can pick for each card (Editar cartão → Ícone).
 * (Pedra, Anel and Triângulo left the list; cards that still have them keep showing them.)
 * They are SVG text, so the same drawing is used in the app (SvgXml) and in the widget (SvgWidget).
 * All drawn on a 24 x 24 grid.
 */

export const CARD_ICONS: { value: CardIcon; label: string }[] = [
  { value: 'letters', label: 'Letras' },
  { value: 'moon', label: 'Lua' },
  { value: 'coins', label: 'Moedas' },
  { value: 'diamond', label: 'Losango' },
  { value: 'doc', label: 'Papel assinado' },
  { value: 'bank', label: 'Banco' },
  { value: 'bag', label: 'Sacola' },
  { value: 'piggy', label: 'Porquinho' },
  { value: 'wallet', label: 'Carteira' },
  { value: 'card', label: 'Cartão' },
  { value: 'sparkle', label: 'Estrelinha' },
  { value: 'heart', label: 'Coração' },
  { value: 'flower', label: 'Flor' },
  { value: 'bolt', label: 'Raio' },
  { value: 'crown', label: 'Coroa' },
  { value: 'gift', label: 'Presente' },
  { value: 'plane', label: 'Avião' },
  { value: 'house', label: 'Casinha' },
  { value: 'leaf', label: 'Folha' },
];

const stroke = (color: string, body: string, viewBox = '0 0 24 24') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

const fill = (color: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}">${body}</svg>`;

/** The drawing in that color, or undefined for "letters" (the card shows its two letters). */
export function cardIconSvg(icon: CardIcon | undefined, color: string): string | undefined {
  switch (icon) {
    case 'moon':
      return fill(color, '<path d="M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1z"/>');
    case 'stone':
      return fill(color, '<path d="M4.2 15.3C3.4 11.6 6.2 7.4 11 6.4c4.2-.9 8.6 1.2 8.9 5.3.3 4.1-3.3 7.1-7.9 7.3-4.2.2-7.1-1-7.8-3.7z"/>');
    case 'coins':
      return stroke(color, '<ellipse cx="12" cy="6.5" rx="7" ry="2.6"/><path d="M5 6.5v4c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-4"/><path d="M5 10.5v4c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-4"/>');
    case 'ring':
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="${color}" stroke-width="2.6"/><circle cx="12" cy="12" r="2.6" fill="${color}"/></svg>`;
    case 'diamond':
      return fill(color, '<rect x="6" y="6" width="12" height="12" rx="2.5" transform="rotate(45 12 12)"/>');
    case 'triangle':
      return stroke(color, '<path d="M12 4.5l8 14H4z"/>');
    case 'doc':
      return stroke(color, '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="14 3 14 9 20 9"/><polyline points="8.5 15 11 17.5 15.5 12.5"/>');
    case 'bank':
      // Drawn one unit lower on the grid, so it sits in the middle of the square.
      return stroke(color, '<path d="M3 9.5L12 4l9 5.5"/><line x1="4" y1="20" x2="20" y2="20"/><line x1="6.5" y1="11" x2="6.5" y2="17"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="17.5" y1="11" x2="17.5" y2="17"/>', '0 1 24 24');
    case 'bag':
      return stroke(color, '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>');
    case 'piggy':
      return stroke(color, `<path d="M5 11c0-3 3-5.5 7-5.5s7 2.5 7 5.5c0 1.6-.8 3-2 4v3h-2.5v-2h-5v2H7v-3.2C5.8 13.8 5 12.5 5 11z"/><path d="M19 9.5l2-1.5v4h-2"/><circle cx="15" cy="10" r=".6" fill="${color}"/><path d="M10 5.5l1-2.5 2 2"/>`);
    case 'wallet':
      return stroke(color, `<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 9h14a4 4 0 0 1 4 4"/><circle cx="16.5" cy="13.5" r="1.2" fill="${color}"/><path d="M6 6l9-3 1.5 3"/>`);
    case 'card':
      return stroke(color, `<rect x="2.5" y="5.5" width="19" height="13" rx="3"/><line x1="2.5" y1="10" x2="21.5" y2="10"/><line x1="6" y1="14.5" x2="10" y2="14.5"/>`);
    case 'sparkle':
      return stroke(color, `<path d="M12 3c.6 4.8 2.4 6.6 7.2 7.2-4.8.6-6.6 2.4-7.2 7.2-.6-4.8-2.4-6.6-7.2-7.2C9.6 9.6 11.4 7.8 12 3z"/><path d="M19 15.5c.2 1.6.8 2.2 2.4 2.4-1.6.2-2.2.8-2.4 2.4-.2-1.6-.8-2.2-2.4-2.4 1.6-.2 2.2-.8 2.4-2.4z"/>`);
    case 'heart':
      return stroke(color, `<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>`);
    case 'flower':
      return stroke(color, `<circle cx="12" cy="12" r="2.2"/><path d="M12 9.8C10 6 10.8 3.5 12 3.5s2 2.5 0 6.3zM12 14.2c2 3.8 1.2 6.3 0 6.3s-2-2.5 0-6.3zM9.8 12C6 14 3.5 13.2 3.5 12s2.5-2 6.3 0zM14.2 12c3.8-2 6.3-1.2 6.3 0s-2.5 2-6.3 0z"/>`);
    case 'bolt':
      return stroke(color, `<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6l1-8z"/>`);
    case 'crown':
      return stroke(color, `<path d="M3.5 8l4 4 4.5-6.5L16.5 12l4-4-1.5 10.5h-14z"/><line x1="5" y1="21" x2="19" y2="21"/>`);
    case 'gift':
      return stroke(color, `<rect x="3.5" y="9" width="17" height="11.5" rx="2"/><line x1="12" y1="9" x2="12" y2="20.5"/><line x1="3.5" y1="13" x2="20.5" y2="13"/><path d="M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9zM12 9c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z"/>`);
    case 'plane':
      return stroke(color, `<path d="M21 4.5L3 11l6.5 2.5L12 20l3-6.5L21 4.5z"/><line x1="9.5" y1="13.5" x2="21" y2="4.5"/>`);
    case 'house':
      return stroke(color, `<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><rect x="10" y="14" width="4" height="6"/>`);
    case 'leaf':
      return stroke(color, `<path d="M5 19C4 11 9 5 19.5 4.5 20 15 14 20 6 19z"/><path d="M5 19c3-4 6-7 10.5-10"/>`);
    default:
      return undefined;
  }
}
