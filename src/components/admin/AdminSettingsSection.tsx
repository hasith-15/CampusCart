import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { Settings } from '../../types/database';

interface AdminSettingsSectionProps {
  settings: Settings;
  onRefresh: () => Promise<void>;
  onNotify: (text: string, kind: 'ok' | 'error') => void;
}

export const AdminSettingsSection: React.FC<AdminSettingsSectionProps> = ({
  settings,
  onRefresh,
  onNotify,
}) => {
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsapp_number);
  const [bwRate, setBwRate] = useState(String(settings.bw_rate));
  const [colorRate, setColorRate] = useState(String(settings.color_rate));
  const [deliveryFee, setDeliveryFee] = useState(String(settings.delivery_fee));
  const [platformFee, setPlatformFee] = useState(String(settings.platform_fee));
  const [slotsText, setSlotsText] = useState(settings.delivery_slots.join('\n'));
  const [hostelsText, setHostelsText] = useState(settings.hostels.join('\n'));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);

  useEffect(() => {
    setWhatsappNumber(settings.whatsapp_number);
    setBwRate(String(settings.bw_rate));
    setColorRate(String(settings.color_rate));
    setDeliveryFee(String(settings.delivery_fee));
    setPlatformFee(String(settings.platform_fee));
    setSlotsText(settings.delivery_slots.join('\n'));
    setHostelsText(settings.hostels.join('\n'));
  }, [settings]);

  const isDirty =
    whatsappNumber.trim() !== settings.whatsapp_number ||
    Number(bwRate) !== Number(settings.bw_rate) ||
    Number(colorRate) !== Number(settings.color_rate) ||
    Number(deliveryFee) !== Number(settings.delivery_fee) ||
    Number(platformFee) !== Number(settings.platform_fee) ||
    slotsText.trim() !== settings.delivery_slots.join('\n').trim() ||
    hostelsText.trim() !== settings.hostels.join('\n').trim();

  function handleReset() {
    setWhatsappNumber(settings.whatsapp_number);
    setBwRate(String(settings.bw_rate));
    setColorRate(String(settings.color_rate));
    setDeliveryFee(String(settings.delivery_fee));
    setPlatformFee(String(settings.platform_fee));
    setSlotsText(settings.delivery_slots.join('\n'));
    setHostelsText(settings.hostels.join('\n'));
    setMsg(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setMsg(null);

    const parsedSlots = slotsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedHostels = hostelsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    if (parsedSlots.length === 0) {
      const err = 'Add at least one delivery slot.';
      setMsg({ text: err, kind: 'error' });
      onNotify(err, 'error');
      return;
    }
    if (parsedHostels.length === 0) {
      const err = 'Add at least one hostel.';
      setMsg({ text: err, kind: 'error' });
      onNotify(err, 'error');
      return;
    }

    const bw = Number(bwRate);
    const col = Number(colorRate);
    const del = Number(deliveryFee);
    const plat = Number(platformFee);
    if ([bw, col, del, plat].some((n) => !Number.isFinite(n) || n < 0)) {
      const err = 'Rates and fees must be zero or positive numbers.';
      setMsg({ text: err, kind: 'error' });
      onNotify(err, 'error');
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('settings')
        .upsert(
          {
            id: 1,
            whatsapp_number: whatsappNumber.trim(),
            bw_rate: bw,
            color_rate: col,
            delivery_fee: del,
            platform_fee: plat,
            delivery_slots: parsedSlots,
            hostels: parsedHostels,
          },
          { onConflict: 'id' },
        )
        .select('id')
        .single();
      if (error) throw error;
      if (!data) throw new Error('Settings were not saved. Check admin permissions.');
      await onRefresh();
      setMsg({ text: 'Settings saved to database.', kind: 'ok' });
      onNotify('Settings saved to database.', 'ok');
    } catch (err) {
      const text = err instanceof Error ? err.message : 'Could not save settings.';
      setMsg({ text, kind: 'error' });
      onNotify(text, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="card stack" onSubmit={handleSave}>
      <div className="row" style={{ margin: 0, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Store and Zerox settings</h2>
        {isDirty ? <span className="tag warn">Unsaved changes</span> : <span className="tag ok">Saved</span>}
      </div>

      <div className="form-grid">
        <label>
          Zerox WhatsApp number (with country code, e.g. 919876543210)
          <input
            type="text"
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            required
          />
        </label>
        <label>
          Black and white print rate (INR per page)
          <input
            type="number"
            step="0.5"
            min="0"
            value={bwRate}
            onChange={(e) => setBwRate(e.target.value)}
            required
          />
        </label>
        <label>
          Colour print rate (INR per page)
          <input
            type="number"
            step="0.5"
            min="0"
            value={colorRate}
            onChange={(e) => setColorRate(e.target.value)}
            required
          />
        </label>
      </div>

      <div className="notice" style={{ margin: 0 }}>
        Delivery charges are calculated automatically by item quantity in both the cart and the
        database: <b>1 to 2 items = ₹15 flat</b>, <b>3 items = ₹10/item (₹30)</b>,{' '}
        <b>4+ items = ₹6/item</b>.
      </div>

      <div className="form-grid">
        <label>
          Fallback delivery fee setting (INR, unused with tiered rule)
          <input
            type="number"
            step="1"
            min="0"
            value={deliveryFee}
            onChange={(e) => setDeliveryFee(e.target.value)}
            required
          />
        </label>
        <label>
          Platform fee per checkout (INR)
          <input
            type="number"
            step="1"
            min="0"
            value={platformFee}
            onChange={(e) => setPlatformFee(e.target.value)}
            required
          />
        </label>
      </div>

      <div className="form-grid">
        <label>
          Delivery slots (one per line)
          <textarea
            rows={4}
            value={slotsText}
            onChange={(e) => setSlotsText(e.target.value)}
            required
          />
        </label>
        <label>
          Hostels (one per line)
          <textarea
            rows={4}
            value={hostelsText}
            onChange={(e) => setHostelsText(e.target.value)}
            required
          />
        </label>
      </div>

      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving...' : 'Save settings'}
        </button>
        {isDirty ? (
          <button type="button" className="ghost" onClick={handleReset} disabled={saving}>
            Discard changes
          </button>
        ) : null}
      </div>

      {msg ? (
        <div className={msg.kind === 'error' ? 'notice error' : 'notice ok'} role="status">
          {msg.text}
        </div>
      ) : null}
    </form>
  );
};
