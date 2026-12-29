import React from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ThemeButton } from '../components/ThemeButton';
import type { ThemeMode } from '../lib/theme';

interface LegalPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const PrivacyPage: React.FC<LegalPageProps> = ({ theme, onToggleTheme }) => (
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
        <h1 style={{ margin: 0 }}>Privacy policy</h1>
        <p className="muted" style={{ margin: 0 }}>
          Draft policy. Review and update before public launch.
        </p>

        <section>
          <h3>Information we collect</h3>
          <p>
            You do not need an account to order. When you place a guest order, we collect only your
            name, mobile number, hostel, delivery slot, and the items you ordered so we can deliver
            them to you.
          </p>
        </section>

        <section>
          <h3>How orders are stored and protected</h3>
          <p>
            Orders are saved in our database with Row Level Security enabled. Other students and
            guests cannot read stored orders or customer details. Only the shop fulfilling your
            order and the site administrator can view the delivery details needed for fulfillment.
          </p>
        </section>

        <section>
          <h3>Browser storage</h3>
          <p>
            To make repeat ordering easier, your cart, theme preference, last entered checkout
            details, and product IDs for the Order again section are stored only in your browser.
          </p>
        </section>

        <section>
          <h3>Zerox and print requests</h3>
          <p>
            CampusCart does not upload or store your print files. The Zerox calculator opens
            WhatsApp with a prefilled text message. Your message and any file you attach are handled
            under WhatsApp's privacy policy. Print files received on WhatsApp are deleted after
            printing.
          </p>
        </section>

        <section>
          <h3>Fonts</h3>
          <p>The Sora font loads from Google Fonts.</p>
        </section>

        <section>
          <h3>Rate limiting</h3>
          <p>
            To prevent fake and repeated orders, we temporarily store phone numbers and request IP
            metadata strictly for short-term rate limiting. Entries older than 24 hours are removed
            automatically.
          </p>
        </section>
      </article>
    </main>
  </>
);
