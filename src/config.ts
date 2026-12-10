// Site-wide settings. Edit here, not in individual pages.

export const site = {
  name: 'Chingkhei Hunba Polo Club',
  short: 'CHPC',
  tagline: 'Polo and horsemanship from Kongpal, Imphal East',
  place: 'Kongpal · Imphal East · Manipur',
  address: 'Kongpal Kshetri Leikai, Imphal East, Manipur 795005',

  // Keep false until the club has approved the content and DK gives the go-ahead.
  // While false, every page carries "noindex" and robots.txt blocks crawlers,
  // so the Netlify preview can be shared with the club without appearing in search.
  launched: true,

  // Club's public contact details, as given on the club's information form (03-10-2026).
  // The club Gmail used for account registration stays private.
  email: 'thoudamthoinu8@gmail.com',
  phone: '+91 96122 70197',
  social: {
    instagram: 'https://www.instagram.com/chingkheihunba.club/',
    facebook: 'https://www.facebook.com/chingkheihunba.club',
    youtube: '', // channel not created yet
  },
};

// The tournament now on. While `active` is true, the header shows a highlighted button
// (and a bar under the header on phones) linking to the fixtures and results page.
// Set `active: false` when the tournament is over, or point it at the next one.
// N. Hazari 2026 ended on 03-11-2026; /hazari26/ is now its report.
// 3rd Dr. Ksh. Chourjit Singh Inter District ended on 17-11-2026; /interdistrict26/ is now its report.
// 33rd Governor’s Cup Invitation ended on 02-12-2026; /governorscup26/ is now its report (button off 03-12-2026).
// Nothing is on now. For the next tournament, point href and the labels at its page and set active: true.
export const tournament = {
  active: false,
  href: '/governorscup26/',
  navLabel: 'Governor’s Cup 2026',
  barText: 'Governor’s Cup Polo, 25-11-2026 to 02-12-2026',
  barButton: 'Fixtures & results',
};
