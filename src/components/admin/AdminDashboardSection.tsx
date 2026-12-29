import React, { useMemo } from 'react';
import { formatDateTime, formatINR, formatOrderCode, isSameLocalDay } from '../../lib/utils';
import { ORDER_STATUS_LABELS, type AdminOrderView } from '../../types/database';

interface AdminDashboardSectionProps {
  orders: AdminOrderView[];
  onGoToOrders: () => void;
}

export const AdminDashboardSection: React.FC<AdminDashboardSectionProps> = ({
  orders,
  onGoToOrders,
}) => {
  const stats = useMemo(() => {
    const todayOrders = orders.filter((o) => isSameLocalDay(o.created_at));
    let sales = 0;
    let deliveryFees = 0;
    let platformFees = 0;

    for (const o of todayOrders) {
      const allCancelled =
        o.shop_orders.length > 0 && o.shop_orders.every((so) => so.status === 'cancelled');
      if (allCancelled) continue;
      sales += Number(o.total);
      deliveryFees += Number(o.delivery_fee);
      platformFees += Number(o.platform_fee);
    }

    return {
      todayCount: todayOrders.length,
      sales,
      deliveryFees,
      platformFees,
      recent: orders.slice(0, 8),
    };
  }, [orders]);

  return (
    <div className="stack">
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Today's orders</div>
          <div className="stat-val">{stats.todayCount}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Today's sales</div>
          <div className="stat-val">{formatINR(stats.sales)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Today's delivery fees</div>
          <div className="stat-val">{formatINR(stats.deliveryFees)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Today's platform fees</div>
          <div className="stat-val">{formatINR(stats.platformFees)}</div>
        </div>
      </div>

      <section className="card stack">
        <div className="row" style={{ margin: 0 }}>
          <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Recent orders</h2>
          <button type="button" className="ghost sm" onClick={onGoToOrders}>
            View all orders
          </button>
        </div>

        {stats.recent.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            No orders placed yet.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Hostel and slot</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {stats.recent.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <b>{formatOrderCode(o.order_number)}</b>
                      <div className="muted">{formatDateTime(o.created_at)}</div>
                    </td>
                    <td>
                      <div>{o.customer_name}</div>
                      <div className="muted">{o.customer_phone}</div>
                    </td>
                    <td>
                      <div>{o.hostel}</div>
                      <div className="muted">{o.delivery_slot}</div>
                    </td>
                    <td>
                      <b>{formatINR(Number(o.total))}</b>
                    </td>
                    <td>
                      {o.shop_orders.map((so) => (
                        <div key={so.id}>
                          <span className="tag">{ORDER_STATUS_LABELS[so.status]}</span>
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
