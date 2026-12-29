import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { LineIcon } from '../components/Icons';
import { ThemeButton } from '../components/ThemeButton';
import { AdminBannersSection } from '../components/admin/AdminBannersSection';
import { AdminCategoriesSection } from '../components/admin/AdminCategoriesSection';
import { AdminCustomersSection } from '../components/admin/AdminCustomersSection';
import { AdminDashboardSection } from '../components/admin/AdminDashboardSection';
import { AdminOffersSection } from '../components/admin/AdminOffersSection';
import { AdminOrdersSection } from '../components/admin/AdminOrdersSection';
import { AdminProductsSection } from '../components/admin/AdminProductsSection';
import { AdminSettingsSection } from '../components/admin/AdminSettingsSection';
import { AdminShopsSection, type AuthUserOption } from '../components/admin/AdminShopsSection';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_SETTINGS } from '../lib/fallbackData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ThemeMode } from '../lib/theme';
import type {
  AdminCustomerSummary,
  AdminOrderView,
  Banner,
  CampusOffer,
  Category,
  OrderItemRecord,
  OrderRecord,
  Product,
  Settings,
  Shop,
  ShopOrderRecord,
} from '../types/database';

type AdminTab =
  | 'dashboard'
  | 'orders'
  | 'customers'
  | 'products'
  | 'categories'
  | 'banners'
  | 'offers'
  | 'shops'
  | 'settings';

const ADMIN_TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'orders', label: 'Orders' },
  { id: 'customers', label: 'Customers' },
  { id: 'products', label: 'Products' },
  { id: 'categories', label: 'Categories' },
  { id: 'banners', label: 'Banners' },
  { id: 'offers', label: 'Campus Offers' },
  { id: 'shops', label: 'Shops' },
  { id: 'settings', label: 'Settings' },
];

