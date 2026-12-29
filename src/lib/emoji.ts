const CATEGORY_EMOJI_MAP: Record<string, string> = {
  snacks: '🍿',
  dairy: '🥛',
  drinks: '🧃',
  stationery: '📓',
  care: '🧴',
  zerox: '🖨️',
  box: '📦',
  bag: '🛍️',
  tag: '🏷️',
};

const CATEGORY_IMAGE_MAP: Record<string, string> = {
  snacks: '/categories/snacks.jpg',
  dairy: '/categories/dairy.jpg',
  drinks: '/categories/drinks.jpg',
  stationery: '/categories/stationery.jpg',
  care: '/categories/care.jpg',
  zerox: '/categories/zerox.jpg',
};

export function getCategoryImage(name?: string | null, icon?: string | null): string | null {
  const byName = name ? CATEGORY_IMAGE_MAP[name.trim().toLowerCase()] : undefined;
  if (byName) return byName;
  const byIcon = icon ? CATEGORY_IMAGE_MAP[icon.trim().toLowerCase()] : undefined;
  return byIcon || null;
}

const BANNER_CATEGORY_EMOJI_MAP: Record<string, string> = {
  snacks: '🍜',
  dairy: '🥛',
  drinks: '🧃',
  stationery: '📚',
  care: '🧴',
  zerox: '🖨️',
};

const PRODUCT_EMOJI_MAP: Record<string, string> = {
  'instant noodles': '🍜',
  'potato chips': '🥔',
  biscuits: '🍪',
  'milk, 500 ml': '🥛',
  'bread loaf': '🍞',
  'mango drink': '🧃',
  'cold coffee': '🥤',
  notebook: '📓',
  'pen pack': '🖊️',
  soap: '🧼',
  toothpaste: '🪥',
};

function looksLikeEmoji(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && /[^\x00-\x7F]/.test(trimmed);
}

export function getCategoryEmoji(name?: string | null, icon?: string | null): string {
  if (looksLikeEmoji(icon)) return icon!.trim();
  const byName = name ? CATEGORY_EMOJI_MAP[name.trim().toLowerCase()] : undefined;
  if (byName) return byName;
  const byIcon = icon ? CATEGORY_EMOJI_MAP[icon.trim().toLowerCase()] : undefined;
  return byIcon || '🛒';
}

export function getBannerEmoji(categoryName?: string | null, icon?: string | null): string {
  if (looksLikeEmoji(icon)) return icon!.trim();
  const key = categoryName?.trim().toLowerCase() || '';
  if (BANNER_CATEGORY_EMOJI_MAP[key]) return BANNER_CATEGORY_EMOJI_MAP[key];
  return getCategoryEmoji(categoryName, icon);
}

export function getProductEmoji(
  productName: string,
  categoryName?: string | null,
  categoryIcon?: string | null,
): string {
  const key = productName.trim().toLowerCase();
  if (PRODUCT_EMOJI_MAP[key]) return PRODUCT_EMOJI_MAP[key];
  return getCategoryEmoji(categoryName, categoryIcon);
}

export function getPackVariant(
  productName: string,
  categoryName?: string | null,
): 'snacks' | 'dairy' | 'drinks' | 'coffee' | 'stationery' | 'care' | 'default' {
  const p = productName.trim().toLowerCase();
  if (p.includes('coffee')) return 'coffee';
  const c = categoryName?.trim().toLowerCase() || '';
  if (c === 'snacks') return 'snacks';
  if (c === 'dairy') return 'dairy';
  if (c === 'drinks') return 'drinks';
  if (c === 'stationery') return 'stationery';
  if (c === 'care') return 'care';
  return 'default';
}
