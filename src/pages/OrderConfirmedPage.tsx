import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ThemeButton } from '../components/ThemeButton';
import type { ThemeMode } from '../lib/theme';
import { formatDateTime, formatINR, formatOrderCode } from '../lib/utils';
import type { PlaceOrderConfirmation } from '../types/database';

interface OrderConfirmedPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const OrderConfirmedPage: React.FC<OrderConfirmedPageProps> = ({
  theme,
  onToggleTheme,
}) => {
  const location = useLocation();
  const state = location.state as { confirmation?: PlaceOrderConfirmation } | null;
  const confirmation = state?.confirmation;

  return (
    <>
      <nav className="topnav">
        <Link to="/" className="brand">
          <BrandMark small />
          CampusCart
        </Link>
        <div className="search-wrap" />
        <ThemeButton theme={theme} onToggle={onToggleTheme} />
        <Link className="btn ghost" to="/">
          Back to shop
        </Link>
      </nav>

      <main className="page-narrow">
        {!confirmation ? (
          <section className="card stack">
            <h1 style={{ margin: 0 }}>Order confirmation</h1>
            <p className="muted" style={{ margin: 0 }}>
              Order details are shown right after you place an order and are not stored in public
              links for privacy.
            </p>
            <div>
              <Link className="btn" to="/">
                Return to CampusCart
              </Link>
            </div>
          </section>
        ) : (
          <section className="card stack">
            <div>
              <span className="tag ok">Order placed</span>
              <h1 style={{ margin: '10px 0 4px' }}>
                Order {confirmation.code || formatOrderCode(confirmation.order_number)}
              </h1>
              <p className="muted" style={{ margin: 0 }}>
                Placed on {formatDateTime(confirmation.created_at)}. Pay cash on delivery.
              </p>
            </div>

            <div className="notice ok" role="status">
              Keep your order number handy: <b>{confirmation.code}</b>. Total payable on delivery:{' '}
              <b>{formatINR(Number(confirmation.total))}</b>.
            </div>

            <div>
              <h3 style={{ margin: '0 0 8px' }}>Delivery details</h3>
              <div className="row">
                <span className="muted">Name</span>
                <b>{confirmation.customer_name}</b>
              </div>
              <div className="row">
                <span className="muted">Phone</span>
                <b>{confirmation.customer_phone}</b>
              </div>
              <div className="row">
                <span className="muted">Hostel</span>
                <b>{confirmation.hostel}</b>
              </div>
              <div className="row">
                <span className="muted">Delivery slot</span>
                <b>{confirmation.delivery_slot}</b>
              </div>
            </div>

            <div>
              <h3 style={{ margin: '0 0 8px' }}>Items</h3>
              {confirmation.items.map((item) => (
                <div key={item.product_id} className="row">
                  <span>
                    {item.name} x {item.quantity}
                  </span>
                  <span>{formatINR(Number(item.unit_price) * item.quantity)}</span>
                </div>
              ))}
              <div className="row row-sep">
                <span>Subtotal</span>
                <span>{formatINR(Number(confirmation.subtotal))}</span>
              </div>
              <div className="row">
                <span>Delivery fee</span>
                <span>{formatINR(Number(confirmation.delivery_fee))}</span>
              </div>
              {Number(confirmation.platform_fee) > 0 ? (
                <div className="row">
                  <span>Platform fee</span>
                  <span>{formatINR(Number(confirmation.platform_fee))}</span>
                </div>
              ) : null}
              <div className="row row-sep">
                <b>Total (cash on delivery)</b>
                <b>{formatINR(Number(confirmation.total))}</b>
              </div>
            </div>

            <div className="form-actions">
              <Link className="btn" to="/">
                Place another order
              </Link>
            </div>
          </section>
        )}
      </main>
    </>
  );
};
