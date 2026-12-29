import React, { useState } from 'react';
import { ConfirmModal } from '../ConfirmModal';
import { ICON_KEYS } from '../Icons';
import { getCategoryEmoji, getCategoryImage } from '../../lib/emoji';
import { supabase } from '../../lib/supabase';
import type { Category } from '../../types/database';

interface AdminCategoriesSectionProps {
  categories: Category[];
  onRefresh: () => Promise<void>;
  onNotify: (text: string, kind: 'ok' | 'error') => void;
}

interface CatForm {
  id: string | null;
  name: string;
  icon: string;
  sort_order: string;
  active: boolean;
}

export const AdminCategoriesSection: React.FC<AdminCategoriesSectionProps> = ({
  categories,
  onRefresh,
  onNotify,
}) => {
  const emptyForm = (): CatForm => ({
    id: null,
    name: '',
    icon: 'Box',
    sort_order: String(categories.length + 1),
    active: true,
  });

  const [form, setForm] = useState<CatForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  function startEdit(c: Category) {
    setMsg(null);
    setForm({
      id: c.id,
      name: c.name,
      icon: c.icon,
      sort_order: String(c.sort_order),
      active: c.active,
    });
    window.scrollTo({ top: 0 });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setMsg(null);

    if (!form.name.trim()) {
      setMsg({ text: 'Enter a category name.', kind: 'error' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        icon: form.icon,
        sort_order: Number.isFinite(Number(form.sort_order)) ? parseInt(form.sort_order, 10) : 0,
        active: form.active,
      };
      if (form.id) {
        const { data, error } = await supabase
          .from('categories')
          .update(payload)
          .eq('id', form.id)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Category was not saved.');
        setMsg({ text: 'Category updated and saved.', kind: 'ok' });
        onNotify('Category updated and saved.', 'ok');
      } else {
        const { data, error } = await supabase
          .from('categories')
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Category was not added.');
        setMsg({ text: 'Category added and saved.', kind: 'ok' });
        onNotify('Category added and saved.', 'ok');
      }
      setForm(emptyForm());
      await onRefresh();
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Could not save category.';
      setMsg({ text, kind: 'error' });
      onNotify(text, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleMove(index: number, delta: -1 | 1) {
    if (!supabase) return;
    const swapIndex = index + delta;
    if (swapIndex < 0 || swapIndex >= categories.length) return;
    const current = categories[index];
    const target = categories[swapIndex];
    setMsg(null);

    const [r1, r2] = await Promise.all([
      supabase.from('categories').update({ sort_order: target.sort_order }).eq('id', current.id),
      supabase.from('categories').update({ sort_order: current.sort_order }).eq('id', target.id),
    ]);
    if (r1.error || r2.error) {
      setMsg({ text: r1.error?.message || r2.error?.message || 'Reorder failed.', kind: 'error' });
      return;
    }
    await onRefresh();
  }

  async function handleToggleActive(c: Category) {
    if (!supabase) return;
    const { error } = await supabase.from('categories').update({ active: !c.active }).eq('id', c.id);
    if (error) {
      setMsg({ text: error.message, kind: 'error' });
      return;
    }
    setMsg({ text: `${c.name} is now ${!c.active ? 'visible' : 'hidden'}.`, kind: 'ok' });
    await onRefresh();
  }

  async function handleConfirmDelete() {
    if (!supabase || !deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setMsg(null);
    const { error } = await supabase.from('categories').delete().eq('id', target.id);
    if (error) {
      setMsg({
        text:
          error.message.includes('foreign key') || error.message.includes('violates')
            ? 'Remove or reassign products in this category before deleting it.'
            : error.message,
        kind: 'error',
      });
      return;
    }
    if (form.id === target.id) setForm(emptyForm());
    setMsg({ text: `${target.name} removed.`, kind: 'ok' });
    await onRefresh();
  }

  return (
    <div className="stack">
      <form className="card stack" onSubmit={handleSave}>
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
          {form.id ? 'Edit category' : 'Add category'}
        </h2>
        <div className="form-grid">
          <label>
            Name
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              required
            />
          </label>
          <label>
            Icon
            <select
              value={form.icon}
              onChange={(e) => setForm((p) => ({ ...p, icon: e.target.value }))}
            >
              {ICON_KEYS.map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort order
            <input
              type="number"
              value={form.sort_order}
              onChange={(e) => setForm((p) => ({ ...p, sort_order: e.target.value }))}
            />
          </label>
        </div>

        <label className="inline-check">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
          />
          Visible in store
        </label>

        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : form.id ? 'Save changes' : 'Add category'}
          </button>
          {form.id ? (
            <button type="button" className="ghost" onClick={() => setForm(emptyForm())}>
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
              <th>Icon</th>
              <th>Name</th>
              <th>Order</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c, idx) => (
              <tr key={c.id}>
                <td>
                  {getCategoryImage(c.name, c.icon) ? (
                    <img
                      src={getCategoryImage(c.name, c.icon)!}
                      alt={c.name}
                      className="cat-img-sm"
                    />
                  ) : (
                    <span style={{ fontSize: '1.5rem' }}>{getCategoryEmoji(c.name, c.icon)}</span>
                  )}
                </td>
                <td>
                  <b>{c.name}</b>
                </td>
                <td>
                  <div className="inline-actions">
                    <span>{c.sort_order}</span>
                    <button
                      type="button"
                      className="ghost sm"
                      disabled={idx === 0}
                      onClick={() => void handleMove(idx, -1)}
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      className="ghost sm"
                      disabled={idx === categories.length - 1}
                      onClick={() => void handleMove(idx, 1)}
                    >
                      Down
                    </button>
                  </div>
                </td>
                <td>
                  <span className={c.active ? 'tag ok' : 'tag'}>
                    {c.active ? 'Visible' : 'Hidden'}
                  </span>
                </td>
                <td>
                  <div className="inline-actions">
                    <button type="button" className="ghost sm" onClick={() => startEdit(c)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="ghost sm"
                      onClick={() => void handleToggleActive(c)}
                    >
                      {c.active ? 'Hide' : 'Show'}
                    </button>
                    <button
                      type="button"
                      className="danger sm"
                      onClick={() => setDeleteTarget(c)}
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
        title="Remove category?"
        message={`Are you sure you want to remove "${deleteTarget?.name || ''}"?`}
        confirmLabel="Remove"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
