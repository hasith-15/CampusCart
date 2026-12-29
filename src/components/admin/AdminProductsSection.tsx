import React, { useState } from 'react';
import { ConfirmModal } from '../ConfirmModal';
import { uploadMediaImage } from '../../lib/mediaUpload';
import { supabase } from '../../lib/supabase';
import { formatINR } from '../../lib/utils';
import type { Category, Product, Shop } from '../../types/database';

interface AdminProductsSectionProps {
  products: Product[];
  categories: Category[];
  shops: Shop[];
  onRefresh: () => Promise<void>;
  onNotify: (text: string, kind: 'ok' | 'error') => void;
}

interface ProductFormState {
  id: string | null;
  shop_id: string;
  category_id: string;
  name: string;
  description: string;
  image_url: string;
  price: string;
  in_stock: boolean;
  active: boolean;
  suggested: boolean;
}

export const AdminProductsSection: React.FC<AdminProductsSectionProps> = ({
  products,
  categories,
  shops,
  onRefresh,
  onNotify,
}) => {
  const nonZeroxCategories = categories.filter((c) => c.name.toLowerCase() !== 'zerox');
  const emptyForm = (): ProductFormState => ({
    id: null,
    shop_id: shops[0]?.id || '',
    category_id: nonZeroxCategories[0]?.id || categories[0]?.id || '',
    name: '',
    description: '',
    image_url: '',
    price: '',
    in_stock: true,
    active: true,
    suggested: false,
  });

  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  function startEdit(p: Product) {
    setMsg(null);
    setForm({
      id: p.id,
      shop_id: p.shop_id,
      category_id: p.category_id,
      name: p.name,
      description: p.description || '',
      image_url: p.image_url || '',
      price: String(p.price),
      in_stock: p.in_stock,
      active: p.active,
      suggested: Boolean(p.suggested),
    });
    window.scrollTo({ top: 0 });
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setMsg(null);
    try {
      const publicUrl = await uploadMediaImage(file, 'products');
      setForm((prev) => ({ ...prev, image_url: publicUrl }));
      setMsg({ text: 'Image uploaded. Save the product to apply.', kind: 'ok' });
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

    const parsedPrice = Number(form.price);
    if (!form.name.trim()) {
      setMsg({ text: 'Enter a product name.', kind: 'error' });
      return;
    }
    if (!form.shop_id || !form.category_id) {
      setMsg({ text: 'Choose both a shop and a category.', kind: 'error' });
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setMsg({ text: 'Enter a valid price greater than 0.', kind: 'error' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        shop_id: form.shop_id,
        category_id: form.category_id,
        name: form.name.trim(),
        description: form.description.trim(),
        image_url: form.image_url.trim() || null,
        price: parsedPrice,
        in_stock: form.in_stock,
        active: form.active,
        suggested: form.suggested,
      };

      if (form.id) {
        const { data, error } = await supabase
          .from('products')
          .update(payload)
          .eq('id', form.id)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Product was not saved. Check admin permissions.');
        setMsg({ text: 'Product updated and saved.', kind: 'ok' });
        onNotify('Product updated and saved.', 'ok');
      } else {
        const { data, error } = await supabase
          .from('products')
          .insert(payload)
          .select('id')
          .single();
        if (error) throw error;
        if (!data) throw new Error('Product was not added. Check admin permissions.');
        setMsg({ text: 'Product added and saved.', kind: 'ok' });
        onNotify('Product added and saved.', 'ok');
      }

      setForm(emptyForm());
      await onRefresh();
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Could not save product.';
      setMsg({ text, kind: 'error' });
      onNotify(text, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(p: Product) {
    if (!supabase) return;
    setMsg(null);
    const { data, error } = await supabase
      .from('products')
      .update({ active: !p.active })
      .eq('id', p.id)
      .select('id')
      .single();
    if (error || !data) {
      const text = error?.message || 'Could not update visibility.';
      setMsg({ text, kind: 'error' });
      onNotify(text, 'error');
      return;
    }
    const text = `${p.name} is now ${!p.active ? 'visible' : 'hidden'}.`;
    setMsg({ text, kind: 'ok' });
    onNotify(text, 'ok');
    await onRefresh();
  }

  async function handleConfirmDelete() {
    if (!supabase || !deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setMsg(null);
    const { error } = await supabase.from('products').delete().eq('id', target.id);
    if (error) {
      setMsg({ text: error.message, kind: 'error' });
      return;
    }
    if (form.id === target.id) setForm(emptyForm());
    setMsg({ text: `${target.name} removed.`, kind: 'ok' });
    await onRefresh();
  }

  const catName = (id: string) => categories.find((c) => c.id === id)?.name || 'Unknown';
  const shopName = (id: string) => shops.find((s) => s.id === id)?.name || 'Unknown';

  return (
    <div className="stack">
      <form className="card stack" onSubmit={handleSave}>
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>
          {form.id ? 'Edit product' : 'Add product'}
        </h2>

        <div className="form-grid">
          <label>
            Product name
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              required
            />
          </label>
          <label>
            Price (INR)
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={form.price}
              onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
              required
            />
          </label>
          <label>
            Category
            <select
              value={form.category_id}
              onChange={(e) => setForm((p) => ({ ...p, category_id: e.target.value }))}
              required
            >
              {nonZeroxCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Shop
            <select
              value={form.shop_id}
              onChange={(e) => setForm((p) => ({ ...p, shop_id: e.target.value }))}
              required
            >
              {shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label>
          Description
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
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
            Upload image (JPG, PNG, WebP, max 5 MB)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileChange(e)}
              disabled={uploading}
            />
          </label>
        </div>

        {form.image_url ? (
          <div>
            <img src={form.image_url} alt="Product preview" className="img-preview" />
          </div>
        ) : null}

        <div className="inline-actions" style={{ gap: 16 }}>
          <label className="inline-check">
            <input
              type="checkbox"
              checked={form.in_stock}
              onChange={(e) => setForm((p) => ({ ...p, in_stock: e.target.checked }))}
            />
            In stock
          </label>
          <label className="inline-check">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
            />
            Visible in store
          </label>
          <label className="inline-check">
            <input
              type="checkbox"
              checked={form.suggested}
              onChange={(e) => setForm((p) => ({ ...p, suggested: e.target.checked }))}
            />
            Show in picks
          </label>
        </div>

        <div className="form-actions">
          <button type="submit" disabled={saving || uploading}>
            {saving ? 'Saving...' : form.id ? 'Save changes' : 'Add product'}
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
              <th>Image</th>
              <th>Product</th>
              <th>Category</th>
              <th>Price</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} className="img-preview" />
                  ) : (
                    <span className="muted">Icon</span>
                  )}
                </td>
                <td>
                  <b>{p.name}</b>
                  {p.description ? <div className="muted">{p.description}</div> : null}
                  {shops.length > 1 ? <div className="muted">{shopName(p.shop_id)}</div> : null}
                </td>
                <td>{catName(p.category_id)}</td>
                <td>{formatINR(Number(p.price))}</td>
                <td>
                  <div className="inline-actions">
                    <span className={p.active ? 'tag ok' : 'tag'}>
                      {p.active ? 'Visible' : 'Hidden'}
                    </span>
                    <span className={p.in_stock ? 'tag ok' : 'tag danger'}>
                      {p.in_stock ? 'In stock' : 'Out'}
                    </span>
                    {p.suggested ? <span className="tag warn">Pick</span> : null}
                  </div>
                </td>
                <td>
                  <div className="inline-actions">
                    <button type="button" className="ghost sm" onClick={() => startEdit(p)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="ghost sm"
                      onClick={() => void handleToggleActive(p)}
                    >
                      {p.active ? 'Hide' : 'Show'}
                    </button>
                    <button
                      type="button"
                      className="danger sm"
                      onClick={() => setDeleteTarget(p)}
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
        title="Remove product?"
        message={`This will permanently remove "${deleteTarget?.name || ''}". Past orders will keep their item name and price.`}
        confirmLabel="Remove"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
