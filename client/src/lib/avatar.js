// Curated built-in avatar gallery. Mirrors server/src/services/avatars.js; each id
// maps to a local SVG in client/public/avatars/.
export const AVATARS = [
  { id: 'orbit', label: 'Orbit', style: 'Minimal geometric' },
  { id: 'ripple', label: 'Ripple', style: 'Professional abstract' },
  { id: 'ember', label: 'Ember', style: 'Minimal geometric' },
  { id: 'prism', label: 'Prism', style: 'Professional abstract' },
  { id: 'nova', label: 'Nova', style: 'Modern illustrated' },
  { id: 'kai', label: 'Kai', style: 'Modern illustrated' },
  { id: 'mira', label: 'Mira', style: 'Friendly illustrated' },
  { id: 'leo', label: 'Leo', style: 'Friendly illustrated' },
  { id: 'sage', label: 'Sage', style: 'Minimal geometric' },
  { id: 'dune', label: 'Dune', style: 'Professional abstract' },
  { id: 'bloom', label: 'Bloom', style: 'Friendly illustrated' },
  { id: 'atlas', label: 'Atlas', style: 'Modern illustrated' },
  { id: 'lumen', label: 'Lumen', style: 'Professional abstract' },
  { id: 'echo', label: 'Echo', style: 'Minimal geometric' },
  { id: 'ivy', label: 'Ivy', style: 'Friendly illustrated' },
  { id: 'sky', label: 'Sky', style: 'Modern illustrated' },
];

export function findAvatar(id) {
  return AVATARS.find((avatar) => avatar.id === id) ?? null;
}

export function avatarSrc(id) {
  return findAvatar(id) ? `/avatars/${id}.svg` : null;
}

export function initials(name = '') {
  return (
    String(name)
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('') || '?'
  );
}
