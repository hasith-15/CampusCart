const ORDER_AGAIN_KEY = 'cc_order_again_ids';
const CART_KEY = 'cc_cart';
const CUSTOMER_KEY = 'cc_guest_details';

export interface GuestDetails {
  name: string;
  phone: string;
  hostel: string;
}

export function loadOrderAgainIds(): string[] {
  try {
    const raw = window.localStorage.getItem(ORDER_AGAIN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

export function saveOrderAgainIds(productIds: string[]): string[] {
  const unique = Array.from(new Set(productIds.filter(Boolean))).slice(0, 12);
  try {
    window.localStorage.setItem(ORDER_AGAIN_KEY, JSON.stringify(unique));
  } catch {
    // ignore storage errors
  }
  return unique;
}

export function loadCart(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(CART_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, number> = {};
    for (const [key, val] of Object.entries(parsed)) {
      const qty = Number(val);
      if (Number.isInteger(qty) && qty > 0 && qty <= 20) {
        clean[key] = qty;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveCart(cart: Record<string, number>): void {
  try {
    window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {
    // ignore storage errors
  }
}

export function loadGuestDetails(): GuestDetails {
  try {
    const raw = window.localStorage.getItem(CUSTOMER_KEY);
    if (!raw) return { name: '', phone: '', hostel: '' };
    const parsed = JSON.parse(raw);
    return {
      name: typeof parsed?.name === 'string' ? parsed.name : '',
      phone: typeof parsed?.phone === 'string' ? parsed.phone : '',
      hostel: typeof parsed?.hostel === 'string' ? parsed.hostel : '',
    };
  } catch {
    return { name: '', phone: '', hostel: '' };
  }
}

export function saveGuestDetails(details: GuestDetails): void {
  try {
    window.localStorage.setItem(CUSTOMER_KEY, JSON.stringify(details));
  } catch {
    // ignore storage errors
  }
}
