import React, { useMemo, useState } from 'react';
import { formatDateTime, formatINR } from '../../lib/utils';
import type { AdminCustomerSummary } from '../../types/database';

interface AdminCustomersSectionProps {
  customers: AdminCustomerSummary[];
}

export const AdminCustomersSection: React.FC<AdminCustomersSectionProps> = ({ customers }) => {
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.customer_name.toLowerCase().includes(q) ||
        c.customer_phone.includes(q) ||
        c.hostel.toLowerCase().includes(q),
    );
  }, [customers, search]);

  return (
    <div className="stack">
      <div className="card">
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <label>
            Search customers
            <input
              type="search"
              placeholder="Name, phone, hostel"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">No customers yet.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Hostel</th>
                <th>Orders</th>
                <th>Total spent</th>
                <th>Fees paid</th>
                <th>Last order</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.customer_phone}>
                  <td>
                    <b>{c.customer_name}</b>
                  </td>
                  <td>{c.customer_phone}</td>
                  <td>{c.hostel}</td>
                  <td>{c.order_count}</td>
                  <td>{formatINR(Number(c.total_spent))}</td>
                  <td>{formatINR(Number(c.total_fees))}</td>
                  <td className="muted">{formatDateTime(c.last_order_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
