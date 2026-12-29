import React, { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ThemeButton } from '../components/ThemeButton';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ThemeMode } from '../lib/theme';
import { formatDateTime, formatINR, formatOrderCode } from '../lib/utils';
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type OrderStatus,
  type Product,
  type Shop,
  type ShopOrderView,
} from '../types/database';

interface ShopPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const ShopPage: React.FC<ShopPageProps> = ({ theme, onToggleTheme }) => {
  const { session, role, loading, signOut } = useAuth();
  const [tab, setTab] = useState<'orders' | 'stock'>('orders');
  const [shops, setShops] = useState<Shop[]>([]);
  const [orders, setOrders] = useState<ShopOrderView[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [busyId, setBusyId] = useState<string>('');
  const [fetching, setFetching] = useState(true);
  const [message, setMessage] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);

  const loadShopData = useCallback(async () => {
    if (!supabase || !session?.user?.id) return;
    setFetching(true);
    setMessage(null);
    try {
      let shopQuery = supabase.from('shops').select('*').order('name', { ascending: true });
      if (role !== 'admin') {
        shopQuery = shopQuery.eq('owner_id', session.user.id);
      }
      const { data: shopRows, error: shopErr } = await shopQuery;
      if (shopErr) throw shopErr;
      const myShops = (shopRows as Shop[]) || [];
      setShops(myShops);

      const { data: orderData, error: ordErr } = await supabase.rpc('get_shop_orders');
      if (ordErr) throw ordErr;
      setOrders((orderData as ShopOrderView[]) || []);

      if (myShops.length > 0) {
        const shopIds = myShops.map((s) => s.id);
        const { data: prodRows, error: prodErr } = await supabase
          .from('products')
          .select('id, shop_id, category_id, name, description, image_url, price, in_stock, active')
          .in('shop_id', shopIds)
          .order('name', { ascending: true });
        if (prodErr) throw prodErr;
        setProducts(
          ((prodRows as Product[]) || []).map((p) => ({ ...p, price: Number(p.price) })),
        );
      } else {
        setProducts([]);
      }
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : 'Unable to load shop data.',
        kind: 'error',
      });
    } finally {
      setFetching(false);
    }
  }, [session?.user?.id, role]);

  useEffect(() => {
    if (!loading && session && (role === 'shop' || role === 'admin')) {
      void loadShopData();
    }
  }, [loading, session, role, loadShopData]);

  if (!isSupabaseConfigured) {
    return (
      <main className="page-card">
        <div className="card stack">
          <h1 style={{ margin: 0 }}>Shop panel</h1>
          <p className="muted">Configure Supabase in .env to use the shop panel.</p>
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

  if (!session || (role !== 'shop' && role !== 'admin')) {
    return <Navigate to="/shop/login" replace />;
  }

  async function handleStatusChange(shopOrderId: string, nextStatus: OrderStatus) {
    if (!supabase) return;
    setBusyId(shopOrderId);
    setMessage(null);
    try {
      const { error } = await supabase.rpc('update_shop_order_status', {
        p_shop_order_id: shopOrderId,
        p_status: nextStatus,
      });
      if (error) throw error;
      setOrders((prev) =>
        prev.map((o) =>
          o.shop_order_id === shopOrderId ? { ...o, status: nextStatus } : o,
        ),
      );
      setMessage({ text: 'Order status updated.', kind: 'ok' });
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : 'Could not update status.',
        kind: 'error',
      });
    } finally {
      setBusyId('');
    }
  }

  async function handleStockToggle(product: Product) {
    if (!supabase) return;
    setBusyId(product.id);
    setMessage(null);
    try {
      const nextStock = !product.in_stock;
      const { error } = await supabase
        .from('products')
        .update({ in_stock: nextStock })
        .eq('id', product.id);
      if (error) throw error;
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, in_stock: nextStock } : p)),
      );
      setMessage({
        text: `${product.name} marked ${nextStock ? 'in stock' : 'out of stock'}.`,
        kind: 'ok',
      });
    } catch (err) {
      setMessage({
        text: err instanceof Error ? err.message : 'Could not update stock.',
        kind: 'error',
      });
    } finally {
      setBusyId('');
    }
  }

  return (
    <>
      <nav className="topnav">
        <Link to="/" className="brand">
          <BrandMark small />
          CampusCart Shop
        </Link>
        <div className="search-wrap" />
        <ThemeButton theme={theme} onToggle={onToggleTheme} />
        <button type="button" className="ghost sm" onClick={() => void signOut()}>
          Sign out
        </button>
      </nav>

      <main className="standalone-main">
        <div className="admin-header">
          <div>
            <h1>{shops.length === 1 ? shops[0].name : 'Shop orders and stock'}</h1>
            <p className="muted" style={{ margin: '4px 0 0' }}>
              Signed in as {session.user.email}
            </p>
          </div>
          <div className="inline-actions">
            <button
              type="button"
              className={tab === 'orders' ? '' : 'ghost'}
              onClick={() => setTab('orders')}
            >
              Orders ({orders.length})
            </button>
            <button
              type="button"
              className={tab === 'stock' ? '' : 'ghost'}
              onClick={() => setTab('stock')}
            >
              Stock ({products.length})
            </button>
            <button type="button" className="ghost" onClick={() => void loadShopData()}>
              Refresh
            </button>
          </div>
        </div>

        {message ? (
          <div className={message.kind === 'error' ? 'notice error' : 'notice ok'} role="status">
            {message.text}
          </div>
        ) : null}

        {shops.length === 0 && !fetching ? (
          <div className="notice">
            No shop is linked to this account yet. Ask the admin to link your account in Admin
            panel, Shops.
          </div>
        ) : null}

        {fetching ? (
          <p className="muted">Loading...</p>
        ) : tab === 'orders' ? (
          orders.length === 0 ? (
            <div className="card">No orders yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Delivery details</th>
                    <th>Items</th>
                    <th>Items total</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const itemsTotal = order.items.reduce(
                      (sum, item) => sum + Number(item.unit_price) * item.quantity,
                      0,
                    );
                    return (
                      <tr key={order.shop_order_id}>
                        <td>
                          <b>{formatOrderCode(order.order_number)}</b>
                          <div className="muted">{formatDateTime(order.created_at)}</div>
                          {shops.length > 1 ? (
                            <span className="tag" style={{ marginTop: 4 }}>
                              {order.shop_name}
                            </span>
                          ) : null}
                        </td>
                        <td>
                          <div>
                            <b>{order.customer_name}</b>
                          </div>
                          <div>{order.customer_phone}</div>
                          <div>{order.hostel}</div>
                          <div className="muted">{order.delivery_slot}</div>
                        </td>
                        <td>
                          {order.items.map((item) => (
                            <div key={item.id}>
                              {item.name} x {item.quantity} ({formatINR(Number(item.unit_price) * item.quantity)})
                            </div>
                          ))}
                        </td>
                        <td>
                          <b>{formatINR(itemsTotal)}</b>
                        </td>
                        <td>
                          <select
                            aria-label={`Status for ${formatOrderCode(order.order_number)}`}
                            value={order.status}
                            disabled={busyId === order.shop_order_id}
                            onChange={(e) =>
                              void handleStatusChange(
                                order.shop_order_id,
                                e.target.value as OrderStatus,
                              )
                            }
                            style={{ minWidth: 160 }}
                          >
                            {ORDER_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {ORDER_STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Price</th>
                  <th>Visibility</th>
                  <th>Stock</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <b>{product.name}</b>
                      {product.description ? (
                        <div className="muted">{product.description}</div>
                      ) : null}
                    </td>
                    <td>{formatINR(product.price)}</td>
                    <td>
                      <span className={product.active ? 'tag ok' : 'tag'}>
                        {product.active ? 'Visible' : 'Hidden'}
                      </span>
                    </td>
                    <td>
                      <span className={product.in_stock ? 'tag ok' : 'tag danger'}>
                        {product.in_stock ? 'In stock' : 'Out of stock'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={product.in_stock ? 'ghost sm' : 'sm'}
                        disabled={busyId === product.id}
                        onClick={() => void handleStockToggle(product)}
                      >
                        {product.in_stock ? 'Mark out of stock' : 'Mark in stock'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
};
