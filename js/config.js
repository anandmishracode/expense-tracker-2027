/* App configuration: categories, months, currencies, sample data */
(function (global) {
  'use strict';

  const DEFAULT_CATEGORIES = [
    { id: 'rent',          name: 'Rent',          color: '#2563eb', icon: 'home' },
    { id: 'emi',           name: 'EMI',           color: '#7c3aed', icon: 'bank' },
    { id: 'grocery',       name: 'Grocery',       color: '#059669', icon: 'cart' },
    { id: 'bill-payment',  name: 'Bill Payment',  color: '#0891b2', icon: 'bolt' },
    { id: 'medical',       name: 'Medical',       color: '#e11d48', icon: 'heart' },
    { id: 'shopping',      name: 'Shopping',      color: '#db2777', icon: 'bag' },
    { id: 'food',          name: 'Food',          color: '#ea580c', icon: 'utensils' },
    { id: 'entertainment', name: 'Entertainment', color: '#9333ea', icon: 'film' },
    { id: 'travel',        name: 'Travel',        color: '#0d9488', icon: 'plane' },
    { id: 'utilities',     name: 'Utilities',     color: '#0284c7', icon: 'wifi' },
    { id: 'education',     name: 'Education',     color: '#4f46e5', icon: 'book' },
    { id: 'insurance',     name: 'Insurance',     color: '#475569', icon: 'shield' },
    { id: 'investment',    name: 'Investment',    color: '#16a34a', icon: 'trend' },
    { id: 'personal-care', name: 'Personal Care', color: '#d97706', icon: 'sparkle' },
    { id: 'other',         name: 'Other',         color: '#64748b', icon: 'tag' }
  ];

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_FULL  = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const CURRENCIES = [
    { code: 'INR', symbol: '₹', locale: 'en-IN', label: 'INR (₹)' },
    { code: 'USD', symbol: '$', locale: 'en-US', label: 'USD ($)' },
    { code: 'EUR', symbol: '€', locale: 'de-DE', label: 'EUR (€)' },
    { code: 'GBP', symbol: '£', locale: 'en-GB', label: 'GBP (£)' },
    { code: 'AED', symbol: 'د.إ', locale: 'en-AE', label: 'AED' }
  ];

  const ICON_SVGS = {
    home:     '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 001 1h4.5v-6h3v6H18a1 1 0 001-1V9.5"/>',
    bank:     '<path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M3 18h18M2 21h20M12 3l10 5H2l10-5z"/>',
    cart:     '<circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M3 4h2l2.2 10.4a1.5 1.5 0 001.5 1.2h8.7a1.5 1.5 0 001.4-1.1L21 8H6.2"/>',
    bolt:     '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
    heart:    '<path d="M12 21s-7-4.5-9.2-8.7C1.2 9.1 3 5.5 6.8 5.5c2 0 3.5 1.1 5.2 2.9 1.7-1.8 3.2-2.9 5.2-2.9 3.8 0 5.6 3.6 4 6.8C19 16.5 12 21 12 21z"/><path d="M8 12h2l1.2-2.5L13 14.5l1.2-2.5H16"/>',
    bag:      '<path d="M6 8h12l1 12a1 1 0 01-1 1H6a1 1 0 01-1-1L6 8z"/><path d="M9 8V6a3 3 0 016 0v2"/>',
    utensils: '<path d="M6 3v7a2 2 0 004 0V3M8 10v11M16 3v18M16 3c2.5 0 3.5 2.5 3.5 6S18.5 12 16 12"/>',
    film:     '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M17 9h4M3 15h4M17 15h4"/>',
    plane:    '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 00-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>',
    wifi:     '<path d="M2 8.8A16 16 0 0122 8.8M5.5 12.6a11 11 0 0113 0M9 16.4a6 6 0 016 0"/><circle cx="12" cy="19.5" r="1"/>',
    book:     '<path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>',
    shield:   '<path d="M12 2l8 3.5v6c0 5-3.4 9-8 10.5-4.6-1.5-8-5.5-8-10.5v-6L12 2z"/><path d="M9 12l2 2 4-4"/>',
    trend:    '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    sparkle:  '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/>',
    tag:      '<path d="M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V4h9l8.6 8.6a2 2 0 010 .8z"/><circle cx="8" cy="8.5" r="1.2"/>',
    car:      '<path d="M5 16l1.5-5.5A2 2 0 018.4 9h7.2a2 2 0 011.9 1.5L19 16"/><rect x="3" y="13" width="18" height="5" rx="1.5"/><circle cx="7" cy="18" r="1.5"/><circle cx="17" cy="18" r="1.5"/>',
    gift:     '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 001 1h12a1 1 0 001-1v-8M12 8v13"/><path d="M12 8H8.5a2 2 0 110-4C11 4 12 8 12 8zM12 8h3.5a2 2 0 100-4C13 4 12 8 12 8z"/>',
    wallet:   '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M16 12h2M3 9h18"/>'
  };

  function categoryIconSvg(iconName, size) {
    const sz = size || 16;
    const body = ICON_SVGS[iconName] || ICON_SVGS.tag;
    return `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  function buildSampleData() {
    // Rich realistic 2027 sample dataset (Jan-Dec) + 2026 summary entries to showcase past-data tracking
    const now = new Date().toISOString();
    const list = [];
    let counter = 1;
    const add = (date, category, description, amount) => {
      list.push({
        id: 'sample_' + String(counter++).padStart(4, '0'),
        date,
        category,
        description,
        amount,
        isSample: true,
        createdAt: now,
        updatedAt: now
      });
    };

    // Past year 2026 (Oct-Dec) so user can immediately see past-year tracking
    add('2026-10-03', 'rent', 'Apartment Rent (Oct)', 22000);
    add('2026-10-05', 'emi', 'Car Loan EMI', 11500);
    add('2026-10-12', 'grocery', 'Monthly Supermarket Groceries', 6800);
    add('2026-10-18', 'bill-payment', 'Electricity & Gas Bill', 2950);
    add('2026-10-25', 'food', 'Family Dinner Outside', 2400);

    add('2026-11-03', 'rent', 'Apartment Rent (Nov)', 22000);
    add('2026-11-05', 'emi', 'Car Loan EMI', 11500);
    add('2026-11-10', 'grocery', 'Weekly Vegetables & Staples', 7200);
    add('2026-11-14', 'shopping', 'Festive Clothing & Gifts', 9500);
    add('2026-11-21', 'bill-payment', 'Electricity & Broadband', 3400);
    add('2026-11-26', 'travel', 'Weekend Road Trip Fuel', 3800);

    add('2026-12-03', 'rent', 'Apartment Rent (Dec)', 22000);
    add('2026-12-05', 'emi', 'Car Loan EMI', 11500);
    add('2026-12-09', 'grocery', 'Fresh Mart Monthly Stock', 7450);
    add('2026-12-16', 'medical', 'Annual Dental Checkup', 2600);
    add('2026-12-24', 'entertainment', 'Holiday Movie & Concert', 3200);
    add('2026-12-29', 'travel', 'Year-End Trip Booking', 8900);

    // 2027 Jan - detailed entries
    add('2027-01-01', 'rent', 'January House Rent', 23500);
    add('2027-01-02', 'grocery', 'Supermarket Monthly Essentials', 5400);
    add('2027-01-04', 'food', 'South Indian Breakfast & Coffee', 680);
    add('2027-01-05', 'emi', 'Car Loan EMI (HDFC)', 11500);
    add('2027-01-06', 'bill-payment', 'Electricity Bill (Jan)', 2640);
    add('2027-01-08', 'utilities', 'Fiber Broadband & Mobile Plan', 1499);
    add('2027-01-10', 'medical', 'Pharmacy & Vitamins', 1250);
    add('2027-01-12', 'shopping', 'Running Shoes & Winter Jacket', 4850);
    add('2027-01-14', 'grocery', 'Fresh Produce & Dairy', 1920);
    add('2027-01-15', 'entertainment', 'IMAX Movie Night & Snacks', 1450);
    add('2027-01-18', 'food', 'Weekend Pizza & Dessert', 1840);
    add('2027-01-21', 'travel', 'Airport Cab & Metro Pass', 1680);
    add('2027-01-24', 'investment', 'Monthly SIP Mutual Fund', 10000);
    add('2027-01-27', 'personal-care', 'Salon & Grooming', 950);

    // 2027 Feb - Mar (sample future/upcoming tracked entries)
    add('2027-02-01', 'rent', 'February House Rent', 23500);
    add('2027-02-05', 'emi', 'Car Loan EMI (HDFC)', 11500);
    add('2027-02-08', 'grocery', 'Monthly Groceries', 6900);
    add('2027-02-11', 'bill-payment', 'Electricity & Water Bill', 2480);
    add('2027-02-14', 'food', 'Dinner Date Night', 3100);
    add('2027-02-19', 'shopping', 'Home Organizer & Decor', 2900);
    add('2027-02-23', 'travel', 'Train Tickets & Hotel', 5600);

    add('2027-03-01', 'rent', 'March House Rent', 23500);
    add('2027-03-05', 'emi', 'Car Loan EMI (HDFC)', 11500);
    add('2027-03-07', 'grocery', 'Supermarket & Pantry', 6150);
    add('2027-03-10', 'bill-payment', 'Electricity Bill', 2890);
    add('2027-03-15', 'medical', 'Lab Tests & Consultation', 3400);
    add('2027-03-20', 'entertainment', 'Streaming Subscriptions (Annual)', 2199);
    add('2027-03-26', 'insurance', 'Health Insurance Renewal', 8500);

    return list;
  }

  global.SPEND_CONFIG = {
    DEFAULT_YEAR: 2027,
    DEFAULT_CATEGORIES,
    MONTHS_SHORT,
    MONTHS_FULL,
    CURRENCIES,
    ICON_SVGS,
    categoryIconSvg,
    buildSampleData
  };
})(window);
