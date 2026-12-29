import React from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ThemeButton } from '../components/ThemeButton';
import type { ThemeMode } from '../lib/theme';

interface LegalPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const TermsPage: React.FC<LegalPageProps> = ({ theme, onToggleTheme }) => (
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
      <Link to="/" className="back-link">
        Back to storefront
      </Link>
      <article className="card stack">
        <h1 style={{ margin: 0 }}>Terms and conditions</h1>
        <p className="muted" style={{ margin: 0 }}>
          Draft terms. Review and update before public launch.
        </p>

        <section>
          <h3>Ordering and payment</h3>
          <p>
            Orders are placed as cash on delivery. All product prices, delivery fees, and platform
            fees are read directly from the server when your order is confirmed. Fees are charged
            once per checkout.
          </p>
        </section>

        <section>
          <h3>Delivery slots and availability</h3>
          <p>
            Delivery slots are estimates based on hostel drop schedules. Product availability can
            change before confirmation; out-of-stock items cannot be ordered.
          </p>
        </section>

        <section>
          <h3>Valid contact details</h3>
          <p>
            Please enter your real name and active 10-digit mobile number so delivery can reach
            you. Repeated fake or spam orders may be blocked.
          </p>
        </section>

        <section>
          <h3>Zerox print requests</h3>
          <p>
            Print cost estimates shown on the site are calculated from the current per-page rates.
            Final confirmation happens on WhatsApp when you send your file.
          </p>
        </section>

        <section>
          <h3>Cancellations and refunds</h3>
          <p>
            Contact the shop directly before your delivery slot begins to request changes or
            cancellations.
          </p>
        </section>
      </article>
    </main>
  </>
);
