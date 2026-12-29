import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ThemeButton } from '../components/ThemeButton';
import {
  getBannerEmoji,
  getCategoryEmoji,
  getCategoryImage,
  getPackVariant,
  getProductEmoji,
} from '../lib/emoji';
import {
  DEFAULT_SETTINGS,
  PREVIEW_BANNERS,
  PREVIEW_CATEGORIES,
  PREVIEW_PRODUCTS,
} from '../lib/fallbackData';
import {
  loadCart,
  loadGuestDetails,
  loadOrderAgainIds,
  saveCart,
  saveGuestDetails,
  saveOrderAgainIds,
} from '../lib/storage';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ThemeMode } from '../lib/theme';
import {
  buildZeroxWhatsAppUrl,
  calculateDeliveryFee,
  calculateZeroxEstimate,
  formatINR,
  getDeliveryFeeNote,
  isValidIndianPhone,
  normalizeIndianPhone,
} from '../lib/utils';
import type {
  Banner,
  Category,
  PlaceOrderConfirmation,
  Product,
  Settings,
} from '../types/database';

interface StorefrontPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const StorefrontPage: React.FC<StorefrontPageProps> = ({ theme, onToggleTheme }) => {
  const navigate = useNavigate();
  const picksRef = useRef<HTMLElement | null>(null);
  const zeroxRef = useRef<HTMLElement | null>(null);

  const [banners, setBanners] = useState<Banner[]>(isSupabaseConfigured ? [] : PREVIEW_BANNERS);
  const [categories, setCategories] = useState<Category[]>(
    isSupabaseConfigured ? [] : PREVIEW_CATEGORIES,
  );
  const [products, setProducts] = useState<Product[]>(
    isSupabaseConfigured ? [] : PREVIEW_PRODUCTS,
  );
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [loadError, setLoadError] = useState<string>('');

