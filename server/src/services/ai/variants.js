export const GRAMMAR_VARIANTS = [
  { id: 'basic', label: 'Basic Correction' },
  { id: 'professional', label: 'Professional' },
  { id: 'natural', label: 'Natural' },
  { id: 'simple', label: 'Simple English' },
];

export const SUMMARY_VARIANTS = [
  { id: 'short', label: 'Short Summary' },
  { id: 'detailed', label: 'Detailed Summary' },
  { id: 'bullets', label: 'Bullet Summary' },
  { id: 'simple', label: 'Simple Summary' },
  { id: 'academic', label: 'Academic Summary' },
];

export const VARIANTS_BY_ACTION = {
  grammar: GRAMMAR_VARIANTS.map((variant) => variant.id),
  summarize: SUMMARY_VARIANTS.map((variant) => variant.id),
};

export function variantOrDefault(action, variant) {
  const allowed = VARIANTS_BY_ACTION[action] ?? [];
  return allowed.includes(variant) ? variant : (allowed[0] ?? null);
}

export function variantLabel(action, variant) {
  const list = action === 'grammar' ? GRAMMAR_VARIANTS : SUMMARY_VARIANTS;
  return list.find((entry) => entry.id === variantOrDefault(action, variant))?.label ?? '';
}