interface AdminPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({ theme, onToggleTheme }) => {
  const { session, role, loading, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [orders, setOrders] = useState<AdminOrderView[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [offers, setOffers] = useState<CampusOffer[]>([]);
  const [offersTableMissing, setOffersTableMissing] = useState(false);
  const [shops, setShops] = useState<Shop[]>([]);
  const [authUsers, setAuthUsers] = useState<AuthUserOption[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toast, setToast] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);

  const notify = useCallback((text: string, kind: 'ok' | 'error') => {
    setToast({ text, kind });
  }, []);

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    setRefreshing(true);
    setErrorMsg('');
    try {
      const [
        ordRes,
        soRes,
        oiRes,
        prodRes,
        catRes,
        banRes,
        offRes,
        shopRes,
        setRes,
        custRes,
        usersRes,
      ] = await Promise.all([
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('shop_orders').select('*'),
        supabase.from('order_items').select('*'),
        supabase.from('products').select('*').order('name', { ascending: true }),
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
        supabase.from('banners').select('*').order('sort_order', { ascending: true }),
        supabase.from('campus_offers').select('*').order('sort_order', { ascending: true }),
        supabase.from('shops').select('*').order('name', { ascending: true }),
        supabase.from('settings').select('*').eq('id', 1).maybeSingle(),
        supabase.rpc('admin_list_customers'),
        supabase.rpc('admin_list_auth_users'),
      ]);

      for (const r of [ordRes, soRes, oiRes, prodRes, catRes, banRes, shopRes, setRes]) {
        if (r.error) throw r.error;
      }

      const shopRows = (shopRes.data as Shop[]) || [];
      const shopNameById = new Map(shopRows.map((s) => [s.id, s.name]));

      const itemRows = (oiRes.data as OrderItemRecord[]) || [];
      const itemsByShopOrder = new Map<string, OrderItemRecord[]>();
      for (const item of itemRows) {
        const list = itemsByShopOrder.get(item.shop_order_id) || [];
        list.push(item);
        itemsByShopOrder.set(item.shop_order_id, list);
      }

      const shopOrderRows = (soRes.data as ShopOrderRecord[]) || [];
      const shopOrdersByOrder = new Map<string, AdminOrderView['shop_orders']>();
      for (const so of shopOrderRows) {
        const list = shopOrdersByOrder.get(so.order_id) || [];
        list.push({
          id: so.id,
          shop_id: so.shop_id,
          shop_name: shopNameById.get(so.shop_id) || 'Shop',
          status: so.status,
          items: itemsByShopOrder.get(so.id) || [],
        });
        shopOrdersByOrder.set(so.order_id, list);
      }

      const orderViews: AdminOrderView[] = ((ordRes.data as OrderRecord[]) || []).map((o) => ({
        ...o,
        shop_orders: shopOrdersByOrder.get(o.id) || [],
      }));

      setOrders(orderViews);
      setShops(shopRows);
      setProducts(((prodRes.data as Product[]) || []).map((p) => ({ ...p, price: Number(p.price) })));
      setCategories((catRes.data as Category[]) || []);
      setBanners((banRes.data as Banner[]) || []);

      if (offRes.error) {
        setOffers([]);
        setOffersTableMissing(true);
      } else {
        setOffers((offRes.data as CampusOffer[]) || []);
        setOffersTableMissing(false);
      }

      if (setRes.data) {
        const s = setRes.data as Settings;
        setSettings({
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
        });
      }

      if (!custRes.error && Array.isArray(custRes.data)) {
        setCustomers(custRes.data as AdminCustomerSummary[]);
      }
      if (!usersRes.error && Array.isArray(usersRes.data)) {
        setAuthUsers(usersRes.data as AuthUserOption[]);
      }
      setHasLoadedOnce(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!loading && session && role === 'admin') {
      void loadAll();
    }
  }, [loading, session, role, loadAll]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(id);
  }, [toast]);

  if (!isSupabaseConfigured) {
    return (
      <main className="page-card">
        <div className="card stack">
          <h1 style={{ margin: 0 }}>Admin panel</h1>
          <p className="muted">Configure Supabase in .env to use the admin panel.</p>
          <Link to="/" className="btn">
            Back to storefront
          </Link>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="page-card">
        <div className="card">Checking access...</div>
      </main>
    );
  }

  if (!session || role !== 'admin') {
    return <Navigate to="/admin/login" replace />;
  }

  const activeLabel = ADMIN_TABS.find((t) => t.id === activeTab)?.label || 'Dashboard';

  function selectTab(tab: AdminTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    setToast(null);
  }

  return (
    <div className="admin-shell">
      <div className="admin-mobile-bar">
        <span className="brand" style={{ fontSize: 16 }}>
          <BrandMark small />
          CampusCart Admin
        </span>
        <div className="inline-actions">
          <ThemeButton theme={theme} onToggle={onToggleTheme} />
          <button
            type="button"
            className="ghost sm"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle admin menu"
          >
            <LineIcon name="Menu" className="icon-sm" />
            Menu
          </button>
        </div>
      </div>

      <aside className={mobileMenuOpen ? 'admin-sidebar open' : 'admin-sidebar'}>
        <div className="side-brand">
          <BrandMark small />
          CampusCart Admin
        </div>
        {ADMIN_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={activeTab === tab.id ? 'side-link active' : 'side-link'}
            onClick={() => selectTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}

        <div className="side-footer">
          <div className="muted" style={{ fontSize: '0.78rem', wordBreak: 'break-word' }}>
            {session.user.email}
          </div>
          <Link className="btn ghost sm" to="/">
            View store
          </Link>
          <ThemeButton theme={theme} onToggle={onToggleTheme} />
          <button type="button" className="ghost sm" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-header">
          <h1>{activeLabel}</h1>
          <button
            type="button"
            className="ghost sm"
            disabled={refreshing}
            onClick={() => void loadAll()}
          >
            {refreshing ? 'Refreshing...' : 'Refresh data'}
          </button>
        </div>

        {errorMsg ? <div className="notice error">{errorMsg}</div> : null}

        {toast ? (
          <div
            className={toast.kind === 'error' ? 'notice error' : 'notice ok'}
            role="status"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
          >
            <span>{toast.text}</span>
            <button type="button" className="ghost sm" onClick={() => setToast(null)}>
              Dismiss
            </button>
          </div>
        ) : null}

        {!hasLoadedOnce ? (
          <p className="muted">Loading...</p>
        ) : activeTab === 'dashboard' ? (
          <AdminDashboardSection orders={orders} onGoToOrders={() => selectTab('orders')} />
        ) : activeTab === 'orders' ? (
          <AdminOrdersSection orders={orders} onRefresh={loadAll} onNotify={notify} />
        ) : activeTab === 'customers' ? (
          <AdminCustomersSection customers={customers} />
        ) : activeTab === 'products' ? (
          <AdminProductsSection
            products={products}
            categories={categories}
            shops={shops}
            onRefresh={loadAll}
            onNotify={notify}
          />
        ) : activeTab === 'categories' ? (
          <AdminCategoriesSection
            categories={categories}
            onRefresh={loadAll}
            onNotify={notify}
          />
        ) : activeTab === 'banners' ? (
          <AdminBannersSection
            banners={banners}
            categories={categories}
            onRefresh={loadAll}
            onNotify={notify}
          />
        ) : activeTab === 'offers' ? (
          <AdminOffersSection
            offers={offers}
            categories={categories}
            tableMissing={offersTableMissing}
            onRefresh={loadAll}
            onNotify={notify}
          />
        ) : activeTab === 'shops' ? (
          <AdminShopsSection
            shops={shops}
            authUsers={authUsers}
            onRefresh={loadAll}
            onNotify={notify}
          />
        ) : (
          <AdminSettingsSection
            settings={settings}
            onRefresh={loadAll}
            onNotify={notify}
          />
        )}
      </main>
    </div>
  );
};
