import React, { useState } from 'react';
import { ConfirmModal } from '../ConfirmModal';
import { getCategoryImage } from '../../lib/emoji';
import { uploadMediaImage } from '../../lib/mediaUpload';
import { supabase } from '../../lib/supabase';
import type { CampusOffer, Category } from '../../types/database';

interface AdminOffersSectionProps {
  offers: CampusOffer[];
  categories: Category[];
  tableMissing: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (text: string, kind: 'ok' | 'error') => void;
}

interface OfferForm {
  id: string | null;
  title: string;
  text: string;
  image_url: string;
  category_id: string;
  sort_order: string;
  active: boolean;
}

export const AdminOffersSection: React.FC<AdminOffersSectionProps> = ({
  offers,
  categories,
  tableMissing,
  onRefresh,
  onNotify,
}) => {
  const emptyForm = (): OfferForm => ({
    id: null,
    title: '',
    text: '',
    image_url: '',
    category_id: '',
    sort_order: String(offers.length + 1),
    active: true,
  });

  const [form, setForm] = useState<OfferForm>(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CampusOffer | null>(null);

  if (tableMissing) {
    return (
      <div className="notice error">
        The <code>campus_offers</code> table has not been created yet. Run{' '}
        <code>supabase/migrations/006_campus_offers.sql</code> in your Supabase SQL Editor, then
        click <b>Refresh data</b>.
      </div>
    );
  }

  function startEdit(o: CampusOffer) {
    setMsg(null);
    setForm({
      id: o.id,
      title: o.title,
      text: o.text || '',
      image_url: o.image_url || '',
      category_id: o.category_id || '',
      sort_order: String(o.sort_order),
      active: o.active,
    });
    window.scrollTo({ top: 0 });
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setMsg(null);
    try {
      const publicUrl = await uploadMediaImage(file, 'banners');
      setForm((p) => ({ ...p, image_url: publicUrl }));
      setMsg({ text: 'Offer image uploaded. Save to apply.', kind: 'ok' });
    } catch (err) {
      setMsg({
        text: err instanceof Error ? err.message : 'Image upload failed.',
        kind: 'error',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setMsg(null);

    if (!form.title.trim()) {
      setMsg({ text: 'Enter an offer title.', kind: 'error' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        text: form.text.trim(),
        image_url: form.image_url.trim() || null,
        category_id: form.category_id || null,
        sort_order: Number.isFinite(Number(form.sort_order)) ? parseInt(form.sort_order, 10) : 0,
        active: form.active,
      };
      if (form.id) {
        const { data, error } = await supabase
          .from('campus_offers')
          .update(payload)
          .eq('id', form.id)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Offer was not saved.');
        setMsg({ text: 'Campus offer updated and saved.', kind: 'ok' });
        onNotify('Campus offer updated and saved.', 'ok');
      } else {
        const { data, error } = await supabase
          .from('campus_offers')
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Offer was not added.');
        setMsg({ text: 'Campus offer added and saved.', kind: 'ok' });
        onNotify('Campus offer added and saved.', 'ok');
      }
      setForm(emptyForm());
      await onRefresh();
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Could not save campus offer.';
      setMsg({ text, kind: 'error' });
      onNotify(text, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleMove(index: number, delta: -1 | 1) {
    if (!supabase) return;
    const swapIndex = index + delta;
    if (swapIndex < 0 || swapIndex >= offers.length) return;
    const current = offers[index];
    const target = offers[swapIndex];
    const [r1, r2] = await Promise.all([
      supabase.from('campus_offers').update({ sort_order: target.sort_order }).eq('id', current.id),
      supabase.from('campus_offers').update({ sort_order: current.sort_order }).eq('id', target.id),
    ]);
    if (r1.error || r2.error) {
      setMsg({ text: r1.error?.message || r2.error?.message || 'Reorder failed.', kind: 'error' });
      return;
    }
    await onRefresh();
  }

  async function handleToggleActive(o: CampusOffer) {
    if (!supabase) return;
    const { error } = await supabase
      .from('campus_offers')
      .update({ active: !o.active })
      .eq('id', o.id);
    if (error) {
      setMsg({ text: error.message, kind: 'error' });
      return;
    }
    const text = `Offer is now ${!o.active ? 'visible' : 'hidden'}.`;
    setMsg({ text, kind: 'ok' });
    onNotify(text, 'ok');
    await onRefresh();
  }

  async function handleConfirmDelete() {
    if (!supabase || !deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const { error } = await supabase.from('campus_offers').delete().eq('id', target.id);
    if (error) {
      setMsg({ text: error.message, kind: 'error' });
      return;
    }
    if (form.id === target.id) setForm(emptyForm());
    setMsg({ text: 'Campus offer removed.', kind: 'ok' });
    onNotify('Campus offer removed.', 'ok');
    await onRefresh();
  }

  const getCat = (id: string | null) =>
    id ? categories.find((c) => c.id === id) : undefined;

  return (
    <div className="stack">
      <div className="notice" style={{ margin: 0 }}>
        These compact cards appear under <b>Campus Offers</b> (below Popular Products). Leave the
        image blank to automatically show the linked category illustration. Use the{' '}
        <b>Banners</b> tab separately for the top auto-sliding advertising banners.
      </div>

      <form className="card stack" onSubmit={handleSave}>
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
          {form.id ? 'Edit campus offer' : 'Add campus offer'}
        </h2>
        <div className="form-grid">
          <label>
            Title
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              required
            />
          </label>
          <label>
            Linked category
            <select
              value={form.category_id}
              onChange={(e) => setForm((p) => ({ ...p, category_id: e.target.value }))}
            >
              <option value="">None</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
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
        <label>
          Description text
          <input
            type="text"
            value={form.text}
            onChange={(e) => setForm((p) => ({ ...p, text: e.target.value }))}
          />
        </label>
        <div className="form-grid">
          <label>
            Image URL (optional, square works best)
            <input
              type="url"
              placeholder="https://..."
              value={form.image_url}
              onChange={(e) => setForm((p) => ({ ...p, image_url: e.target.value }))}
            />
          </label>
          <label>
            Upload offer image (JPG, PNG, WebP, max 5 MB)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileChange(e)}
              disabled={uploading}
            />
          </label>
        </div>
        {form.image_url ? (
          <img src={form.image_url} alt="Offer preview" className="img-preview" />
        ) : null}
        <label className="inline-check">
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
          />
          Visible in store
        </label>
        <div className="form-actions">
          <button type="submit" disabled={saving || uploading}>
            {saving ? 'Saving...' : form.id ? 'Save changes' : 'Add offer'}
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
              <th>Preview</th>
              <th>Offer</th>
              <th>Category</th>
              <th>Order</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {offers.map((o, idx) => {
              const cat = getCat(o.category_id);
              const thumb = o.image_url || getCategoryImage(cat?.name, cat?.icon);
              return (
                <tr key={o.id}>
                  <td>
                    {thumb ? (
                      <img src={thumb} alt={o.title} className="img-preview" />
                    ) : (
                      <span className="muted">None</span>
                    )}
                  </td>
                  <td>
                    <b>{o.title}</b>
                    {o.text ? <div className="muted">{o.text}</div> : null}
                  </td>
                  <td>{cat?.name || 'None'}</td>
                  <td>
                    <div className="inline-actions">
                      <span>{o.sort_order}</span>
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
                        disabled={idx === offers.length - 1}
                        onClick={() => void handleMove(idx, 1)}
                      >
                        Down
                      </button>
                    </div>
                  </td>
                  <td>
                    <span className={o.active ? 'tag ok' : 'tag'}>
                      {o.active ? 'Visible' : 'Hidden'}
                    </span>
                  </td>
                  <td>
                    <div className="inline-actions">
                      <button type="button" className="ghost sm" onClick={() => startEdit(o)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="ghost sm"
                        onClick={() => void handleToggleActive(o)}
                      >
                        {o.active ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        className="danger sm"
                        onClick={() => setDeleteTarget(o)}
                      >
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove campus offer?"
        message={`Are you sure you want to remove "${deleteTarget?.title || ''}"?`}
        confirmLabel="Remove"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
