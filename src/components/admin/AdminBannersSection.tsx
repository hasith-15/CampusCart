import React, { useState } from 'react';
import { ConfirmModal } from '../ConfirmModal';
import { uploadMediaImage } from '../../lib/mediaUpload';
import { supabase } from '../../lib/supabase';
import type { Banner, Category } from '../../types/database';

interface AdminBannersSectionProps {
  banners: Banner[];
  categories: Category[];
  onRefresh: () => Promise<void>;
  onNotify: (text: string, kind: 'ok' | 'error') => void;
}

interface BannerForm {
  id: string | null;
  title: string;
  text: string;
  image_url: string;
  category_id: string;
  sort_order: string;
  active: boolean;
}

export const AdminBannersSection: React.FC<AdminBannersSectionProps> = ({
  banners,
  categories,
  onRefresh,
  onNotify,
}) => {
  const emptyForm = (): BannerForm => ({
    id: null,
    title: '',
    text: '',
    image_url: '',
    category_id: '',
    sort_order: String(banners.length + 1),
    active: true,
  });

  const [form, setForm] = useState<BannerForm>(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Banner | null>(null);

  function startEdit(b: Banner) {
    setMsg(null);
    setForm({
      id: b.id,
      title: b.title,
      text: b.text || '',
      image_url: b.image_url || '',
      category_id: b.category_id || '',
      sort_order: String(b.sort_order),
      active: b.active,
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
      setMsg({ text: 'Banner image uploaded. Save to apply.', kind: 'ok' });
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
      setMsg({ text: 'Enter a banner title.', kind: 'error' });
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
          .from('banners')
          .update(payload)
          .eq('id', form.id)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Banner was not saved.');
        setMsg({ text: 'Banner updated and saved.', kind: 'ok' });
        onNotify('Banner updated and saved.', 'ok');
      } else {
        const { data, error } = await supabase
          .from('banners')
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Banner was not added.');
        setMsg({ text: 'Banner added and saved.', kind: 'ok' });
        onNotify('Banner added and saved.', 'ok');
      }
      setForm(emptyForm());
      await onRefresh();
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Could not save banner.';
      setMsg({ text, kind: 'error' });
      onNotify(text, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleMove(index: number, delta: -1 | 1) {
    if (!supabase) return;
    const swapIndex = index + delta;
    if (swapIndex < 0 || swapIndex >= banners.length) return;
    const current = banners[index];
    const target = banners[swapIndex];
    const [r1, r2] = await Promise.all([
      supabase.from('banners').update({ sort_order: target.sort_order }).eq('id', current.id),
      supabase.from('banners').update({ sort_order: current.sort_order }).eq('id', target.id),
    ]);
    if (r1.error || r2.error) {
      setMsg({ text: r1.error?.message || r2.error?.message || 'Reorder failed.', kind: 'error' });
      return;
    }
    await onRefresh();
  }

  async function handleToggleActive(b: Banner) {
    if (!supabase) return;
    const { error } = await supabase.from('banners').update({ active: !b.active }).eq('id', b.id);
    if (error) {
      setMsg({ text: error.message, kind: 'error' });
      return;
    }
    setMsg({ text: `Banner is now ${!b.active ? 'visible' : 'hidden'}.`, kind: 'ok' });
    await onRefresh();
  }

  async function handleConfirmDelete() {
    if (!supabase || !deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const { error } = await supabase.from('banners').delete().eq('id', target.id);
    if (error) {
      setMsg({ text: error.message, kind: 'error' });
      return;
    }
    if (form.id === target.id) setForm(emptyForm());
    setMsg({ text: 'Banner removed.', kind: 'ok' });
    await onRefresh();
  }

  const catName = (id: string | null) =>
    id ? categories.find((c) => c.id === id)?.name || 'None' : 'None';

  return (
    <div className="stack">
      <div className="notice" style={{ margin: 0 }}>
        <b>Advertising Banners:</b> All visible banners appear in the auto-sliding, touch-swipe
        carousel at the top of the homepage. Use the separate <b>Campus Offers</b> tab to edit the
        offer cards below Popular Products.
      </div>

      <form className="card stack" onSubmit={handleSave}>
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
          {form.id ? 'Edit banner' : 'Add banner'}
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
          Text
          <input
            type="text"
            value={form.text}
            onChange={(e) => setForm((p) => ({ ...p, text: e.target.value }))}
          />
        </label>
        <div className="form-grid">
          <label>
            Image URL (optional)
            <input
              type="url"
              placeholder="https://..."
              value={form.image_url}
              onChange={(e) => setForm((p) => ({ ...p, image_url: e.target.value }))}
            />
          </label>
          <label>
            Upload banner image (JPG, PNG, WebP, max 5 MB)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileChange(e)}
              disabled={uploading}
            />
          </label>
        </div>
        {form.image_url ? (
          <img src={form.image_url} alt="Banner preview" className="img-preview" />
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
            {saving ? 'Saving...' : form.id ? 'Save changes' : 'Add banner'}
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
              <th>Banner</th>
              <th>Category</th>
              <th>Order</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {banners.map((b, idx) => (
              <tr key={b.id}>
                <td>
                  <b>{b.title}</b>
                  {b.text ? <div className="muted">{b.text}</div> : null}
                </td>
                <td>{catName(b.category_id)}</td>
                <td>
                  <div className="inline-actions">
                    <span>{b.sort_order}</span>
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
                      disabled={idx === banners.length - 1}
                      onClick={() => void handleMove(idx, 1)}
                    >
                      Down
                    </button>
                  </div>
                </td>
                <td>
                  <span className={b.active ? 'tag ok' : 'tag'}>
                    {b.active ? 'Visible' : 'Hidden'}
                  </span>
                </td>
                <td>
                  <div className="inline-actions">
                    <button type="button" className="ghost sm" onClick={() => startEdit(b)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="ghost sm"
                      onClick={() => void handleToggleActive(b)}
                    >
                      {b.active ? 'Hide' : 'Show'}
                    </button>
                    <button
                      type="button"
                      className="danger sm"
                      onClick={() => setDeleteTarget(b)}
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
        title="Remove banner?"
        message={`Are you sure you want to remove "${deleteTarget?.title || ''}"?`}
        confirmLabel="Remove"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
