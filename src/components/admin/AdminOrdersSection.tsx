import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { escapeCsvCell, formatDateTime, formatINR, formatOrderCode } from '../../lib/utils';
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type AdminOrderView,
  type OrderStatus,
} from '../../types/database';

interface AdminOrdersSectionProps {
  orders: AdminOrderView[];
  onRefresh: () => Promise<void>;
  onNotify: (text: string, kind: 'ok' | 'error') => void;
}

export const AdminOrdersSection: React.FC<AdminOrdersSectionProps> = ({
  orders,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [draftStatuses, setDraftStatuses] = useState<Record<string, OrderStatus>>({});
  const [busyId, setBusyId] = useState('');
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const fromMs = fromDate ? new Date(`${fromDate}T00:00:00`).getTime() : null;
    const toMs = toDate ? new Date(`${toDate}T23:59:59.999`).getTime() : null;

    return orders.filter((order) => {
      const createdMs = new Date(order.created_at).getTime();
      if (fromMs !== null && createdMs < fromMs) return false;
      if (toMs !== null && createdMs > toMs) return false;
      if (!q) return true;

      const code = formatOrderCode(order.order_number).toLowerCase();
      const itemText = order.shop_orders
        .flatMap((so) => so.items.map((i) => i.name.toLowerCase()))
        .join(' ');
      return (
        code.includes(q) ||
        order.customer_name.toLowerCase().includes(q) ||
        order.customer_phone.includes(q) ||
        order.hostel.toLowerCase().includes(q) ||
        order.delivery_slot.toLowerCase().includes(q) ||
        itemText.includes(q)
      );
    });
  }, [orders, search, fromDate, toDate]);

  async function handleSaveStatus(shopOrderId: string, nextStatus: OrderStatus) {
    if (!supabase) return;
    setBusyId(shopOrderId);
    setMsg(null);
    try {
      const { error } = await supabase.rpc('update_shop_order_status', {
        p_shop_order_id: shopOrderId,
        p_status: nextStatus,
      });
      if (error) throw error;
      setDraftStatuses((prev) => {
        const copy = { ...prev };
        delete copy[shopOrderId];
        return copy;
      });
      await onRefresh();
      setMsg({ text: `Order status saved as ${ORDER_STATUS_LABELS[nextStatus]}.`, kind: 'ok' });
      onNotify(`Order status saved as ${ORDER_STATUS_LABELS[nextStatus]}.`, 'ok');
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Could not update status.';
      setMsg({ text, kind: 'error' });
      onNotify(text, 'error');
    } finally {
      setBusyId('');
    }
  }

  function handleExportCsv() {
    const headers = [
      'Order Code',
      'Created At',
      'Customer Name',
      'Phone',
      'Hostel',
      'Delivery Slot',
      'Items',
      'Subtotal',
      'Delivery Fee',
      'Platform Fee',
      'Total',
      'Status',
    ];

    const rows = filtered.map((o) => {
      const itemsSummary = o.shop_orders
        .flatMap((so) =>
          so.items.map(
            (i) => `${i.name} x${i.quantity} (${(Number(i.unit_price) * i.quantity).toFixed(2)})`,
          ),
        )
        .join('; ');
      const statusSummary = o.shop_orders
        .map((so) => `${ORDER_STATUS_LABELS[so.status]}`)
        .join(', ');

      return [
        formatOrderCode(o.order_number),
        o.created_at,
        o.customer_name,
        o.customer_phone,
        o.hostel,
        o.delivery_slot,
        itemsSummary,
        Number(o.subtotal).toFixed(2),
        Number(o.delivery_fee).toFixed(2),
        Number(o.platform_fee).toFixed(2),
        Number(o.total).toFixed(2),
        statusSummary,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campuscart-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="stack">
      <div className="card">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <label>
            Search
            <input
              type="search"
              placeholder="Order code, name, phone, item"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label>
            From date
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>
          <label>
            To date
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setSearch('');
              setFromDate('');
              setToDate('');
            }}
          >
            Clear
          </button>
          <button type="button" className="warn" onClick={handleExportCsv} disabled={!filtered.length}>
            Export CSV
          </button>
        </div>
      </div>

      {msg ? (
        <div className={msg.kind === 'error' ? 'notice error' : 'notice ok'} role="status">
          {msg.text}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="card">No orders match your filters.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Hostel and slot</th>
                <th>Items</th>
                <th>Fees and total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((order) => (
                <tr key={order.id}>
                  <td>
                    <b>{formatOrderCode(order.order_number)}</b>
                    <div className="muted">{formatDateTime(order.created_at)}</div>
                  </td>
                  <td>
                    <div>
                      <b>{order.customer_name}</b>
                    </div>
                    <div>{order.customer_phone}</div>
                  </td>
                  <td>
                    <div>{order.hostel}</div>
                    <div className="muted">{order.delivery_slot}</div>
                  </td>
                  <td>
                    {order.shop_orders.flatMap((so) =>
                      so.items.map((item) => (
                        <div key={item.id}>
                          {item.name} x {item.quantity}{' '}
                          <span className="muted">
                            ({formatINR(Number(item.unit_price) * item.quantity)})
                          </span>
                        </div>
                      )),
                    )}
                  </td>
                  <td>
                    <div>Subtotal: {formatINR(Number(order.subtotal))}</div>
                    <div>Delivery: {formatINR(Number(order.delivery_fee))}</div>
                    <div>Platform: {formatINR(Number(order.platform_fee))}</div>
                    <div>
                      <b>Total: {formatINR(Number(order.total))}</b>
                    </div>
                  </td>
                  <td>
                    <div className="stack" style={{ gap: 8 }}>
                      {order.shop_orders.map((so) => {
                        const selectedStatus = draftStatuses[so.id] ?? so.status;
                        const changed = selectedStatus !== so.status;
                        return (
                          <div key={so.id} className="stack" style={{ gap: 6 }}>
                            {order.shop_orders.length > 1 ? (
                              <div className="muted" style={{ fontSize: '0.78rem' }}>
                                {so.shop_name}
                              </div>
                            ) : null}
                            <select
                              aria-label={`Status for ${formatOrderCode(order.order_number)}`}
                              value={selectedStatus}
                              disabled={busyId === so.id}
                              onChange={(e) => {
                                const val = e.target.value as OrderStatus;
                                setDraftStatuses((prev) => ({ ...prev, [so.id]: val }));
                              }}
                              style={{ minWidth: 150 }}
                            >
                              {ORDER_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {ORDER_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>
                            {changed ? (
                              <div className="inline-actions">
                                <button
                                  type="button"
                                  className="sm"
                                  disabled={busyId === so.id}
                                  onClick={() => void handleSaveStatus(so.id, selectedStatus)}
                                >
                                  {busyId === so.id ? 'Saving...' : 'Save'}
                                </button>
                                <button
                                  type="button"
                                  className="ghost sm"
                                  disabled={busyId === so.id}
                                  onClick={() =>
                                    setDraftStatuses((prev) => {
                                      const copy = { ...prev };
                                      delete copy[so.id];
                                      return copy;
                                    })
                                  }
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
