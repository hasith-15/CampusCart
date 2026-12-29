import React, { useState } from 'react';
import { ConfirmModal } from '../ConfirmModal';
import { supabase } from '../../lib/supabase';
import type { Shop, StaffRole } from '../../types/database';

export interface AuthUserOption {
  user_id: string;
  email: string;
  role: StaffRole | null;
  created_at: string;
}

interface AdminShopsSectionProps {
  shops: Shop[];
  authUsers: AuthUserOption[];
  onRefresh: () => Promise<void>;
  onNotify: (text: string, kind: 'ok' | 'error') => void;
}

export const AdminShopsSection: React.FC<AdminShopsSectionProps> = ({
  shops,
  authUsers,
  onRefresh,
  onNotify,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Shop | null>(null);

  function resetForm() {
    setEditingId(null);
    setName('');
    setOwnerId('');
    setActive(true);
  }

  function startEdit(s: Shop) {
    setMsg(null);
    setEditingId(s.id);
    setName(s.name);
    setOwnerId(s.owner_id || '');
    setActive(s.active);
    window.scrollTo({ top: 0 });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setMsg(null);

    if (name.trim().length < 2) {
      setMsg({ text: 'Enter a shop name (at least 2 characters).', kind: 'error' });
      return;
    }

    setSaving(true);
    try {
      // Ensure selected owner has a staff_role before linking shops.owner_id FK
      if (ownerId) {
        const userOpt = authUsers.find((u) => u.user_id === ownerId);
        if (userOpt && !userOpt.role) {
          const { error: roleErr } = await supabase.rpc('admin_set_staff_role', {
            p_user_id: ownerId,
            p_role: 'shop',
          });
          if (roleErr) throw roleErr;
        }
      }

      const payload = {
        name: name.trim(),
        owner_id: ownerId || null,
        active,
      };

      if (editingId) {
        const { data, error } = await supabase
          .from('shops')
          .update(payload)
          .eq('id', editingId)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Shop was not saved.');
        setMsg({ text: 'Shop updated and saved.', kind: 'ok' });
        onNotify('Shop updated and saved.', 'ok');
      } else {
        const { data, error } = await supabase
          .from('shops')
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Shop was not added.');
        setMsg({ text: 'Shop added and saved.', kind: 'ok' });
        onNotify('Shop added and saved.', 'ok');
      }

      resetForm();
      await onRefresh();
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Could not save shop.';
      setMsg({ text, kind: 'error' });
      onNotify(text, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!supabase || !deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const { error } = await supabase.from('shops').delete().eq('id', target.id);
    if (error) {
      setMsg({
        text:
          error.message.includes('foreign key') || error.message.includes('violates')
            ? 'Hide this shop instead of deleting it because products or orders reference it.'
            : error.message,
        kind: 'error',
      });
      return;
    }
    if (editingId === target.id) resetForm();
    setMsg({ text: `${target.name} removed.`, kind: 'ok' });
    await onRefresh();
  }

  const ownerEmail = (id: string | null) =>
    id ? authUsers.find((u) => u.user_id === id)?.email || id : 'Unassigned';

  return (
    <div className="stack">
      <div className="notice">
        To add a shop owner, first create their email and password account in Supabase
        Authentication, then select them here. Linking an owner grants the <b>shop</b> role
        automatically.
      </div>

      <form className="card stack" onSubmit={handleSave}>
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{editingId ? 'Edit shop' : 'Add shop'}</h2>
        <div className="form-grid">
          <label>
            Shop name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
          <label>
            Owner account
            <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              <option value="">Unassigned</option>
              {authUsers.map((u) => (
                <option key={u.user_id} value={u.user_id}>
                  {u.email} {u.role ? `(${u.role})` : '(no role yet)'}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="inline-check">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
          />
          Active
        </label>

        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : editingId ? 'Save changes' : 'Add shop'}
          </button>
          {editingId ? (
            <button type="button" className="ghost" onClick={resetForm}>
              Cancel edit
            </button>
          ) : null}
        </div>
      </form>

      {msg ? (
        <div className={msg.kind === 'error' ? 'notice error' : 'notice ok'} role="status">
          {msg.text}
        </div>
      ) : null}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Shop</th>
              <th>Owner</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {shops.map((s) => (
              <tr key={s.id}>
                <td>
                  <b>{s.name}</b>
                </td>
                <td>{ownerEmail(s.owner_id)}</td>
                <td>
                  <span className={s.active ? 'tag ok' : 'tag'}>
                    {s.active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td>
                  <div className="inline-actions">
                    <button type="button" className="ghost sm" onClick={() => startEdit(s)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="danger sm"
                      onClick={() => setDeleteTarget(s)}
                    >
                      Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove shop?"
        message={`Are you sure you want to remove "${deleteTarget?.name || ''}"?`}
        confirmLabel="Remove"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