  const [query, setQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>('');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [zeroxOpen, setZeroxOpen] = useState(false);

  // Zerox inputs
  const [copies, setCopies] = useState<number>(1);
  const [pages, setPages] = useState<number>(1);
  const [printType, setPrintType] = useState<'bw' | 'color'>('bw');
  const [zeroxMsg, setZeroxMsg] = useState(
    'WhatsApp will open. Attach your file there and press send.',
  );

  // Cart & order again
  const [cart, setCart] = useState<Record<string, number>>(() => loadCart());
  const [orderAgainIds, setOrderAgainIds] = useState<string[]>(() => loadOrderAgainIds());

  // Guest checkout form
  const initialGuest = useMemo(() => loadGuestDetails(), []);
  const [customerName, setCustomerName] = useState(initialGuest.name);
  const [customerPhone, setCustomerPhone] = useState(initialGuest.phone);
  const [hostel, setHostel] = useState(initialGuest.hostel);
  const [deliverySlot, setDeliverySlot] = useState(DEFAULT_SETTINGS.delivery_slots[0] || '');
  const [websiteHoneypot, setWebsiteHoneypot] = useState('');
  const [placing, setPlacing] = useState(false);
  const [cartMsg, setCartMsg] = useState<{ text: string; kind: 'error' | 'ok' | 'info' } | null>(
    null,
  );

  useEffect(() => {
    saveCart(cart);
  }, [cart]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    let mounted = true;
    const client = supabase;

    async function loadStorefront() {
      setLoading(true);
      setLoadError('');
      try {
        const [banRes, catRes, prodRes, setRes] = await Promise.all([
          client
            .from('banners')
            .select('id, title, text, image_url, category_id, sort_order, active')
            .eq('active', true)
            .order('sort_order', { ascending: true }),
          client
            .from('categories')
            .select('id, name, icon, sort_order, active')
            .eq('active', true)
            .order('sort_order', { ascending: true }),
          client
            .from('products')
            .select(
              'id, shop_id, category_id, name, description, image_url, price, in_stock, active, suggested',
            )
            .eq('active', true)
            .order('name', { ascending: true }),
          client.from('settings').select('*').eq('id', 1).maybeSingle(),
        ]);

        if (!mounted) return;
        if (banRes.error) throw banRes.error;
        if (catRes.error) throw catRes.error;
        if (prodRes.error) throw prodRes.error;
        if (setRes.error) throw setRes.error;

        setBanners((banRes.data as Banner[]) || []);
        setCategories((catRes.data as Category[]) || []);
        setProducts(
          ((prodRes.data as Product[]) || []).map((p) => ({ ...p, price: Number(p.price) })),
        );

        if (setRes.data) {
          const s = setRes.data as Settings;
          const loadedSettings: Settings = {
            id: 1,
            whatsapp_number: s.whatsapp_number || DEFAULT_SETTINGS.whatsapp_number,
            bw_rate: Number(s.bw_rate ?? DEFAULT_SETTINGS.bw_rate),
            color_rate: Number(s.color_rate ?? DEFAULT_SETTINGS.color_rate),
            delivery_fee: Number(s.delivery_fee ?? DEFAULT_SETTINGS.delivery_fee),
            platform_fee: Number(s.platform_fee ?? DEFAULT_SETTINGS.platform_fee),
            delivery_slots:
              Array.isArray(s.delivery_slots) && s.delivery_slots.length > 0
                ? s.delivery_slots
                : DEFAULT_SETTINGS.delivery_slots,
            hostels:
              Array.isArray(s.hostels) && s.hostels.length > 0
                ? s.hostels
                : DEFAULT_SETTINGS.hostels,
          };
          setSettings(loadedSettings);
          setDeliverySlot((prev) =>
            loadedSettings.delivery_slots.includes(prev) ? prev : loadedSettings.delivery_slots[0],
          );
          setHostel((prev) => (loadedSettings.hostels.includes(prev) ? prev : ''));
        }
      } catch (err) {
        if (!mounted) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load the store right now.',
        );
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void loadStorefront();
    return () => {
      mounted = false;
    };
  }, []);

  const categoryById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const c of categories) map.set(c.id, c);
    return map;
  }, [categories]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return products.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (categoryById.get(p.category_id)?.name || '').toLowerCase().includes(q),
      );
    }
    if (activeCategoryId) {
      return products.filter((p) => p.category_id === activeCategoryId);
    }
    if (showAllProducts) {
      return products;
    }
    const suggested = products.filter((p) => p.suggested);
    return suggested.length > 0 ? suggested.slice(0, 5) : products.slice(0, 5);
  }, [products, query, activeCategoryId, showAllProducts, categoryById]);

  const orderAgainProducts = useMemo(
    () =>
      orderAgainIds
        .map((id) => productById.get(id))
        .filter((p): p is Product => Boolean(p && p.active)),
    [orderAgainIds, productById],
  );

  const cartEntries = useMemo(() => {
    const entries: Array<{ product: Product; quantity: number }> = [];
    for (const [productId, qty] of Object.entries(cart)) {
      const product = productById.get(productId);
      if (product && qty > 0) {
        entries.push({ product, quantity: qty });
      }
    }
    return entries;
  }, [cart, productById]);

  const totalCount = useMemo(
    () => cartEntries.reduce((sum, item) => sum + item.quantity, 0),
    [cartEntries],
  );

  const subtotal = useMemo(
    () => cartEntries.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [cartEntries],
  );

  const deliveryFee = calculateDeliveryFee(totalCount);
  const deliveryFeeNote = getDeliveryFeeNote(totalCount);
  const platformFee = cartEntries.length > 0 ? settings.platform_fee : 0;
  const grandTotal = subtotal + deliveryFee + platformFee;

  const zeroxEst = calculateZeroxEstimate(
    copies,
    pages,
    printType,
    settings.bw_rate,
    settings.color_rate,
  );
  const waData = buildZeroxWhatsAppUrl(
    settings.whatsapp_number,
    zeroxEst.copies,
    zeroxEst.pages,
    printType,
    zeroxEst.total,
  );

  const sectionTitle = useMemo(() => {
    if (query.trim()) return 'Search results';
    if (activeCategoryId) return categoryById.get(activeCategoryId)?.name || 'Category';
    if (showAllProducts) return 'All Products';
    return 'Popular Products';
  }, [query, activeCategoryId, showAllProducts, categoryById]);

  function addToCart(productId: string) {
    const product = productById.get(productId);
    if (!product || !product.in_stock) return;
    setCartMsg(null);
    setCart((prev) => {
      const current = prev[productId] || 0;
      if (current >= 20) {
        setCartMsg({ text: 'Maximum 20 per item in one order.', kind: 'info' });
        return prev;
      }
      return { ...prev, [productId]: current + 1 };
    });
  }

  function removeOne(productId: string) {
    setCartMsg(null);
    setCart((prev) => {
      const next = (prev[productId] || 0) - 1;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  }

  function handleCategoryClick(cat: Category) {
    if (cat.name.toLowerCase() === 'zerox') {
      setZeroxOpen((prev) => {
        const next = !prev;
        if (next) {
          setTimeout(() => zeroxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 0);
        }
        return next;
      });
      return;
    }
    setZeroxOpen(false);
    setQuery('');
    setShowAllProducts(false);
    setActiveCategoryId((prev) => (prev === cat.id ? '' : cat.id));
    setTimeout(() => picksRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  }

  function handleBannerClick(categoryId: string | null) {
    if (!categoryId) return;
    const cat = categoryById.get(categoryId);
    if (!cat) return;
    handleCategoryClick(cat);
  }

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setCartMsg(null);

    if (websiteHoneypot.trim().length > 0) {
      setCartMsg({ text: 'Unable to submit order.', kind: 'error' });
      return;
    }

    if (cartEntries.length === 0) {
      setCartMsg({ text: 'Add at least one item first.', kind: 'error' });
      return;
    }

    const trimmedName = customerName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      setCartMsg({ text: 'Enter your name (2 to 80 characters).', kind: 'error' });
      return;
    }

    if (!isValidIndianPhone(customerPhone)) {
      setCartMsg({ text: 'Enter a valid 10-digit mobile number.', kind: 'error' });
      return;
    }

    if (!hostel) {
      setCartMsg({ text: 'Choose your hostel to continue.', kind: 'error' });
      return;
    }

    if (!deliverySlot) {
      setCartMsg({ text: 'Choose a delivery slot to continue.', kind: 'error' });
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setCartMsg({
        text: 'Preview mode only: add your Supabase URL and anon key in .env to place real orders.',
        kind: 'info',
      });
      return;
    }

    const normalizedPhone = normalizeIndianPhone(customerPhone);
    const itemsPayload = cartEntries.map((entry) => ({
      product_id: entry.product.id,
      quantity: entry.quantity,
    }));

    setPlacing(true);
    try {
      const { data, error } = await supabase.rpc('place_order', {
        p_items: itemsPayload,
        p_customer_name: trimmedName,
        p_customer_phone: normalizedPhone,
        p_hostel: hostel,
        p_delivery_slot: deliverySlot,
      });

      if (error) {
        setCartMsg({ text: error.message || 'Could not place order.', kind: 'error' });
        return;
      }

      const confirmation = data as PlaceOrderConfirmation;
      const savedIds = saveOrderAgainIds([
        ...cartEntries.map((entry) => entry.product.id),
        ...orderAgainIds,
      ]);
      setOrderAgainIds(savedIds);
      saveGuestDetails({ name: trimmedName, phone: normalizedPhone, hostel });
      setCart({});
      saveCart({});

      navigate('/order-confirmed', { state: { confirmation } });
    } catch (err) {
      setCartMsg({
        text: err instanceof Error ? err.message : 'Could not place order.',
        kind: 'error',
      });
    } finally {
      setPlacing(false);
    }
  }

  function renderProductCard(product: Product) {
    const cat = categoryById.get(product.category_id);
    const emoji = getProductEmoji(product.name, cat?.name, cat?.icon);
    const variant = getPackVariant(product.name, cat?.name);
    const qtyInCart = cart[product.id] || 0;

    return (
      <article key={product.id} className={product.in_stock ? 'product-card' : 'product-card oos'}>
        <div className="product-art">
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} loading="lazy" />
          ) : (
            <div className={`pack ${variant}`} aria-hidden="true">
              {emoji}
            </div>
          )}
        </div>
        <h3>{product.name}</h3>
        {product.description ? <p className="product-desc">{product.description}</p> : null}
        <div className="product-price">{formatINR(product.price)}</div>
        {!product.in_stock ? (
          <button type="button" className="add-btn" disabled>
            Out of stock
          </button>
        ) : qtyInCart > 0 ? (
          <div className="card-stepper">
            <button
              type="button"
              onClick={() => removeOne(product.id)}
              aria-label={`Remove one ${product.name}`}
            >
              -
            </button>
            <span>{qtyInCart} in cart</span>
            <button
              type="button"
              disabled={qtyInCart >= 20}
              onClick={() => addToCart(product.id)}
              aria-label={`Add one ${product.name}`}
            >
              +
            </button>
          </div>
        ) : (
          <button type="button" className="add-btn" onClick={() => addToCart(product.id)}>
            Add to Cart
          </button>
        )}
      </article>
    );
  }

  return (
    <div className="page">
      {/* Header matching reference template */}
      <header className="site-header">
        <a
          className="brand"
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setQuery('');
            setActiveCategoryId('');
            setShowAllProducts(false);
            setZeroxOpen(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <BrandMark />
          CampusCart
        </a>

        <label className="search-bar">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            id="q"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (e.target.value.trim()) {
                setZeroxOpen(false);
              }
            }}
            placeholder="Search for products..."
            aria-label="Search products"
          />
        </label>

        <nav className="nav-links" aria-label="Primary">
          <a href="#top" className="active">
            Home
          </a>
          <a href="#categories">Categories</a>
          <a href="#about">About</a>
        </nav>

        <div className="header-actions">
          <ThemeButton theme={theme} onToggle={onToggleTheme} />
          <a className="cart-btn" href="#cart" aria-label={`Cart with ${totalCount} items`}>
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="9" cy="20" r="1.5" />
              <circle cx="18" cy="20" r="1.5" />
              <path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L21.5 8H6" />
            </svg>
            <span>Cart</span>
            <span id="n" className={totalCount > 0 ? 'cart-count' : 'cart-count empty'}>
              {totalCount}
            </span>
          </a>
        </div>
      </header>

      <main id="top">
        {!isSupabaseConfigured ? (
          <div className="notice">
            Preview mode: connect Supabase by copying <code>.env.example</code> to{' '}
            <code>.env</code> and running the SQL migrations in <code>supabase/migrations</code>.
          </div>
        ) : null}

        {loadError ? <div className="notice error">{loadError}</div> : null}

        {/* Hero section */}
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">Campus Convenience Store</div>
            <h1>
              Your campus
              <br />
              essentials,
              <br />
              <span>one cart away</span>
            </h1>
            <p>
              Snacks, drinks, stationery and more. Ordered in seconds and delivered to your hostel
              slot.
            </p>
            <button
              type="button"
              className="primary-cta"
              onClick={() => picksRef.current?.scrollIntoView({ behavior: 'smooth' })}
            >
              Shop Now
              <span aria-hidden="true">&rarr;</span>
            </button>
          </div>

          <div className="hero-art" aria-label="CampusCart shopping essentials">
            <div className="art-snack">
              <span>Chips</span>
              <small>CLASSIC</small>
            </div>
            <div className="art-drink">Cola</div>
            <div className="art-bag">
              <div className="art-cap" aria-hidden="true">
                🎓
              </div>
              <div>CampusCart</div>
            </div>
            <div className="art-pencil" aria-hidden="true">
              &#9998;
            </div>
          </div>
        </section>

        {/* Category navigation bar */}
        <section
          className="categories-bar"
          id="categories"
          aria-label="Shop by category"
        >
          {categories.map((cat) => {
            const isZerox = cat.name.toLowerCase() === 'zerox';
            const pressed = isZerox ? zeroxOpen : activeCategoryId === cat.id && !query.trim();
            const catImg = getCategoryImage(cat.name, cat.icon);
            return (
              <button
                key={cat.id}
                type="button"
                className="category-item"
                aria-pressed={pressed}
                onClick={() => handleCategoryClick(cat)}
              >
                {catImg ? (
                  <img className="cat-img" src={catImg} alt="" loading="lazy" />
                ) : (
                  <span className="cat-emoji" aria-hidden="true">
                    {getCategoryEmoji(cat.name, cat.icon)}
                  </span>
                )}
                <span>{cat.name}</span>
              </button>
            );
          })}
        </section>

        {/* Inline Zerox panel (no file upload, no storage) */}
        <section className="zerox-panel" id="zerox" ref={zeroxRef} hidden={!zeroxOpen}>
          <h3>Zerox and print requests</h3>
          <p className="muted" style={{ margin: 0 }}>
            Calculate your estimate and open WhatsApp. No print files are uploaded here.
          </p>
          <div className="zerox-grid">
            <label>
              Copies
              <input
                id="copies"
                type="number"
                min={1}
                max={500}
                value={copies}
                onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value, 10) || 1))}
              />
            </label>
            <label>
              Pages per copy
              <input
                id="pages"
                type="number"
                min={1}
                max={2000}
                value={pages}
                onChange={(e) => setPages(Math.max(1, parseInt(e.target.value, 10) || 1))}
              />
            </label>
            <label>
              Print type
              <select
                id="ink"
                value={printType}
                onChange={(e) => setPrintType(e.target.value === 'color' ? 'color' : 'bw')}
              >
                <option value="bw">Black and white, {formatINR(settings.bw_rate)} / page</option>
                <option value="color">Colour, {formatINR(settings.color_rate)} / page</option>
              </select>
            </label>
          </div>
          <div className="row" style={{ margin: '8px 0 12px' }}>
            <b id="est">Estimated print cost: {formatINR(zeroxEst.total)}</b>
            <a
              className="btn navy"
              id="wa"
              href={waData.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!waData.configured) {
                  e.preventDefault();
                  setZeroxMsg('The WhatsApp number has not been added in Settings yet.');
                }
              }}
            >
              Send on WhatsApp
            </a>
          </div>
          <p id="wm" role="status" className="muted" style={{ margin: 0 }}>
            {zeroxMsg}
          </p>
        </section>

        {/* Popular Products / Filtered Products */}
        <section className="section-block" id="products" ref={picksRef}>
          <div className="section-head">
            <h2 id="st">{sectionTitle}</h2>
            {query.trim() || activeCategoryId ? (
              <button
                type="button"
                className="section-link"
                onClick={() => {
                  setQuery('');
                  setActiveCategoryId('');
                  setShowAllProducts(true);
                }}
              >
                Show All &rarr;
              </button>
            ) : (
              <button
                type="button"
                className="section-link"
                onClick={() => setShowAllProducts((prev) => !prev)}
              >
                {showAllProducts ? 'Show Picks' : 'View All'} &rarr;
              </button>
            )}
          </div>

          <div className="products-grid" id="sug">
            {loading ? (
              <p className="muted">Loading products...</p>
            ) : filteredProducts.length > 0 ? (
              filteredProducts.map(renderProductCard)
            ) : (
              <p className="muted">No products match your search. Try another word.</p>
            )}
          </div>
        </section>

        {/* Live Supabase Offer Banners (preserves admin-managed banners) */}
        {banners.length > 0 ? (
          <section className="section-block" aria-label="Campus Offers">
            <div className="section-head">
              <h2>Campus Offers</h2>
            </div>
            <div className="offers-grid">
              {banners.map((banner) => {
                const cat = banner.category_id ? categoryById.get(banner.category_id) : undefined;
                return (
                  <article key={banner.id} className="offer-card">
                    <div>
                      <h3>{banner.title}</h3>
                      {banner.text ? <p>{banner.text}</p> : null}
                      {cat ? (
                        <button
                          type="button"
                          className="ghost sm"
                          onClick={() => handleBannerClick(banner.category_id)}
                        >
                          Shop {cat.name}
                        </button>
                      ) : null}
                    </div>
                    <div className="offer-thumb" aria-hidden="true">
                      {banner.image_url ? (
                        <img src={banner.image_url} alt={banner.title} loading="lazy" />
                      ) : getCategoryImage(cat?.name, cat?.icon) ? (
                        <img
                          className="cat-thumb-img"
                          src={getCategoryImage(cat?.name, cat?.icon)!}
                          alt=""
                          loading="lazy"
                        />
                      ) : (
                        getBannerEmoji(cat?.name, cat?.icon)
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Order Again (browser localStorage IDs resolved against live products) */}
        {orderAgainProducts.length > 0 ? (
          <section className="section-block" aria-label="Order again">
            <div className="section-head">
              <h2>Order Again</h2>
            </div>
            <div className="products-grid" id="again">
              {orderAgainProducts.map(renderProductCard)}
            </div>
          </section>
        ) : null}

        {/* Cart & Guest Checkout */}
        <section className="section-block" id="cart">
          <div className="section-head">
            <h2>Your Cart</h2>
            <span className="muted">Cash on delivery</span>
          </div>

          <div className="checkout-card">
            <div className="checkout-col" id="items">
              <h3>Order summary</h3>
              {cartEntries.length === 0 ? (
                <p className="muted" style={{ marginTop: 0 }}>
                  Your cart is empty. Add items above to place an order.
                </p>
              ) : (
                <>
                  {cartEntries.map(({ product, quantity }) => (
                    <div key={product.id} className="row">
                      <span>
                        {product.name}{' '}
                        <span className="muted">({formatINR(product.price * quantity)})</span>
                      </span>
                      <span className="qty-controls">
                        <button
                          type="button"
                          onClick={() => removeOne(product.id)}
                          aria-label={`Remove one ${product.name}`}
                        >
                          -
                        </button>
                        <span>{quantity}</span>
                        <button
                          type="button"
                          disabled={!product.in_stock || quantity >= 20}
                          onClick={() => addToCart(product.id)}
                          aria-label={`Add one ${product.name}`}
                        >
                          +
                        </button>
                      </span>
                    </div>
                  ))}
                  <div className="row row-sep">
                    <span className="muted">Subtotal</span>
                    <span>{formatINR(subtotal)}</span>
                  </div>
                  <div className="row">
                    <span className="muted">
                      Delivery fee {deliveryFeeNote ? `(${deliveryFeeNote})` : ''}
                    </span>
                    <span>{formatINR(deliveryFee)}</span>
                  </div>
                  {platformFee > 0 ? (
                    <div className="row">
                      <span className="muted">Platform fee</span>
                      <span>{formatINR(platformFee)}</span>
                    </div>
                  ) : null}
                  <div className="row row-sep">
                    <b>Total (cash on delivery)</b>
                    <b>{formatINR(grandTotal)}</b>
                  </div>
                  <p className="muted" style={{ margin: '10px 0 0', fontSize: '12px' }}>
                    Delivery charges: 1 to 2 items ₹15 flat, 3 items ₹10/item (₹30), 4+ items
                    ₹6/item.
                  </p>
                </>
              )}
            </div>

            <form className="checkout-col" onSubmit={handlePlaceOrder} noValidate>
              <h3>Delivery details</h3>
              <div className="checkout-fields">
                <label>
                  Your name
                  <input
                    type="text"
                    autoComplete="name"
                    placeholder="Enter your name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    maxLength={80}
                    required
                  />
                </label>

                <label>
                  Mobile number
                  <input
                    type="tel"
                    autoComplete="tel"
                    inputMode="numeric"
                    placeholder="10-digit mobile number"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    maxLength={15}
                    required
                  />
                </label>

                <label>
                  Hostel
                  <select
                    id="hostel"
                    aria-label="Hostel"
                    value={hostel}
                    onChange={(e) => setHostel(e.target.value)}
                    required
                  >
                    <option value="">Choose your hostel</option>
                    {settings.hostels.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Delivery slot
                  <select
                    id="slot"
                    aria-label="Delivery slot"
                    value={deliverySlot}
                    onChange={(e) => setDeliverySlot(e.target.value)}
                    required
                  >
                    {settings.delivery_slots.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="honeypot" aria-hidden="true">
                  <label>
                    Website
                    <input
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={websiteHoneypot}
                      onChange={(e) => setWebsiteHoneypot(e.target.value)}
                    />
                  </label>
                </div>
              </div>

              <button
                type="submit"
                id="go"
                className="navy"
                disabled={placing}
                style={{ width: '100%' }}
              >
                {placing ? 'Placing order...' : 'Place order (cash on delivery)'}
              </button>

              {cartMsg ? (
                <p
                  id="msg"
                  role="status"
                  className={
                    cartMsg.kind === 'error'
                      ? 'notice error'
                      : cartMsg.kind === 'ok'
                        ? 'notice ok'
                        : 'notice'
                  }
                >
                  {cartMsg.text}
                </p>
              ) : null}
            </form>
          </div>
        </section>

        {/* Trust strip */}
        <section className="trust-strip" id="about" aria-label="Why CampusCart">
          <div className="trust-item">
            <span className="trust-icon" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="2" y="7" width="13" height="10" rx="2" />
                <path d="M15 10h4l3 3v4h-7v-7z" />
                <circle cx="7" cy="19" r="2" />
                <circle cx="18" cy="19" r="2" />
              </svg>
            </span>
            <span>
              Fast and Easy
              <br />
              Hostel Delivery
            </span>
          </div>

          <div className="trust-item">
            <span className="trust-icon" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3l7 4v5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V7l7-4z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </span>
            <span>
              Simple and Reliable
              <br />
              Cash on Delivery
            </span>
          </div>

          <div className="trust-item">
            <span className="trust-icon" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                <circle cx="7" cy="7" r="1.5" />
              </svg>
            </span>
            <span>
              Campus Friendly
              <br />
              Transparent Prices
            </span>
          </div>
        </section>
      </main>

      {/* Dark navy footer matching reference template */}
      <footer className="site-footer">
        <a className="brand" href="#top">
          <BrandMark small />
          CampusCart
        </a>

        <div className="footer-links">
          <a href="#top">Home</a>
          <a href="#categories">Categories</a>
          <a href="#about">About</a>
          <Link to="/privacy">Privacy policy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/shop/login">Shop login</Link>
        </div>

        <div className="footer-right">
          <span>Study · Shop · Smile</span>
          <Link to="/admin/login" className="admin-link">
            Admin panel
          </Link>
        </div>
      </footer>
    </div>
  );
};
