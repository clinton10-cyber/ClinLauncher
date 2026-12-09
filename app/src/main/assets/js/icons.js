/* Line icon set + app → icon matching. Every glyph is a 24×24 stroke icon that inherits currentColor. */
(function () {
  const P = {
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 10h.01M12 10h.01M16 10h.01" stroke-width="2.6"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    whatsapp: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><path d="M9.2 8.6c-.3.4-.3 1.2.3 2.2.7 1.2 1.7 2.1 2.9 2.7.8.4 1.4.3 1.8-.1l.4-.7-1.6-.8-.6.5c-.8-.3-1.6-1.1-2-1.9l.5-.6-.8-1.6z" stroke-width="1.4"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    notes: '<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="7" y1="8" x2="17" y2="8"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="7" y1="16" x2="13" y2="16"/>',
    calc: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><path d="M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01" stroke-width="2.6"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    play: '<rect x="2" y="5" width="20" height="14" rx="4"/><polygon points="10 9 16 12 10 15 10 9"/>',
    insta: '<rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" stroke-width="2.4"/>',
    mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
    bag: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    compass: '<circle cx="12" cy="12" r="10"/><polygon points="7 12.4 17 7 12.6 17 11 13.2 7 12.4"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    sun: '<circle cx="12" cy="12" r="4.5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20" stroke-width="2.6"/>',
    bt: '<polyline points="6.5 6.5 17.5 17.5 12 23 12 1 17.5 6.5 6.5 17.5"/>',
    torch: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    rotate: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    data: '<path d="M7 4v13"/><path d="m3 13 4 4 4-4"/><path d="M17 20V7"/><path d="m13 11 4-4 4 4"/>',
    hotspot: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4"/><path d="M7.8 16.2a6 6 0 0 1 0-8.4"/><path d="M19.1 4.9a10 10 0 0 1 0 14.2"/><path d="M4.9 19.1a10 10 0 0 1 0-14.2"/>',
    recents: '<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M3 7v10"/><path d="M21 7v10"/>',
    plane: '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
    sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.7 1.8L21.5 17.5l-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z"/>',
    x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    down: '<polyline points="6 9 12 15 18 9"/>',
    up: '<polyline points="6 15 12 9 18 15"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>',
    sliders: '<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="9" cy="7" r="2.4" fill="var(--paper)"/><circle cx="15" cy="17" r="2.4" fill="var(--paper)"/>',
    check: '<polyline points="5 12.5 10 17.5 19 7"/>',
    island: '<rect x="3" y="4" width="18" height="16" rx="4"/><rect x="8" y="7" width="8" height="3.4" rx="1.7"/>',
    trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
    info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8" stroke-width="2.6"/>',
    eyeoff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
    pinplus: '<path d="M12 2v6M9 8h6l-1 7H10zM12 15v7"/>',
    arrowup: '<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2.5"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    bot: '<circle cx="12" cy="13" r="8.2"/><circle cx="9" cy="12.4" r="1.15" fill="currentColor"/><circle cx="15" cy="12.4" r="1.15" fill="currentColor"/><path d="M9.6 16.2c1.5 1 3.3 1 4.8 0"/><path d="M12 4.8V2.6"/><circle cx="12" cy="2.3" r=".8"/><path d="M3.8 12.5c-1.4.1-1.8 2.3-.3 3M20.2 12.5c1.4.1 1.8 2.3.3 3"/>',
    plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    wallet: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
    cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    game: '<rect x="2" y="6" width="20" height="12" rx="4"/><line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><path d="M15 11h.01M18 13h.01" stroke-width="2.6"/>',
    heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
    car: '<path d="M3 17v-4l2-5h14l2 5v4"/><path d="M3 13h18"/><path d="M5 17h2M17 17h2"/><circle cx="7.5" cy="17" r="1.6"/><circle cx="16.5" cy="17" r="1.6"/>',
    news: '<path d="M4 4h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M19 8h2v11a2 2 0 0 1-2 2"/><line x1="8" y1="8" x2="15" y2="8"/><line x1="8" y1="12" x2="15" y2="12"/><line x1="8" y1="16" x2="12" y2="16"/>',
    mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    video: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/>',
    phones: '<path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>',
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    cloud: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
  };

  const ico = (k, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${P[k] || P.gear}</svg>`;
  window.ico = ico;
  // Clinton Tech mark: a globe on its orbit
  window.brandMark = () => '<svg class="bm" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-label="Clinton Tech"><circle pathLength="1" cx="24" cy="24" r="10.5"/><path pathLength="1" stroke-width="1.6" d="M24 13.5c-5 4.5-5 16.5 0 21M24 13.5c5 4.5 5 16.5 0 21M13.5 24h21"/><ellipse pathLength="1" transform="rotate(-24 24 24)" cx="24" cy="24" rx="20" ry="6.5"/><circle class="dot" cx="40.3" cy="14.3" r="2.4" fill="currentColor" stroke="none"/></svg>';
  window.ICONS = P;

  // calendar glyph with today's date number (like the design's "12")
  window.calIcon = () => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P.cal}<text x="12" y="18.6" text-anchor="middle" font-size="8.6" font-weight="700" font-family="Inter,sans-serif" fill="currentColor" stroke="none">${new Date().getDate()}</text></svg>`;

  // package / label → glyph key
  const MAP = [
    [/^clin:phone$/, 'phone'], [/^clin:contacts$/, 'user'], [/^clin:notes$/, 'notes'], [/^clin:rec$/, 'mic'], [/^clin:house$/, 'home'],
    [/dialer|\.phone$|com\.android\.contacts|samsung\.android\.(app\.)?contacts|incallui|telecom/i, 'phone'],
    [/messag|\.mms|\.sms|mms$|textra|signal$/i, 'message'],
    [/camera/i, 'camera'],
    [/gallery|photos|\.photo|pictures/i, 'image'],
    [/music|spotify|deezer|soundcloud|\.audio|player|podcast|youtube\.music/i, 'music'],
    [/^com\.android\.settings|samsung\.android\.settings|miui\.securitycenter|\.settings$/i, 'gear'],
    [/chrome|browser|firefox|brave|opera|edge|duckduckgo|vivaldi/i, 'globe'],
    [/whatsapp/i, 'whatsapp'],
    [/maps|waze|navigation/i, 'pin'],
    [/calendar/i, 'cal'],
    [/keep|notes|notepad|memo|onenote|evernote|notion/i, 'notes'],
    [/calculator|calc/i, 'calc'],
    [/clock|alarm/i, 'clock'],
    [/documentsui|files|filemanager|file\.manager|myfiles|drive/i, 'folder'],
    [/zoom|meet|duo|teams|skype|webex|facetime/i, 'video'],
    [/wallet|bank|\bpay|paypal|finance|money|cash|revolut|monzo|venmo|crypto|invest/i, 'wallet'],
    [/shop|amazon|cart|ebay|aliexpress|temu|flipkart|etsy|walmart/i, 'cart'],
    [/book|kindle|reader|library|libby|audible|wattpad/i, 'book'],
    [/game|chess|minecraft|roblox|supercell|puzzle/i, 'game'],
    [/health|fitness|\bfit\b|strava|workout|wellness|sleep|medic|pharm|period/i, 'heart'],
    [/uber|lyft|taxi|\bride|carplay|transit|bus\b/i, 'car'],
    [/news|reuters|bbc|feedly|flipboard|medium|substack/i, 'news'],
    [/record|voice|dictaphone/i, 'mic'],
    [/vpn|security|antivirus|authenticator|password|bitwarden|lastpass|1password|keepass/i, 'shield'],
    [/toolbox|cleaner|utility|optimi|booster|tools$/i, 'wrench'],
    [/headphone|earbud|\bbuds/i, 'phones'],
    [/smartthings|thermostat|\bnest|\bhue\b|\bhome\b/i, 'home'],
    [/youtube$|youtube\.android|\.youtube$|netflix|video|vlc|tiktok|primevideo|hotstar/i, 'play'],
    [/instagram|facebook|snapchat|twitter|\.x$|threads|linkedin|reddit|pinterest/i, 'insta'],
    [/gm$|gmail|\.mail|email|outlook|proton/i, 'mail'],
    [/vending|play\.store|store$|amazon|shop/i, 'bag'],
    [/telegram|\.send/i, 'send'],
  ];
  window.glyphFor = (pkg, label) => {
    const s = (pkg || '') + ' ' + (label || '');
    if (/^com\.android\.vending$/.test(pkg)) return 'bag';
    for (const [re, k] of MAP) if (re.test(pkg || '') ) return k;
    return null;
  };

  // weather
  const sunRays = '<line x1="12" y1="1.5" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22.5"/><line x1="1.5" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22.5" y2="12"/><line x1="4.6" y1="4.6" x2="6.4" y2="6.4"/><line x1="17.6" y1="17.6" x2="19.4" y2="19.4"/><line x1="4.6" y1="19.4" x2="6.4" y2="17.6"/><line x1="17.6" y1="6.4" x2="19.4" y2="4.6"/>';
  const cloudBig = '<path d="M17.5 19a4.5 4.5 0 0 0 .4-8.98A6 6 0 0 0 6.4 11.4 3.8 3.8 0 0 0 7 19z"/>';
  const W = {
    clear: `<circle cx="12" cy="12" r="4.6"/>${sunRays}`,
    partly: '<circle cx="9" cy="9" r="3.4"/><line x1="9" y1="2" x2="9" y2="3.4"/><line x1="2" y1="9" x2="3.4" y2="9"/><line x1="4" y1="4" x2="5" y2="5"/><line x1="14" y1="4" x2="13" y2="5"/><line x1="4" y1="14" x2="5" y2="13"/><path d="M19 20a3.6 3.6 0 0 0 .3-7.2A5 5 0 0 0 9.8 14 3.1 3.1 0 0 0 10.5 20z" fill="var(--paper)"/>',
    cloud: cloudBig,
    rain: `${cloudBig.replace('19a','15.5a').replace('7 19z','7 15.5z')}<line x1="8" y1="19" x2="7" y2="22"/><line x1="12" y1="19" x2="11" y2="22"/><line x1="16" y1="19" x2="15" y2="22"/>`,
    snow: `${cloudBig.replace('19a','15.5a').replace('7 19z','7 15.5z')}<path d="M8 19.5h.01M12 21h.01M16 19.5h.01M10 22.5h.01M14 22.5h.01" stroke-width="2.4"/>`,
    storm: `${cloudBig.replace('19a','15.5a').replace('7 19z','7 15.5z')}<polyline points="12.5 15 10.5 19 13.5 19 11.5 23"/>`,
    fog: '<line x1="3" y1="8" x2="21" y2="8"/><line x1="5" y1="12" x2="19" y2="12"/><line x1="3" y1="16" x2="21" y2="16"/><line x1="7" y1="20" x2="17" y2="20"/>',
  };
  window.weatherIcon = (k) => `<svg class="ic" viewBox="0 0 24 24" style="stroke-width:1.15" aria-hidden="true">${W[k] || W.partly}</svg>`;
  window.wmo = (c) => {
    if (c === 0) return ['clear', 'Clear'];
    if (c <= 2) return ['partly', 'Partly cloudy'];
    if (c === 3) return ['cloud', 'Overcast'];
    if (c === 45 || c === 48) return ['fog', 'Fog'];
    if (c >= 51 && c <= 67) return ['rain', 'Rain'];
    if (c >= 71 && c <= 77) return ['snow', 'Snow'];
    if (c >= 80 && c <= 82) return ['rain', 'Showers'];
    if (c === 85 || c === 86) return ['snow', 'Snow showers'];
    if (c >= 95) return ['storm', 'Thunderstorm'];
    return ['partly', 'Fair'];
  };
})();
