const STORAGE_KEY = "skbc_content_v2";
const state = {
  content: loadContent(),
  lang: window.SKBC_ADMIN_PREVIEW === true ? (window.SKBC_PREVIEW_LANGUAGE || "es") : (["es", "eu", "en"].includes(new URLSearchParams(location.search).get("lang")) ? new URLSearchParams(location.search).get("lang") : "es"),
  merchCart: [],
  merchCatalog: { status: "idle", catalogSource: "remote", products: [], variants: [], error: "" },
  merchOrder: { idempotencyKey: crypto.randomUUID(), failedFingerprint: "", status: "idle", message: "" }
};

const loadMerchOrderHelpers = () => import("./merch-orders.js");

const formStartedAt = Date.now();

function loadContent() {
  return window.SKBC_CONTENT;
}

function deepMerge(base, override) {
  if (Array.isArray(base) || Array.isArray(override)) return override ?? base;
  if (!base || typeof base !== "object" || !override || typeof override !== "object") return override ?? base;
  return Object.keys({ ...base, ...override }).reduce((merged, key) => {
    merged[key] = deepMerge(base[key], override[key]);
    return merged;
  }, {});
}

function t() {
  return state.content.languages[state.lang] || state.content.languages.es;
}

function ikaPageUrl() {
  return state.lang === "es" ? "ika.html" : `ika.html?lang=${state.lang}`;
}

function whatsappLink(message) {
  return `https://wa.me/${state.content.settings.whatsapp}?text=${encodeURIComponent(message)}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function truncateText(value, maxLength = 165) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trim()}...`;
}

function ratingStars(value) {
  const rating = Number(value);
  if (!Number.isFinite(rating) || rating < 1) return "";
  const safeRating = Math.max(1, Math.min(5, Math.round(rating)));
  return `<span class="testimonial-stars" aria-label="${safeRating} de 5 estrellas">${"★".repeat(safeRating)}${"☆".repeat(5 - safeRating)}</span>`;
}

function cardGrid(items, columns = 4) {
  return `<div class="grid-${columns}">${items.map((item) => `
    <article class="card">
      <h3 class="card-title">${item[0]}</h3>
      <p>${item[1] || ""}</p>
    </article>`).join("")}</div>`;
}

function uniqueImages(images, excluded = []) {
  const blocked = new Set(excluded.filter(Boolean));
  const list = Array.isArray(images)
    ? images
    : String(images || "")
      .split(/\r?\n|,/)
      .map((image) => image.trim());
  return [...new Set(list.filter(Boolean))].filter((image) => !blocked.has(image));
}

function linesFrom(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function youtubeEmbedUrl(url) {
  const value = String(url || "").trim();
  const id = value.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([a-zA-Z0-9_-]{6,})/)?.[1];
  return id ? `https://www.youtube.com/embed/${id}` : "";
}

function instagramEmbedUrl(url) {
  const value = String(url || "").trim();
  const match = value.match(/instagram\.com\/(p|reel|tv)\/([^/?#]+)/);
  return match ? `https://www.instagram.com/${match[1]}/${match[2]}/embed` : "";
}

function socialEmbedCard(type, url) {
  const embedUrl = type === "youtube" ? youtubeEmbedUrl(url) : instagramEmbedUrl(url);
  if (!embedUrl) return "";
  const title = type === "youtube" ? "YouTube SKBC GIPUZKOA" : "Instagram SKBC GIPUZKOA";
  return `<article class="embed-card ${type === "instagram" ? "embed-card--instagram" : ""}">
    <iframe src="${embedUrl}" title="${title}" loading="lazy" allowfullscreen></iframe>
  </article>`;
}

function socialPlatformCard(url, platform, title) {
  const labels = { es: "Abrir " + platform, eu: platform + " ireki", en: "Open " + platform };
  return `<a class="card social-platform-card" href="${escapeHtml(url)}" target="_blank" rel="noreferrer">
    <h3>${escapeHtml(title)}</h3>
    <span class="button social-platform-card__action">${labels[state.lang] || labels.es} <span aria-hidden="true">↗</span></span>
  </a>`;
}

function autoFeed() {
  return window.SKBC_SOCIAL_FEED || { instagram: [], stories: [], youtube: [] };
}

function autoFeedInstagramCard(item) {
  const embedUrl = instagramEmbedUrl(item.permalink);
  if (embedUrl) {
    return `<article class="embed-card embed-card--instagram">
      <iframe src="${embedUrl}" title="Instagram SKBC GIPUZKOA" loading="lazy" allowfullscreen></iframe>
    </article>`;
  }
  const image = item.thumbnailUrl || item.mediaUrl || "";
  return `<a class="social-preview" href="${item.permalink}" target="_blank" rel="noreferrer">
    ${image ? `<img src="${image}" alt="${item.caption || "Instagram SKBC GIPUZKOA"}" />` : ""}
    <span>Instagram</span>
    <strong>${item.caption || "Ver publicación"}</strong>
  </a>`;
}

function autoFeedStoryCard(item) {
  const image = item.thumbnailUrl || item.mediaUrl || "";
  return `<a class="social-preview social-preview--story" href="${item.permalink || state.content.settings.instagram}" target="_blank" rel="noreferrer">
    ${image ? `<img src="${image}" alt="Historia SKBC GIPUZKOA" />` : ""}
    <span>Historia</span>
    <strong>${item.caption || "Historia activa de Instagram"}</strong>
  </a>`;
}

function autoFeedYoutubeCard(item) {
  const embedUrl = item.videoId ? `https://www.youtube.com/embed/${item.videoId}` : youtubeEmbedUrl(item.url);
  if (!embedUrl) return "";
  return `<article class="embed-card">
    <iframe src="${embedUrl}" title="${item.title || "YouTube SKBC GIPUZKOA"}" loading="lazy" allowfullscreen></iframe>
  </article>`;
}

function embeddedSocial(settings) {
  const feed = autoFeed();
  const automaticInstagram = (feed.instagram || []).slice(0, 6).map(autoFeedInstagramCard).join("");
  const automaticStories = (feed.stories || []).slice(0, 3).map(autoFeedStoryCard).join("");
  const automaticYoutube = (feed.youtube || []).slice(0, 3).map(autoFeedYoutubeCard).join("");
  const manualInstagram = linesFrom(settings.socialFeeds?.instagramUrls).map((url) => socialEmbedCard("instagram", url)).join("");
  const manualYoutube = linesFrom(settings.socialFeeds?.youtubeUrls).map((url) => socialEmbedCard("youtube", url)).join("");
  const instagram = automaticInstagram || manualInstagram;
  const stories = automaticStories;
  const youtube = automaticYoutube || manualYoutube;
  return { instagram, stories, youtube, hasEmbeds: Boolean(instagram || stories || youtube) };
}

function customSections(settings) {
  return (settings.customSections || [])
    .filter((section) => section && section.enabled !== false)
    .map((section, index) => {
      const copy = section.languages?.[state.lang] || section.languages?.es || {};
      const style = ["soft", "dark"].includes(section.style) ? section.style : "";
      const image = section.image || "";
      const button = copy.button && section.url
        ? `<a class="button ${style === "dark" ? "secondary" : ""}" href="${section.url}" target="_blank" rel="noreferrer">${copy.button}</a>`
        : "";
      const text = `
        <div class="custom-copy">
          ${copy.eyebrow ? `<p class="eyebrow">${copy.eyebrow}</p>` : ""}
          ${copy.title ? `<h2>${copy.title}</h2>` : ""}
          ${copy.text ? `<p>${copy.text}</p>` : ""}
          ${button}
        </div>
      `;
      const content = image
        ? `<div class="split ${index % 2 ? "split-reverse" : ""}">
            <div class="split-media" style="background-image:url('${image}')"></div>
            ${text}
          </div>`
        : `<div class="section-heading">${text}</div>`;
      return `<section class="section custom-section ${style}" id="area-${index + 1}">${content}</section>`;
    })
    .join("");
}

function customNavItems(settings) {
  return (settings.customSections || [])
    .filter((section) => section && section.enabled !== false)
    .map((section, index) => {
      const copy = section.languages?.[state.lang] || section.languages?.es || {};
      return copy.title ? { label: copy.title, href: `#area-${index + 1}` } : null;
    })
    .filter(Boolean);
}

const NAV_TEXT = {
  es: { home: "Inicio", kids: "Ni\u00f1os", adults: "Adultos", club: "Club", team: "Equipo", learn: "Aprendizaje", schedule: "Horarios", calendar: "Calendario", gallery: "Galer\u00eda", testimonials: "Testimonios", faq: "FAQ", news: "Noticias", social: "Redes", merch: "Tienda", kenshi: "\u00c1rea Kenshi", contact: "Contacto", menu: "Men\u00fa", navigation: "Men\u00fa principal" },
  eu: { home: "Hasiera", kids: "Haurrak", adults: "Helduak", club: "Kluba", team: "Taldea", learn: "Ikaskuntza", schedule: "Ordutegiak", calendar: "Egutegia", gallery: "Galeria", testimonials: "Testigantzak", faq: "FAQ", news: "Albisteak", social: "Sareak", merch: "Denda", kenshi: "Kenshi Gunea", contact: "Kontaktua", menu: "Menua", navigation: "Menu nagusia" },
  en: { home: "Home", kids: "Kids", adults: "Adults", club: "Club", team: "Team", learn: "Learning", schedule: "Schedule", calendar: "Calendar", gallery: "Gallery", testimonials: "Testimonials", faq: "FAQ", news: "News", social: "Social", merch: "Shop", kenshi: "Kenshi Area", contact: "Contact", menu: "Menu", navigation: "Main navigation" }
};

const NAV_KEYS = ["kids", "adults", "club", "team", "learn", "schedule", "calendar", "gallery", "testimonials", "faq", "news", "social", "merch", "kenshi", "contact"];

function systemSettings() {
  return state.content.settings.system || {};
}

function optimizedImage(path) {
  // Only alias known, immutable assets; new editor uploads retain their own URL.
  const aliases = {
    "assets/logo-skbc.png": "assets/optimized/logo-skbc-lossless.webp",
    "assets/logo-skbc-full.png": "assets/optimized/logo-skbc-full.webp",
    "assets/ika-logo-white.png": "assets/optimized/ika-logo-white.webp",
    "assets/uploads/1781000961499-fondo-web.png": "assets/optimized/dojo-background.webp"
  };
  const value = String(path || "");
  const [pathname] = value.split(/[?#]/);
  return aliases[pathname] ? aliases[pathname] + value.slice(pathname.length) : value;
}

function dojoSeal(variant) {
  const label = { es: 'Sello del dojo SKBC GIPUZKOA', eu: 'SKBC GIPUZKOA dojoaren zigilua', en: 'SKBC GIPUZKOA dojo seal' }[state.lang] || 'Sello del dojo SKBC GIPUZKOA';
  return `<span class="hero-dojo-seal hero-dojo-seal--${variant}"><img src="assets/dojo-seal.webp" width="320" height="310" alt="${label}" /></span>`;
}

function socialShortcuts(settings) {
  const icons = {
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/>',
    facebook: '<path d="M14 21v-8h3l.5-4H14V7c0-1 .3-2 2-2h2V1.5A25 25 0 0 0 15 1c-3 0-5 2-5 5v3H7v4h3v8"/>',
    youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3Z" fill="currentColor" stroke="none"/>',
    spotify: '<circle cx="12" cy="12" r="9.5"/><path stroke-linecap="round" d="M6.6 9.2c4.3-1.3 8.2-.6 11.1 1.1M7.5 12.5c3.4-1 6.6-.5 9 1M8.4 15.5c2.7-.7 5.1-.3 7 .8"/>'
  };
  const links = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['spotify', 'Spotify']].flatMap(([key, label]) => {
    let url;
    try { url = new URL(settings[key]); } catch { return []; }
    if (url.protocol !== 'https:') return [];
    return [`<a class="hero-social__link hero-social__link--${key}" href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true" focusable="false">${icons[key]}</svg><span>${label}</span></a>`];
  });
  if (!links.length) return '';
  const label = { es: 'Redes sociales del club', eu: 'Klubaren sare sozialak', en: 'Club social media' }[state.lang] || 'Redes sociales del club';
  return `<nav class="hero-social" aria-label="${label}">${links.join('')}</nav>`;
}

function systemLogo(key, fallback) {
  return optimizedImage(systemSettings()[key] || fallback);
}

function decorativeBackgroundSettings() {
  const config = systemSettings().decorativeBackground || {};
  const enabled = config.enabled === true || config.enabled === "true";
  const preset = ["paper", "kanji", "waves", "dojo", "custom"].includes(config.preset) ? config.preset : "paper";
  const opacity = Math.max(0, Math.min(0.35, Number(config.opacity || 0.08)));
  const scope = ["light", "all", "soft"].includes(config.scope) ? config.scope : "light";
  return {
    enabled,
    preset,
    customImage: String(config.customImage || "").trim(),
    opacity: Number.isFinite(opacity) ? opacity : 0.08,
    size: String(config.size || "520px").trim(),
    position: String(config.position || "center top").trim(),
    scope
  };
}

function navLabels() {
  const fallback = NAV_TEXT[state.lang] || NAV_TEXT.es;
  const configured = systemSettings().navLabels?.[state.lang];
  if (!configured) return fallback;
  const parts = String(configured).split("|").map((part) => part.trim());
  if (parts.length === NAV_KEYS.length - 1 && !parts.some((part) => /kenshi/i.test(part))) {
    parts.splice(NAV_KEYS.indexOf("kenshi"), 0, fallback.kenshi);
  }
  return NAV_KEYS.reduce((labels, key, index) => {
    labels[key] = parts[index] || fallback[key];
    return labels;
  }, { ...fallback });
}

function uniqueNavItems(items) {
  const seenHrefs = new Set();
  const seenLabels = new Set();
  return items.filter((item) => {
    const labelKey = normalizeName(item.label);
    if (seenHrefs.has(item.href) || seenLabels.has(labelKey)) return false;
    seenHrefs.add(item.href);
    seenLabels.add(labelKey);
    return true;
  });
}

const calendarState = {
  view: "year",
  date: new Date()
};

function pad(number) {
  return String(number).padStart(2, "0");
}

function dateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDate(value) {
  const [year, month, day] = String(value || "").split("-").map(Number);
  return new Date(year || new Date().getFullYear(), (month || 1) - 1, day || 1);
}

function eventDateKeys(event) {
  return Array.isArray(event.dates) ? event.dates.filter(Boolean) : [];
}

function eventExcludedDateKeys(event) {
  return Array.isArray(event.excludedDates) ? event.excludedDates.filter(Boolean) : [];
}

function eventCopy(event) {
  return event.languages?.[state.lang] || event.languages?.es || {};
}

function eventTouchesDate(event, date) {
  const current = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const key = dateKey(date);
  if (eventExcludedDateKeys(event).includes(key)) return false;
  if (eventDateKeys(event).includes(key)) return true;
  if (event.repeat?.enabled) {
    const start = parseDate(event.repeat.start || event.start);
    const until = parseDate(event.repeat.until || event.end || event.start);
    const interval = Math.max(1, Number(event.repeat.everyDays || 15));
    const startTime = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime();
    const untilTime = new Date(until.getFullYear(), until.getMonth(), until.getDate()).getTime();
    const dayMs = 24 * 60 * 60 * 1000;
    const diff = Math.round((current - startTime) / dayMs);
    return current >= startTime && current <= untilTime && diff >= 0 && diff % interval === 0;
  }
  const start = parseDate(event.start).getTime();
  const end = parseDate(event.end || event.start).getTime();
  return current >= start && current <= end;
}

function eventDateLabel(event) {
  const dates = eventDateKeys(event);
  if (dates.length) {
    const visible = dates.slice(0, 4).join(", ");
    return dates.length > 4 ? `${visible} +${dates.length - 4}` : visible;
  }
  if (event.repeat?.enabled) {
    return `${event.repeat.start || event.start} / cada ${event.repeat.everyDays || 15} días / hasta ${event.repeat.until || event.end || ""}`;
  }
  return `${event.start}${event.end && event.end !== event.start ? ` / ${event.end}` : ""}`;
}

function monthName(date) {
  return new Intl.DateTimeFormat(state.lang === "eu" ? "eu-ES" : state.lang, { month: "long", year: "numeric" }).format(date);
}

function monthGrid(monthDate, events, copy) {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < offset; i += 1) cells.push(`<span class="calendar-day is-empty"></span>`);
  for (let day = 1; day <= days; day += 1) {
    const current = new Date(year, month, day);
    const dayEvents = events.filter((event) => eventTouchesDate(event, current));
    cells.push(`<span class="calendar-day ${dayEvents.length ? "has-event" : ""}">
      <strong>${day}</strong>
      ${dayEvents.slice(0, 3).map((event) => {
        const text = eventCopy(event);
        return `<em style="--event-color:${event.color || "#1f6fa9"}" title="${text.title || ""}">${text.title || copy.empty}</em>`;
      }).join("")}
    </span>`);
  }
  return `<article class="calendar-month">
    <h3>${monthName(monthDate)}</h3>
    <div class="calendar-weekdays"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
    <div class="calendar-days">${cells.join("")}</div>
  </article>`;
}

function calendarMonths() {
  const base = new Date(calendarState.date.getFullYear(), calendarState.date.getMonth(), 1);
  if (calendarState.view === "year") {
    return Array.from({ length: 12 }, (_, index) => new Date(base.getFullYear(), index, 1));
  }
  if (calendarState.view === "quarter") {
    const start = Math.floor(base.getMonth() / 3) * 3;
    return Array.from({ length: 3 }, (_, index) => new Date(base.getFullYear(), start + index, 1));
  }
  return [base];
}

function nextThreeMonths(now) {
  return Array.from({ length: 3 }, (_, index) => new Date(now.getFullYear(), now.getMonth() + index, 1));
}

function upcomingEvents(events, today = new Date(), throughMonth = new Date(today.getFullYear(), Math.min(today.getMonth() + 2, 11), 1)) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const until = new Date(throughMonth.getFullYear(), throughMonth.getMonth() + 1, 0);
  return events.filter((event) => {
    for (const date = new Date(start); date <= until; date.setDate(date.getDate() + 1)) {
      if (eventTouchesDate(event, date)) return true;
    }
    return false;
  }).slice(0, 8);
}

function eventTouchesYear(event, year) {
  const start = new Date(year, 0, 1).getTime();
  const until = new Date(year, 11, 31).getTime();
  for (let time = start; time <= until; time += 24 * 60 * 60 * 1000) {
    if (eventTouchesDate(event, new Date(time))) return true;
  }
  return false;
}

function publicCalendarEvents(events) {
  const year = new Date().getFullYear();
  return events.filter((event) => eventTouchesYear(event, year));
}

function calendarSection(settings, copy) {
  const publicCalendar = window.SKBC_PUBLIC_CALENDAR;
  const now = new Date();
  const year = now.getFullYear();
  const months = nextThreeMonths(now);
  const years = new Set(months.map(month => month.getFullYear()));
  const events = [...new Set([...years].flatMap(value =>
    publicCalendar.eventsForYear(settings.events || [], value)
  ))];
  const upcoming = upcomingEvents(events, now, months.at(-1));
  return `<section class="section calendar-section" id="calendario">
    <div class="section-heading">
      <p class="eyebrow">${copy.calendar.eyebrow}</p>
      <h2>${copy.calendar.title}</h2>
      <p>${copy.calendar.text}</p>
    </div>
    <div class="calendar-home-actions">
      <a class="button" href="${publicCalendar.link(year,state.lang)}" target="_blank" rel="noopener noreferrer">${publicCalendar.buttonLabel(settings,year,state.lang)}</a>
      <a class="button secondary" href="${publicCalendar.link(year+1,state.lang)}" target="_blank" rel="noopener noreferrer">${publicCalendar.buttonLabel(settings,year+1,state.lang)}</a>
    </div>
    <div class="calendar-grid calendar-grid--quarter calendar-preview">
      ${months.map((month) => monthGrid(month, events, copy.calendar)).join("")}
    </div>
    <div class="calendar-list">
      ${upcoming.length ? upcoming.map((event) => {
        const text = eventCopy(event);
        return `<article style="--event-color:${event.color || "#1f6fa9"}">
          <span>${eventDateLabel(event)}</span>
          <h3>${escapeHtml(text.title || "")}</h3>
          <p>${escapeHtml(event.location || "")}${event.location && publicCalendar.description(text.description) ? " · " : ""}${escapeHtml(publicCalendar.description(text.description))}</p>
        </article>`;
      }).join("") : `<p>${copy.calendar.empty}</p>`}
    </div>
  </section>`;
}

function newsExpiryTime(item) {
  const expiresAt = String(item?.expiresAt || "").trim();
  if (!expiresAt) return null;
  const expiresDate = new Date(expiresAt);
  return Number.isFinite(expiresDate.getTime()) ? expiresDate.getTime() : null;
}

function visibleNewsItems(settings) {
  const now = Date.now();
  return (settings.news || [])
    .filter((item) => {
      if (!item || item.enabled === false) return false;
      const expiry = newsExpiryTime(item);
      return expiry === null || expiry > now;
    })
    .sort((a, b) => String(a.date || "9999-12-31").localeCompare(String(b.date || "9999-12-31")));
}

function podcastNews(settings) {
  const show = /^https:\/\/open\.spotify\.com\/show\/([a-zA-Z0-9]+)\/?(?:[?#].*)?$/.exec(settings.spotify || "");
  if (!show) return "";
  const url = `https://open.spotify.com/show/${show[1]}`;
  const labels = {
    es: ["Nuevos episodios los viernes a las 17:00 (hora peninsular)", "Escuchar en Spotify"],
    eu: ["Atal berriak ostiraletan 17:00etan (penintsulako ordua)", "Spotifyn entzun"],
    en: ["New episodes Fridays at 17:00 (mainland Spain time)", "Listen on Spotify"]
  };
  const [schedule, listen] = labels[state.lang] || labels.es;
  return `<article class="podcast-news">
    <div class="podcast-news__heading">
      <div><h3>Más allá del Dojo</h3><p>${schedule}</p></div>
      <a class="button" href="${url}" target="_blank" rel="noopener noreferrer">${listen}</a>
    </div>
    <iframe src="https://open.spotify.com/embed/show/${show[1]}" title="Más allá del Dojo · Spotify"
      width="100%" height="152" loading="lazy" allow="encrypted-media; fullscreen; picture-in-picture"></iframe>
  </article>`;
}

function calendarNewsItems(settings, now = new Date()) {
  const calendar = window.SKBC_PUBLIC_CALENDAR;
  if (!calendar) return [];
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(now);
  const limit = new Date(today + "T00:00:00Z");
  limit.setUTCDate(limit.getUTCDate() + 14);
  const through = limit.toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));
  const years = year === limit.getUTCFullYear() ? [year] : [year, limit.getUTCFullYear()];
  return (settings.events || []).flatMap(event => {
    if (event.featuredNews !== true || event.enabled === false || event.enabled === "false" ||
        (event.visibility && event.visibility !== "public")) return [];
    const expiry = newsExpiryTime({ expiresAt: event.newsExpiresAt });
    if (expiry !== null && expiry <= now.getTime()) return [];
    const date = years.flatMap(value => calendar.dates(event, value)).find(day => day >= today && day <= through);
    if (!date) return [];
    const inRange = !event.repeat?.enabled && date >= event.start && date <= (event.end || event.start);
    const start = inRange ? event.start : date;
    const end = inRange ? event.end || start : start;
    return [{
      date: start,
      image: event.newsImage,
      dateLabel: end === start ? start : start + " – " + end,
      color: /^#[0-9a-f]{6}$/i.test(event.color || "") ? event.color : "#1f6fa9",
      url: "/" + calendar.link(Number(date.slice(0, 4)), state.lang),
      languages: Object.fromEntries(Object.entries(event.languages || {}).map(([lang, entry]) => [
        lang, { title: entry.title || "", text: [calendar.description(entry.description), event.location].filter(Boolean).join(" · ") }
      ]))
    }];
  });
}

function upcomingNewsSection(settings, copy) {
  const news = [...visibleNewsItems(settings), ...calendarNewsItems(settings)]
    .sort((a, b) => String(a.date || "9999-12-31").localeCompare(String(b.date || "9999-12-31")));
  const labels = {
    es: ["Leer más", "Abrir enlace"],
    eu: ["Irakurri gehiago", "Ireki esteka"],
    en: ["Read more", "Open link"]
  };
  const [readMore, openLink] = labels[state.lang] || labels.es;
  const cards = news.map((item) => {
    const text = item.languages?.[state.lang] || item.languages?.es || {};
    const image = item.image ? `<img src="${escapeHtml(item.image)}" alt="" loading="lazy" />` : "";
    const url = /^(https?:\/\/|assets\/|\/(?!\/)|#)/i.test(item.url || "") ? item.url : "";
    return `<article class="news-card">
      <details>
        <summary>
          ${image}
          <span class="news-card__date">${escapeHtml(item.dateLabel || item.date || "")}</span>
          <h3>${escapeHtml(text.title || "")}</h3>
          <span class="news-card__read">${readMore}</span>
        </summary>
        <div class="news-card__detail">
          ${text.text ? `<p>${escapeHtml(text.text)}</p>` : ""}
          ${url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${openLink} ↗</a>` : ""}
        </div>
      </details>
    </article>`;
  });
  return `<section class="section soft" id="noticias">
    <div class="section-heading">
      <p class="eyebrow">${copy.news.eyebrow}</p>
      <h2>${copy.news.title}</h2>
      <p>${copy.news.text}</p>
    </div>
    <div class="news-carousel">
      ${cards.length ? `<div class="news-track">${cards.join("")}</div>` : `<p>${copy.news.empty}</p>`}
    </div>
    ${podcastNews(settings)}
  </section>`;
}

function trialSection(copy) {
  if (!copy.trial) return "";
  const steps = copy.trial.steps || [];
  return `<section class="section trial-section" id="primer-mes-gratis">
    <div class="trial-layout">
      <div class="trial-copy">
        <p class="eyebrow">${copy.trial.eyebrow}</p>
        <h2>${copy.trial.title}</h2>
        <p>${copy.trial.text}</p>
        <div class="trial-actions">
          <a class="button" href="${whatsappLink(copy.trial.cta)}" target="_blank" rel="noreferrer">${copy.trial.cta}</a>
          <a class="button secondary" href="#horarios">${copy.trial.secondary || copy.hero?.secondary || "Ver horarios"}</a>
        </div>
      </div>
      <div class="trial-steps">
        ${steps.map((step) => `<article>
          <span>${escapeHtml(step[0] || "")}</span>
          <h3>${escapeHtml(step[1] || "")}</h3>
          <p>${escapeHtml(step[2] || "")}</p>
        </article>`).join("")}
      </div>
    </div>
  </section>`;
}

function testimonialsSection(copy) {
  const testimonials = copy.testimonials?.items || [];
  const carouselItems = testimonials.length > 2 ? [...testimonials, ...testimonials] : testimonials;
  return `<section class="section testimonials-section" id="testimonios">
    <div class="section-heading">
      <p class="eyebrow">${copy.testimonials.eyebrow || "Testimonios"}</p>
      <h2>${copy.testimonials.title}</h2>
      <p>${copy.testimonials.text}</p>
      <a class="button secondary testimonial-jump" href="#testimonialForm">${copy.testimonials.cta || copy.testimonials.submit || "Enviar testimonio"}</a>
    </div>
    ${testimonials.length ? `<div class="testimonial-carousel ${testimonials.length > 2 ? "is-animated" : ""}" aria-label="${copy.testimonials.title}">
      <div class="testimonial-track">
      ${carouselItems.map((item, index) => {
        const [audience, quote, name, image, rating] = item;
        const realIndex = index % testimonials.length;
        return `<button class="testimonial-card" type="button" data-testimonial-index="${realIndex}" aria-label="${copy.testimonials.readFull || "Leer testimonio completo"}">
          ${name ? `<strong>${escapeHtml(name)}</strong>` : ""}
          ${ratingStars(rating)}
          ${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(name || audience)}" />` : ""}
          <span>${escapeHtml(audience || "")}</span>
          <blockquote>${escapeHtml(truncateText(quote))}</blockquote>
          <em>${copy.testimonials.readFull || "Leer completo"}</em>
        </button>`;
      }).join("")}
      </div>
    </div>` : `<p class="testimonial-empty">${copy.testimonials.empty || "Sin testimonios por el momento."}</p>`}
    <form class="testimonial-form" id="testimonialForm">
      <h3>${copy.testimonials.formTitle || copy.testimonials.title}</h3>
      ${copy.testimonials.formIntro ? `<p>${copy.testimonials.formIntro}</p>` : ""}
      <label>${copy.testimonials.name || "Nombre"}<input name="name" required /></label>
      <label>${copy.testimonials.role || "Relación con el club"}<select name="role">${(copy.testimonials.roles || []).map((role) => `<option>${role}</option>`).join("")}</select></label>
      <label>${copy.testimonials.rating || "Valoración"}<select name="rating">${[5, 4, 3, 2, 1].map((value) => `<option value="${value}">${value} / 5</option>`).join("")}</select></label>
      <label>${copy.testimonials.message || "Testimonio"}<textarea name="message" rows="4" required></textarea></label>
      <label>${copy.testimonials.photo || "Foto opcional"}<input name="photo" type="file" accept="image/png,image/jpeg,image/webp" /></label>
      ${antiSpamFields("testimonial")}
      <p>${copy.testimonials.consent || ""}</p>
      <button class="button" type="submit">${copy.testimonials.submit || "Enviar testimonio"}</button>
    </form>
  </section>`;
}

function kenshiSection(copy) {
  const kenshi = copy.kenshi || {};
  const perks = Array.isArray(kenshi.perks) ? kenshi.perks : [];
  const relationships = Array.isArray(kenshi.relationships) && kenshi.relationships.length
    ? kenshi.relationships
    : ["Alumno/a actual", "Padre/madre", "Antiguo alumno/a", "Quiero informarme"];
  return `<section class="section kenshi-section" id="kenshi">
    <div class="kenshi-layout">
      <div class="kenshi-copy">
        <p class="eyebrow">${kenshi.eyebrow || "Area privada"}</p>
        <h2>${kenshi.title || "Area Kenshi SKBC"}</h2>
        <p>${kenshi.text || "Solicita acceso al area privada del club. Revisaremos tu solicitud antes de activar el acceso."}</p>
        <div class="kenshi-perks">
          ${perks.map((item) => `<article><strong>${escapeHtml(item[0] || "")}</strong><span>${escapeHtml(item[1] || "")}</span></article>`).join("")}
        </div>
      </div>
      <form class="kenshi-form">
        <h3>${kenshi.formTitle || "Solicitar acceso"}</h3>
        <p>${kenshi.formIntro || "El acceso no es automatico. El club revisa cada solicitud."}</p>
        <label>${kenshi.name || "Nombre y apellidos"}<input name="full_name" required /></label>
        <label>${kenshi.email || "Email"}<input name="email" type="email" required /></label>
        <label>${kenshi.phone || "Telefono"}<input name="phone" inputmode="tel" /></label>
        <label>${kenshi.relationship || "Relacion con el club"}<select name="relationship">${relationships.map((option) => `<option>${escapeHtml(option)}</option>`).join("")}</select></label>
        <label>${kenshi.grade || "Grado o nivel"}<input name="grade" /></label>
        <label>${kenshi.message || "Mensaje"}<textarea name="message" rows="4"></textarea></label>
        ${antiSpamFields("kenshi-request")}
        <button class="button" type="submit">${kenshi.submit || "Enviar solicitud"}</button>
        <p class="kenshi-form-status" aria-live="polite"></p>
      </form>
    </div>
  </section>`;
}

function galleryCarousel(images = [], copy = t()) {
  const photos = Array.isArray(images) ? [...new Set(images.filter(Boolean))] : [];
  if (!photos.length) return "";
  const positions = state.content.settings.images?.positions?.gallery || [];
  const loopPhotos = photos.length > 1 ? [...photos, ...photos] : photos;
  return `<div class="gallery-carousel ${photos.length > 1 ? "is-animated" : ""}" aria-label="${copy.media?.title || "Galería"}">
    <div class="gallery-track">
      ${loopPhotos.map((image, index) => `<button class="gallery-photo" type="button" data-gallery-image="${escapeHtml(image)}" data-gallery-index="${index % photos.length}">
        <img src="${image}" alt="${copy.media?.title || "SKBC GIPUZKOA"} ${index % photos.length + 1}" loading="lazy" style="object-position:${escapeHtml(positions[index % photos.length] || "center center")}" />
      </button>`).join("")}
    </div>
  </div>`;
}

function learnSection(settings, copy) {
  const items = copy.learn.items || [
    ["Técnica", "Bases, desplazamientos, ataques, defensas y aplicaciones progresivas."],
    ["Filosofía", "Respeto, cooperación, autocontrol y desarrollo personal dentro y fuera del dojo."],
    ["Recursos", "Materiales de consulta para repasar conceptos y seguir aprendiendo entre clases."]
  ];
  const concepts = copy.learn.concepts || ["Chinkon Gyo", "Howa", "Taiso", "Kihon", "Waza", "Kappo", "Appo", "Seiho", "Embu", "Randori", "Ukemi"];
  const url = copy.learn.url || "#galeria";
  const externalAttrs = /^https?:\/\//.test(url) ? ` target="_blank" rel="noreferrer"` : "";
  return `<section class="section dark learn-section" id="aprendizaje">
    <div class="learn-layout">
      <div class="learn-copy">
        <p class="eyebrow">${copy.learn.eyebrow}</p>
        <h2>${copy.learn.title}</h2>
        <p>${copy.learn.text}</p>
        <div class="learn-pill-list">${concepts.map((concept) => `<span>${escapeHtml(concept)}</span>`).join("")}</div>
        <a class="button" href="${escapeHtml(url)}"${externalAttrs}>${copy.learn.button || "Ver recursos"}</a>
      </div>
      <div class="learn-panel">
        <div class="learn-photo" style="${backgroundImageStyle(settings.images.learn, "learn")}"></div>
        <div class="learn-cards">
          ${items.map((item, index) => `<article>
            <span>${String(index + 1).padStart(2, "0")}</span>
            <h3>${escapeHtml(item[0] || "")}</h3>
            <p>${escapeHtml(item[1] || "")}</p>
          </article>`).join("")}
        </div>
      </div>
    </div>
  </section>`;
}

function testimonialInboxConfig() {
  const config = state.content.settings.testimonialInbox || {};
  return {
    enabled: config.enabled === true || config.enabled === "true",
    supabaseUrl: String(config.supabaseUrl || "").replace(/\/+$/, ""),
    anonKey: String(config.anonKey || "").trim(),
    table: config.table || "skbc_testimonials",
    storageBucket: config.storageBucket || "skbc-testimonials"
  };
}

function orderInboxConfig() {
  const testimonialConfig = testimonialInboxConfig();
  const config = state.content.settings.orderInbox || {};
  return {
    enabled: config.enabled === true || config.enabled === "true",
    supabaseUrl: String(config.supabaseUrl || testimonialConfig.supabaseUrl || "").replace(/\/+$/, ""),
    anonKey: String(config.anonKey || testimonialConfig.anonKey || "").trim(),
    emailWebhookUrl: String(config.emailWebhookUrl || "").trim()
  };
}

function leadInboxConfig() {
  const testimonialConfig = testimonialInboxConfig();
  const config = state.content.settings.leadInbox || {};
  return {
    enabled: config.enabled === true || config.enabled === "true",
    supabaseUrl: String(config.supabaseUrl || testimonialConfig.supabaseUrl || "").replace(/\/+$/, ""),
    anonKey: String(config.anonKey || testimonialConfig.anonKey || "").trim(),
    table: config.table || "skbc_leads",
    emailWebhookUrl: String(config.emailWebhookUrl || "").trim()
  };
}

function kenshiInboxConfig() {
  const testimonialConfig = testimonialInboxConfig();
  const config = state.content.settings.kenshiInbox || {};
  return {
    enabled: config.enabled === true || config.enabled === "true",
    supabaseUrl: String(config.supabaseUrl || testimonialConfig.supabaseUrl || "").replace(/\/+$/, ""),
    anonKey: String(config.anonKey || testimonialConfig.anonKey || "").trim(),
    table: config.table || "skbc_kenshi_members",
    emailWebhookUrl: String(config.emailWebhookUrl || "").trim()
  };
}

function privateNotificationWebhookUrl() {
  const orderConfig = state.content.settings.orderInbox || {};
  const leadConfig = state.content.settings.leadInbox || {};
  const testimonialConfig = state.content.settings.testimonialInbox || {};
  const kenshiConfig = state.content.settings.kenshiInbox || {};
  return String(
    kenshiConfig.emailWebhookUrl ||
    orderConfig.emailWebhookUrl ||
    leadConfig.emailWebhookUrl ||
    testimonialConfig.emailWebhookUrl ||
    ""
  ).trim();
}

function postPrivateNotification(type, subject, lines, payload = {}) {
  postManagementTelegramNotification(type, payload);
  const url = privateNotificationWebhookUrl();
  if (!url) return;
  const message = Array.isArray(lines) ? lines.filter(Boolean).join("\n") : String(lines || "");
  fetch(url, {
    method: "POST",
    mode: "no-cors",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      notification_type: type,
      type,
      subject,
      title: subject,
      message,
      email_to: "alvarocalvo8@gmail.com",
      page_lang: state.lang,
      source: "website",
      submitted_at: new Date().toISOString(),
      payload,
      ...payload
    })
  }).catch(() => {});
}

function postManagementTelegramNotification(type, payload) {
  if (!['testimonial', 'kenshi'].includes(type) || !payload?.id) return;
  fetch('https://skbc.vercel.app/api/external/website-alerts', {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ type, id: payload.id })
  }).catch(() => {});
}

function antiSpamFields(context = "form") {
  return `
    <label class="skbc-antispam" aria-hidden="true" tabindex="-1">
      Deja este campo vacio
      <input name="website_url" tabindex="-1" autocomplete="off" data-skbc-honeypot="${escapeHtml(context)}" />
    </label>
    <input type="hidden" name="form_started_at" value="${formStartedAt}" />
  `;
}

function verifyPublicForm(formElement, kind, options = {}) {
  const form = new FormData(formElement);
  const honeypot = String(form.get("website_url") || "").trim();
  const started = Number(form.get("form_started_at") || formStartedAt);
  const elapsed = Date.now() - (Number.isFinite(started) ? started : formStartedAt);
  const minMs = options.minMs || 2500;
  const cooldownMs = options.cooldownMs || 45000;
  const cooldownKey = `skbc_form_cooldown_${kind}`;
  const lastSent = Number(localStorage.getItem(cooldownKey) || 0);
  if (honeypot) {
    throw new Error("Solicitud bloqueada por seguridad.");
  }
  if (elapsed < minMs) {
    throw new Error("Espera unos segundos antes de enviar el formulario.");
  }
  if (lastSent && Date.now() - lastSent < cooldownMs) {
    const seconds = Math.ceil((cooldownMs - (Date.now() - lastSent)) / 1000);
    throw new Error(`Espera ${seconds} segundo(s) antes de volver a enviar.`);
  }
  localStorage.setItem(cooldownKey, String(Date.now()));
}

async function submitLeadToSupabase(lead) {
  const config = leadInboxConfig();
  if (!config.enabled || !config.supabaseUrl || !config.anonKey) return false;
  const response = await fetch(`${config.supabaseUrl}/rest/v1/${config.table}`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify(lead)
  });
  if (!response.ok) throw new Error("No se pudo guardar el contacto en Supabase");
  postPrivateNotification("contact", "Nuevo contacto abierto en SKBC GIPUZKOA", [
    "Nuevo contacto abierto en la bandeja privada.",
    "",
    `Nombre: ${lead.name || "No indicado"}`,
    `Teléfono: ${lead.phone || "No indicado"}`,
    `Email: ${lead.email || "No indicado"}`,
    `Interés: ${lead.interest || "No indicado"}`,
    `Idioma: ${lead.page_lang || state.lang}`,
    "",
    `Mensaje: ${lead.message || "Sin mensaje"}`,
    "",
    "Revísalo en el admin de SKBC GIPUZKOA."
  ], lead);
  return true;
}

async function submitKenshiRequestToSupabase(request) {
  const config = kenshiInboxConfig();
  if (!config.enabled || !config.supabaseUrl || !config.anonKey) return false;
  const requestWithId = { ...request, id: request.id || crypto.randomUUID() };
  const response = await fetch(`${config.supabaseUrl}/rest/v1/${config.table}`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify(requestWithId)
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.message || "No se pudo guardar la solicitud Kenshi");
  }
  postPrivateNotification("kenshi", "Nueva solicitud de Área Kenshi", [
    "Nueva solicitud de acceso al Área Kenshi.",
    "",
    `Nombre: ${request.full_name || "No indicado"}`,
    `Email: ${request.email || "No indicado"}`,
    `Teléfono: ${request.phone || "No indicado"}`,
    `Relación: ${request.relationship || "No indicado"}`,
    "",
    `Mensaje: ${request.message || "Sin mensaje"}`,
    "",
    "Revísalo en el admin de SKBC GIPUZKOA."
  ], requestWithId);
  return true;
}

async function signUpKenshiUser(request) {
  const config = kenshiInboxConfig();
  if (!config.enabled || !config.supabaseUrl || !config.anonKey) throw new Error("El Area Kenshi todavia no esta conectada");
  const authResponse = await fetch(`${config.supabaseUrl}/auth/v1/signup`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email: request.email,
      password: request.password,
      data: {
        full_name: request.full_name,
        phone: request.phone,
        relationship: request.relationship,
        grade: request.grade
      }
    })
  });
  const authResult = await authResponse.json();
  if (!authResponse.ok) {
    throw new Error(authResult.error_description || authResult.msg || "No se pudo crear la cuenta");
  }
  const { password, ...safeRequest } = request;
  await submitKenshiRequestToSupabase({
    ...safeRequest,
    status: "pending",
    source: "kenshi_signup"
  });
  return authResult;
}

async function loginKenshiUser(email, password) {
  const config = kenshiInboxConfig();
  if (!config.enabled || !config.supabaseUrl || !config.anonKey) throw new Error("El Area Kenshi todavia no esta conectada");
  const response = await fetch(`${config.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email, password })
  });
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error_description || result.msg || "No se pudo iniciar sesion");
  }
  return result;
}

async function loadKenshiAccessForSession(session) {
  const config = kenshiInboxConfig();
  const email = session?.user?.email;
  if (!email) return null;
  const response = await fetch(`${config.supabaseUrl}/rest/v1/${config.table}?email=eq.${encodeURIComponent(email)}&select=*&order=created_at.desc&limit=1`, {
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json"
    }
  });
  const rows = await response.json();
  if (!response.ok) {
    throw new Error(rows.message || "No se pudo comprobar el acceso Kenshi");
  }
  return rows[0] || null;
}

function kenshiMessagesTable() {
  return "skbc_kenshi_messages";
}

async function loadKenshiMessagesForSession(session) {
  const config = kenshiInboxConfig();
  const email = session?.user?.email;
  if (!config.enabled || !config.supabaseUrl || !config.anonKey || !email) return [];
  const response = await fetch(`${config.supabaseUrl}/rest/v1/${kenshiMessagesTable()}?member_email=eq.${encodeURIComponent(email)}&select=*&order=created_at.desc&limit=6`, {
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json"
    }
  });
  const rows = await response.json().catch(() => []);
  if (!response.ok) return [];
  return Array.isArray(rows) ? rows : [];
}

async function submitKenshiMessage(session, access, payload) {
  const config = kenshiInboxConfig();
  if (!config.enabled || !config.supabaseUrl || !config.anonKey || !session?.access_token) {
    throw new Error("La comunicacion Kenshi todavia no esta activada");
  }
  const response = await fetch(`${config.supabaseUrl}/rest/v1/${kenshiMessagesTable()}`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify({
      member_id: access?.id || null,
      member_email: access?.email || session.user?.email || "",
      member_name: access?.full_name || session.user?.user_metadata?.full_name || session.user?.email || "Kenshi",
      subject: payload.subject,
      message: payload.message,
      status: "open",
      page_lang: state.lang
    })
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.message || "No se pudo guardar el mensaje Kenshi");
  }
  return true;
}

async function uploadTestimonialPhoto(file) {
  const config = testimonialInboxConfig();
  if (!config.enabled || !config.supabaseUrl || !config.anonKey) return false;
  if (!file || !file.size) return "";
  const extension = file.name.includes(".") ? file.name.split(".").pop().toLowerCase() : "jpg";
  const safeName = file.name
    .replace(/\.[^.]+$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42) || "testimonio";
  const filePath = `${Date.now()}-${safeName}.${extension}`;
  const response = await fetch(`${config.supabaseUrl}/storage/v1/object/${config.storageBucket}/${filePath}`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      "Content-Type": file.type || "application/octet-stream",
      "x-upsert": "false"
    },
    body: file
  });
  if (!response.ok) throw new Error("No se pudo subir la foto del testimonio");
  return `${config.supabaseUrl}/storage/v1/object/public/${config.storageBucket}/${filePath}`;
}

async function submitTestimonialToSupabase(payload, photoFile) {
  const config = testimonialInboxConfig();
  if (!config.enabled || !config.supabaseUrl || !config.anonKey) return false;
  const photoUrl = await uploadTestimonialPhoto(photoFile);
  const body = photoUrl
    ? { ...payload, id: payload.id || crypto.randomUUID(), photo_url: photoUrl }
    : { ...payload, id: payload.id || crypto.randomUUID() };
  const insert = (insertBody) => fetch(`${config.supabaseUrl}/rest/v1/${config.table}`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify(insertBody)
  });
  let response = await insert(body);
  if (!response.ok && (body.photo_url || body.rating)) {
    const fallbackBody = { ...body };
    delete fallbackBody.photo_url;
    delete fallbackBody.rating;
    response = await insert(fallbackBody);
  }
  if (!response.ok) throw new Error("No se pudo guardar el testimonio en Supabase");
  postPrivateNotification("testimonial", "Nuevo testimonio pendiente en SKBC GIPUZKOA", [
    "Hay un nuevo testimonio pendiente de revisar.",
    "",
    `Nombre: ${body.name || "No indicado"}`,
    `Perfil: ${body.role || "No indicado"}`,
    `Estrellas: ${body.rating || "No indicado"}`,
    `Idioma: ${body.page_lang || state.lang}`,
    body.photo_url ? `Foto: ${body.photo_url}` : "",
    "",
    `Testimonio: ${body.message || "Sin texto"}`,
    "",
    "Apruébalo o descártalo desde el admin."
  ], body);
  return true;
}

function faqSection(copy) {
  const items = copy.faq?.items || [];
  if (!items.length) return "";
  return `<section class="section soft faq-section" id="faq">
    <div class="section-heading">
      <p class="eyebrow">${copy.faq.eyebrow || "Preguntas frecuentes"}</p>
      <h2>${copy.faq.title}</h2>
      <p>${copy.faq.text}</p>
    </div>
    <div class="faq-list">
      ${items.map((item) => `<details>
        <summary>${item[0] || ""}</summary>
        <p>${item[1] || ""}</p>
      </details>`).join("")}
    </div>
  </section>`;
}

function money(value) {
  const cents = Number(value || 0);
  return new Intl.NumberFormat(state.lang === "eu" ? "eu-ES" : `${state.lang}-ES`, {
    style: "currency",
    currency: "EUR"
  }).format(cents / 100);
}

const MERCH_CATEGORIES = [
  { key: "gi", label: "Dogis" },
  { key: "belt", label: "Obis" },
  { key: "club", label: "Ropa del club" },
  { key: "other", label: "Otros" }
];

const APPROVED_FALLBACK_CATALOG = [
  ["10000", "Karate Gi Basic 6.5 oz"],
  ["10010", "Karate Gi Training 9 oz"],
  ["10021", "Karate Gi Training Lite 2"],
  ["10041", "Karate Gi Shinsei 11 oz"],
  ["10050", "Karate Gi Legacy II 14 oz"],
  ["10060", "Karate Gi Kumite ProWear"],
  ["10070", "Karate Gi Kata Budokan 12 oz"],
  ["10080", "Karate Gi Kumite Training UpCycle"],
  ["10081", "Karate Gi Kumite ProWear Hyperlite QS"],
  ["BELT-WHITE", "Cinturón blanco"],
].map(([reference, name], index) => ({
  id: `fallback-${reference}`,
  name,
  description: "Referencia aprobada del catálogo SKBC.",
  brand: "Fujimae",
  supplier_reference: reference,
  category: reference === "BELT-WHITE" ? "belt" : "gi",
  image_url: reference === "BELT-WHITE" ? "assets/logo-skbc-full.png" : `assets/products/fujimae/${reference}.webp`,
  source_url: "",
  image_attribution: "Imagen orientativa del catálogo aprobado SKBC",
  sort_order: index,
}));

function productCategory(product) {
  const category = String(product.category || "").toLowerCase();
  if (["gi", "dogi", "dogis"].includes(category)) return "gi";
  if (["belt", "cinturon", "cinturones"].includes(category)) return "belt";
  if (["club", "clothing", "ropa"].includes(category)) return "club";
  return "other";
}

function productVariants(productId) {
  return state.merchCatalog.variants.filter((variant) => variant.product_id === productId);
}

function activeVariantPrice(variant) {
  if (Number.isInteger(variant.effective_price_cents)) return variant.effective_price_cents;
  const promotionStarted = !variant.promotion_starts_at || new Date(variant.promotion_starts_at) <= new Date();
  const promotionOpen = !variant.promotion_ends_at || new Date(variant.promotion_ends_at) >= new Date();
  return variant.promotion_is_active && promotionStarted && promotionOpen
    ? variant.promotion_price_cents
    : variant.price_cents;
}

function merchProductCard(product) {
  const orderable = state.merchCatalog.catalogSource !== "fallback" && productVariants(product.id).some((variant) => variant.is_orderable !== false);
  const sizeGuide = productCategory(product) === "gi"
    ? `<button class="merch-size-thumb" type="button" data-open-size-guide><img src="assets/guides/guia-tallas-dogis.png" alt="Vista previa de la guía de tallas" /><span>Guía de tallas · Ver en grande</span></button>`
    : "";
  return `<article class="merch-product">
    <details class="merch-product__details">
      <summary class="merch-product__summary">
        <div class="merch-product__image">
          <img src="${escapeHtml(product.image_url || "assets/logo-skbc-full.png")}" alt="Imagen orientativa de ${escapeHtml(product.name)}" loading="lazy" />
        </div>
        <div class="merch-product__heading">
          <span>Ref. ${escapeHtml(product.supplier_reference)}</span>
          <h3>${escapeHtml(product.name)}</h3>
          <strong class="merch-product__toggle"><span>Ver detalles</span><i aria-hidden="true"></i></strong>
        </div>
      </summary>
      <div class="merch-product__body">
        <p>${escapeHtml(product.description || "Material disponible por encargo a través del club.")}</p>
        ${sizeGuide}
        <div class="merch-actions">
          <button class="button" type="button" data-order-product="${product.id}" ${orderable ? "" : "disabled"}>${orderable ? "Añadir al pedido" : "Pendiente de confirmación"}</button>
        </div>
      </div>
    </details>
  </article>`;
}

function merchCatalogHtml() {
  let notice = "";
  if (state.merchCatalog.status === "loading" || state.merchCatalog.status === "idle") {
    notice = `<div class="merch-status merch-status--loading" role="status"><span></span><strong>Cargando catálogo...</strong></div>`;
  } else if (state.merchCatalog.status === "error") {
    notice = `<div class="merch-status merch-status--error" role="alert"><strong>No se pudo cargar el catálogo.</strong><p>${escapeHtml(state.merchCatalog.error)}</p><button class="button secondary" type="button" data-retry-merch>Reintentar</button></div>`;
  } else if (!state.merchCatalog.products.length) {
    notice = `<div class="merch-status" role="status"><strong>Catálogo temporalmente vacío</strong><p>Vuelve a consultarlo más tarde.</p></div>`;
  }
  const fallbackNotice = state.merchCatalog.catalogSource === "fallback"
    ? `<div class="merch-status merch-status--error" role="status"><strong>Catálogo orientativo</strong><p>Disponibilidad y precios pendientes de confirmación. El pedido online está desactivado hasta recuperar la conexión.</p><button class="button secondary" type="button" data-retry-merch>Reintentar</button></div>`
    : "";
  return notice + fallbackNotice + MERCH_CATEGORIES.map(({ key, label }) => {
    const products = state.merchCatalog.products.filter((product) => productCategory(product) === key);
    return `<details class="merch-category">
      <summary class="merch-category__heading"><span class="merch-category__title"><strong>${label}</strong><small data-merch-count="${products.length}">${products.length}</small></span><span class="merch-category__toggle"><span>Ver artículos</span><i aria-hidden="true"></i></span></summary>
      <div class="merch-category__content">
        ${products.length ? `<div class="merch-grid">${products.map(merchProductCard).join("")}</div>` : `<p class="merch-category__empty" data-merch-empty>Sin artículos disponibles ahora mismo.</p>`}
        <div class="merch-clothing-catalog" data-clothing-catalog="${key}"></div>
      </div>
    </details>`;
  }).join("");
}

function merchCartHtml(copy) {
  if (!state.merchCart.length) return `<p class="merch-empty">${copy.merch.emptyOrder || "Tu pedido está vacío."}</p>`;
  const total = state.merchCart.reduce((sum, line) => sum + activeVariantPrice(line) * line.quantity, 0);
  return `<ul class="merch-cart-list">
    ${state.merchCart.map((line) => `<li>
      <span><strong>${escapeHtml(line.productName)}</strong><small>Para ${escapeHtml(line.recipient)} · ${escapeHtml(line.variantName)} · x${line.quantity}</small></span>
      <span class="merch-cart-list__price">${money(activeVariantPrice(line) * line.quantity)}</span>
      <button type="button" data-remove-merch="${line.lineId}" aria-label="Quitar ${escapeHtml(line.productName)} del pedido">×</button>
    </li>`).join("")}
  </ul>
  <p class="merch-total">${copy.merch.total}: <strong>${money(total)}</strong></p>`;
}

function merchVariantOptions(productId) {
  const product = state.merchCatalog.products.find((item) => item.id === productId);
  return productVariants(productId).map((variant) => {
    const size = variant.attributes?.size || variant.name;
    const color = variant.attributes?.color;
    const label = ["belt", "club"].includes(productCategory(product || {})) && color ? `${color} · ${size}` : size;
    return `<option value="${variant.id}">${escapeHtml(label)} · ${money(activeVariantPrice(variant))}</option>`;
  }).join("");
}

function merchDrawer(copy, settings) {
  const firstProduct = state.merchCatalog.products[0];
  return `<div class="merch-drawer-shell" data-merch-drawer aria-hidden="true">
    <button class="merch-drawer__backdrop" type="button" data-close-merch aria-label="Cerrar pedido"></button>
    <aside class="merch-drawer" role="dialog" aria-modal="true" aria-labelledby="merchDrawerTitle" tabindex="-1">
      <header class="merch-drawer__header">
        <div><span>Pedido de material</span><h3 id="merchDrawerTitle">${copy.merch.orderTitle}</h3></div>
        <button type="button" data-close-merch aria-label="Cerrar pedido">×</button>
      </header>
      <div class="merch-drawer__body">
        <form class="merch-line-form">
          <h4>Añadir artículo</h4>
          <label>Artículo<select name="productId" required>${state.merchCatalog.products.map((product) => `<option value="${product.id}">${escapeHtml(product.name)}</option>`).join("")}</select></label>
          <div class="merch-form-row">
            <label>Talla / variante<select name="variantId" required>${firstProduct ? merchVariantOptions(firstProduct.id) : ""}</select></label>
            <label>Cantidad<input name="quantity" type="number" min="1" max="10" value="1" required /></label>
          </div>
          <label>Nombre de quien lo usará<input name="recipient" autocomplete="off" required /></label>
          <p class="merch-line-price" data-merch-line-price></p>
          <button class="button secondary" type="submit">Añadir línea</button>
        </form>

        <section class="merch-cart" aria-labelledby="merchCartTitle">
          <h4 id="merchCartTitle">Tu pedido</h4>
          <div id="merchCart">${merchCartHtml(copy)}</div>
        </section>

        <section class="merch-size-guide">
          <div><strong>${copy.merch.sizeGuideTitle || "Guía de tallas"}</strong><span>Consulta la tabla antes de elegir la talla.</span></div>
          <button class="button secondary" type="button" data-open-size-guide>Ver guía de tallas</button>
        </section>

        <form class="merch-form" novalidate>
          <h4>${copy.merch.buyerTitle}</h4>
          <label>${copy.merch.name}<input name="name" autocomplete="name" required /></label>
          <div class="merch-form-row">
            <label>${copy.merch.email}<input name="email" type="email" autocomplete="email" required /></label>
            <label>${copy.merch.phone}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required /></label>
          </div>
          <label>Número de socio/a <span>(opcional)</span><input name="memberReference" autocomplete="off" /></label>
          <label>${copy.merch.comments} <span>(opcional)</span><textarea name="comments" rows="3"></textarea></label>
          <label class="merch-privacy"><input name="privacyAccepted" type="checkbox" required /> <span>Acepto que SKBC use estos datos para gestionar este pedido.</span></label>
          <p class="merch-order-note">${settings.merch?.note || "El club confirmará disponibilidad y pago."}</p>
          <button class="button" type="submit" ${state.merchCart.length ? "" : "disabled"}>${copy.merch.send}</button>
          <p class="merch-form-status merch-status--${state.merchOrder.status}" aria-live="polite">${escapeHtml(state.merchOrder.message)}</p>
        </form>
      </div>
    </aside>
    <div class="merch-size-modal" data-size-guide-modal aria-hidden="true">
      <button class="merch-size-modal__backdrop" type="button" data-close-size-guide aria-label="Cerrar guía de tallas"></button>
      <section class="merch-size-modal__panel" role="dialog" aria-modal="true" aria-labelledby="merchSizeGuideTitle" tabindex="-1">
        <header><div><span>Dogis Fujimae</span><h3 id="merchSizeGuideTitle">Guía de tallas</h3></div><button type="button" data-close-size-guide aria-label="Cerrar guía de tallas">×</button></header>
        <div><img src="assets/guides/guia-tallas-dogis.png" alt="Tabla de tallas de dogis por estatura" /></div>
      </section>
    </div>
  </div>`;
}

async function loadMerchCatalog() {
  const config = orderInboxConfig();
  if (!config.enabled || !config.supabaseUrl || !config.anonKey) throw new Error("La tienda todavía no está conectada.");
  state.merchCatalog = { status: "loading", catalogSource: "remote", products: [], variants: [], error: "" };
  const headers = { apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}` };
  const response = await fetch(`${config.supabaseUrl}/rest/v1/skbc_merch_catalog_public?select=product_id,product_name,description,brand,product_supplier_reference,category,recommended_level,weight,image_url,source_url,image_attribution,product_sort_order,variant_id,sku,variant_name,attributes,price_cents,effective_price_cents,variant_sort_order&order=product_sort_order.asc,variant_sort_order.asc`, { headers });
  if (!response.ok) throw new Error("Comprueba la conexión e inténtalo de nuevo.");
  const rows = await response.json();
  const productsById = new Map();
  const variants = rows.map((row) => {
    if (!productsById.has(row.product_id)) productsById.set(row.product_id, {
      id: row.product_id,
      name: row.product_name,
      description: row.description,
      brand: row.brand,
      supplier_reference: row.product_supplier_reference,
      category: row.category,
      recommended_level: row.recommended_level,
      weight: row.weight,
      image_url: row.image_url,
      source_url: row.source_url,
      image_attribution: row.image_attribution,
      sort_order: row.product_sort_order,
    });
    return {
      id: row.variant_id,
      product_id: row.product_id,
      sku: row.sku,
      name: row.variant_name,
      attributes: row.attributes,
      price_cents: row.price_cents,
      effective_price_cents: row.effective_price_cents,
      sort_order: row.variant_sort_order,
      is_orderable: true,
    };
  });
  state.merchCatalog = { status: "ready", catalogSource: "remote", products: [...productsById.values()], variants, error: "" };
}

async function submitMerchOrderToSupabase(payload) {
  const config = orderInboxConfig();
  if (!config.enabled || !config.supabaseUrl || !config.anonKey) throw new Error("La tienda todavía no está conectada.");
  const response = await fetch(`${config.supabaseUrl}/rest/v1/rpc/submit_skbc_merch_order`, {
    method: "POST",
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${config.anonKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.message || "No se pudo enviar el pedido.");
  return Array.isArray(result) ? result[0] : result;
}

const clothingStoreUrl = "https://skbc.vercel.app/tienda";
const clothingStoreCopy = {
  es: ["Ver tallas y pedir", "No se pudo cargar la ropa. Abrir la tienda"],
  eu: ["Ikusi neurriak eta eskatu", "Ezin izan da arropa kargatu. Ireki denda"],
  en: ["View sizes and order", "Clothing could not be loaded. Open the store"],
};
let clothingCatalogRequest;

async function bindClothingCatalog() {
  const catalogs = Array.from(document.querySelectorAll("[data-clothing-catalog]"));
  if (!catalogs.length) return;
  const [openShop, failed] = clothingStoreCopy[state.lang];
  const money = new Intl.NumberFormat(state.lang, { style: "currency", currency: "EUR" });
  clothingCatalogRequest ??= fetch(new URL("/api/shop/catalog", clothingStoreUrl), { cache: "no-store" })
    .then(response => {
      if (!response.ok) throw new Error("Catalog unavailable");
      return response.json();
    })
    .catch(() => {
      clothingCatalogRequest = undefined;
      return null;
    });
  const result = await clothingCatalogRequest;
  if (!catalogs[0].isConnected) return;
  if (!result) {
    const catalog = catalogs.find(element => element.dataset.clothingCatalog === "club");
    const link = document.createElement("a");
    link.href = clothingStoreUrl;
    link.textContent = failed;
    catalog.replaceChildren(link);
    return;
  }

  for (const catalog of catalogs) {
    catalog.replaceChildren();
    const products = result.products.filter(product => product.section === catalog.dataset.clothingCatalog);
    const category = catalog.closest(".merch-category");
    const count = category.querySelector("[data-merch-count]");
    count.textContent = Number(count.dataset.merchCount) + products.length;
    const empty = category.querySelector("[data-merch-empty]");
    if (empty) empty.hidden = products.length > 0;
    if (products.length) category.open = true;

    for (const product of products) {
      const card = document.createElement("article");
      card.className = "merch-clothing-card";
      const title = document.createElement("h4");
      title.textContent = product.name;
      if (product.image) {
        try {
          const url = new URL(product.image, clothingStoreUrl);
          if (url.protocol === "https:" && !["www.icloud.com", "icloud.com"].includes(url.hostname)) {
            const image = document.createElement("img");
            image.src = url.href;
            image.alt = "";
            image.loading = "lazy";
            image.referrerPolicy = "no-referrer";
            image.addEventListener("error", () => image.remove());
            card.append(image);
          }
        } catch {
          // An invalid image does not prevent the product from being displayed.
        }
      }
      const price = document.createElement("strong");
      price.textContent = [...product.prices].sort((a, b) => a - b).map(cents => money.format(cents / 100)).join(" – ");
      const sizes = document.createElement("p");
      sizes.textContent = product.sizes.join(" · ");
      const link = document.createElement("a");
      link.href = clothingStoreUrl;
      link.textContent = openShop;
      link.setAttribute("aria-label", `${openShop} · ${product.name}`);
      card.append(title, price, sizes, link);
      catalog.append(card);
    }
  }
}

function merchSection(settings) {
  if (settings.merch?.enabled === false) return "";
  const [title, description, action] = {
    es: ["Tienda del club", "Consulta los dogis, obis, ropa y material del club.", "Entrar en la tienda del club"],
    eu: ["Klubeko denda", "Ikusi klubeko dogiak, obiak, arropa eta materiala.", "Sartu klubeko dendan"],
    en: ["Club store", "Browse the club’s dogis, belts, clothing and equipment.", "Enter the club store"]
  }[state.lang];
  return `<section class="section merch-section" id="merchandising" aria-labelledby="club-store-title">
    <div class="merch-hero merch-store-entry">
      <div><h2 id="club-store-title">${title}</h2><p>${description}</p></div>
      <a class="button merch-store-cta" href="${clothingStoreUrl}"><span>${action}</span><span class="merch-store-arrow" aria-hidden="true">→</span></a>
    </div>
  </section>`;
}

function parsePerson(person) {
  if (Array.isArray(person)) {
    const rawName = String(person[0] || "");
    const rawRole = String(person[1] || "");
    const [nameFromCombined, roleFromCombined = ""] = rawName.split(/\s*·\s*/);
    return {
      name: rawRole ? rawName : nameFromCombined,
      role: rawRole || roleFromCombined,
      text: person[2] || "",
      image: person[3] || ""
    };
  }
  const [name, role] = String(person).split(" · ");
  return { name, role: role || "", text: "", image: "" };
}

function profileText(person, group) {
  if (person.text) return person.text;
  const samePersonText = findPersonTextByName(person.name);
  if (samePersonText) return samePersonText;
  if (state.lang === "eu") {
    if (group === "technical") {
      return `${person.name} SKBC GIPUZKOAko talde teknikoaren parte da, eta klubaren espirituari leiala den praktika hurbila eta jarraitua transmititzen laguntzen du.`;
    }
    return `${person.name} SKBC GIPUZKOAko zuzendaritzaren parte da, klubaren antolaketan eta eguneroko funtzionamenduan lagunduz.`;
  }
  if (state.lang === "en") {
    if (group === "technical") {
      return `${person.name} is part of the SKBC GIPUZKOA technical team and helps transmit a close, consistent practice faithful to the spirit of the club.`;
    }
    return `${person.name} is part of the SKBC GIPUZKOA board, helping with the organisation and daily running of the club.`;
  }
  if (group === "technical") {
    return `${person.name} forma parte del equipo técnico de SKBC GIPUZKOA y ayuda a transmitir una práctica cercana, constante y fiel al espíritu del club.`;
  }
  return `${person.name} forma parte de la directiva de SKBC GIPUZKOA, colaborando en la organización y el funcionamiento diario del club.`;
}

function findPersonTextByName(name = "") {
  const normalized = normalizeName(String(name || "").split(/\s*Â·\s*|\s*Ã‚Â·\s*/)[0]);
  if (!normalized) return "";
  const copy = t();
  if (normalizeName(copy.instructor?.title || "") === normalized) {
    return [copy.instructor?.text, copy.instructor?.extra].filter(Boolean).join("\n\n");
  }
  const candidates = [
    ...(copy.technicalTeam?.leads || []),
    ...(copy.technicalTeam?.members || [])
  ];
  for (const item of candidates) {
    const profile = parsePerson(item);
    if (normalizeName(profile.name || "") === normalized && profile.text) return profile.text;
  }
  return "";
}

function normalizeName(name) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function imagePosition(key, fallback = "center center") {
  return state.content.settings.images?.positions?.[key] || fallback;
}

function backgroundImageStyle(image, positionKey, fallback = "center center") {
  return `background-image:url('${image}');background-position:${imagePosition(positionKey, fallback)}`;
}

function personImageKey(profile) {
  const name = String(profile.name || "").split(/\s*·\s*|\s*Â·\s*|\s*Ã‚Â·\s*/)[0];
  const normalized = normalizeName(name);
  if (normalized === "alvaro calvo") return "alvaro";
  if (normalized === "inaki ventureira") return "inaki";
  if (normalized === "andoni dominguez") return "andoni";
  if (normalized === "oskar mateos") return "oskar";
  if (normalized === "asier azurmendi") return "asier";
  if (normalized === "igone lasa") return "igone";
  if (normalized === "inaki iturrioz") return "iturrioz";
  if (normalized === "bharat martin") return "bharat";
  if (normalized === "pablo sanchez") return "pablo";
  if (normalized === "uxue garikano") return "uxue";
  if (normalized === "jorge redondo") return "jorge";
  return "";
}

function personImage(profile, index) {
  if (profile.image) return profile.image;
  const people = state.content.settings.images.people || {};
  const key = personImageKey(profile);
  if (key) return people[key];
  const name = String(profile.name || "").split(/\s*·\s*|\s*Â·\s*/)[0];
  const normalized = normalizeName(name);
  if (normalized === "alvaro calvo") return people.alvaro;
  if (normalized === "inaki ventureira") return people.inaki;
  if (normalized === "andoni dominguez") return people.andoni;
  if (normalized === "oskar mateos") return people.oskar;
  if (normalized === "asier azurmendi") return people.asier;
  if (normalized === "igone lasa") return people.igone;
  if (normalized === "inaki iturrioz") return people.iturrioz;
  if (normalized === "bharat martin") return people.bharat;
  if (normalized === "pablo sanchez") return people.pablo;
  if (normalized === "uxue garikano") return people.uxue;
  if (normalized === "jorge redondo") return people.jorge;
  return "";
}

function personButton(person, group, index, extraClass = "") {
  const profile = parsePerson(person);
  const image = personImage(profile, index);
  const position = imagePosition(personImageKey(profile), "center 18%");
  const data = JSON.stringify({
    name: profile.name,
    role: profile.role,
    text: profileText(profile, group),
    image,
    position
  });
  return `<button class="person-card ${extraClass}" type="button" data-profile='${escapeHtml(data)}'>
    ${image ? `<span class="person-card__photo"><img src="${image}" alt="${profile.name}" style="object-position:${escapeHtml(position)}" /></span>` : ""}
    <span>${profile.role}</span>
    <strong>${profile.name}</strong>
  </button>`;
}

function personCarousel(items = [], group = "technical", startIndex = 0) {
  const people = Array.isArray(items) ? items.filter(Boolean) : [];
  if (!people.length) return "";
  const loopPeople = people.length > 1 ? [...people, ...people] : people;
  return `<div class="person-carousel ${people.length > 1 ? "is-animated" : ""}">
    <div class="person-track">
      ${loopPeople.map((item, index) => personButton(item, group, startIndex + (index % people.length), "person-card--carousel")).join("")}
    </div>
  </div>`;
}

function absoluteUrl(path = "") {
  if (/^https?:\/\//.test(path)) return path;
  return `https://www.skbcgipuzkoa.com/${String(path).replace(/^\/+/, "")}`;
}

function localizedUrl(lang = state.lang) {
  return lang === "es" ? "https://www.skbcgipuzkoa.com/" : `https://www.skbcgipuzkoa.com/?lang=${lang}`;
}

function ensureMeta(selector, create) {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = create();
    document.head.appendChild(element);
  }
  return element;
}

function setMetaContent(selector, attrs, content) {
  const element = ensureMeta(selector, () => {
    const meta = document.createElement("meta");
    Object.entries(attrs).forEach(([key, value]) => meta.setAttribute(key, value));
    return meta;
  });
  element.setAttribute("content", content || "");
}

function setLink(selector, attrs) {
  const element = ensureMeta(selector, () => {
    const link = document.createElement("link");
    Object.entries(attrs).forEach(([key, value]) => link.setAttribute(key, value));
    return link;
  });
  Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, value));
}

function analyticsId() {
  const id = String(systemSettings().googleAnalyticsId || "").trim();
  return /^G-[A-Z0-9]+$/i.test(id) ? id : "";
}

function setupAnalytics() {
  if (window.SKBC_ADMIN_PREVIEW === true) return;
  const id = analyticsId();
  if (!id || document.querySelector("script[data-google-analytics]")) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(){ window.dataLayer.push(arguments); };
  window.gtag("js", new Date());
  window.gtag("config", id, { anonymize_ip: true });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  script.dataset.googleAnalytics = "true";
  document.head.appendChild(script);
}

function trackEvent(name, params = {}) {
  if (typeof window.gtag !== "function") return;
  window.gtag("event", name, {
    page_language: state.lang,
    ...params
  });
}

function setMeta(copy) {
  const system = systemSettings();
  document.documentElement.lang = state.lang;
  document.title = copy.seoTitle;
  document.querySelector("meta[name='description']").setAttribute("content", copy.seoDescription);
  const url = localizedUrl(state.lang);
  const image = absoluteUrl(system.socialImage || state.content.settings.images?.hero || "assets/logo-skbc-full.png");
  setLink("link[rel='canonical']", { rel: "canonical", href: url });
  setLink("link[rel='alternate'][hreflang='es']", { rel: "alternate", hreflang: "es", href: localizedUrl("es") });
  setLink("link[rel='alternate'][hreflang='eu']", { rel: "alternate", hreflang: "eu", href: localizedUrl("eu") });
  setLink("link[rel='alternate'][hreflang='en']", { rel: "alternate", hreflang: "en", href: localizedUrl("en") });
  setLink("link[rel='alternate'][hreflang='x-default']", { rel: "alternate", hreflang: "x-default", href: localizedUrl("es") });
  setLink("link[rel='icon']", { rel: "icon", href: system.favicon || "assets/logo-skbc.png" });
  setLink("link[rel='apple-touch-icon']", { rel: "apple-touch-icon", href: system.favicon || "assets/logo-skbc.png" });
  setMetaContent("meta[property='og:locale']", { property: "og:locale" }, state.lang === "eu" ? "eu_ES" : state.lang === "en" ? "en_GB" : "es_ES");
  setMetaContent("meta[property='og:title']", { property: "og:title" }, copy.seoTitle);
  setMetaContent("meta[property='og:description']", { property: "og:description" }, copy.seoDescription);
  setMetaContent("meta[property='og:url']", { property: "og:url" }, url);
  setMetaContent("meta[property='og:image']", { property: "og:image" }, image);
  setMetaContent("meta[name='twitter:title']", { name: "twitter:title" }, copy.seoTitle);
  setMetaContent("meta[name='twitter:description']", { name: "twitter:description" }, copy.seoDescription);
  setMetaContent("meta[name='twitter:image']", { name: "twitter:image" }, image);
  const schema = document.querySelector("#structured-data");
  if (schema) {
    schema.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": ["SportsActivityLocation", "LocalBusiness"],
      "@id": "https://www.skbcgipuzkoa.com/#club",
      name: system.siteName || "SKBC GIPUZKOA",
      alternateName: system.alternateName || "Kempo Basque Country Gipuzkoa",
      description: system.schemaDescription || copy.seoDescription,
      url: "https://www.skbcgipuzkoa.com/",
      logo: absoluteUrl(system.brandLogo || "assets/logo-skbc.png"),
      image,
      telephone: `+${state.content.settings.whatsapp || ""}`,
      sport: system.sport || "Shorinji Kempo",
      address: {
        "@type": "PostalAddress",
        streetAddress: system.streetAddress || "Garmendiola aldapa 2",
        addressLocality: system.addressLocality || "Tolosa",
        addressRegion: system.addressRegion || "Gipuzkoa",
        addressCountry: system.addressCountry || "ES"
      },
      areaServed: [system.addressLocality || "Tolosa", system.addressRegion || "Gipuzkoa", "Euskadi", "España"],
      sameAs: [state.content.settings.instagram, state.content.settings.facebook, state.content.settings.youtube].filter(Boolean),
      knowsAbout: String(system.knowsAbout || "Shorinji Kempo | artes marciales | defensa personal").split("|").map((item) => item.trim()).filter(Boolean)
    }, null, 2);
  }
}

function renderNav(copy) {
  const labels = navLabels();
  const system = systemSettings();
  const brandImage = document.querySelector(".brand-mark img");
  if (brandImage) {
    brandImage.src = systemLogo("brandLogo", "assets/logo-skbc.png");
    brandImage.alt = `Logo ${system.siteName || "SKBC GIPUZKOA"}`;
  }
  const brandMark = document.querySelector(".brand-mark");
  brandMark?.querySelectorAll(".logo-mourning, .logo-pink").forEach(ribbon => ribbon.remove());
  if (brandMark) brandMark.insertAdjacentHTML("beforeend", mourningRibbon(state.content.settings, "brand") + pinkRibbon(state.content.settings, "brand"));
  const brandTitle = document.querySelector(".brand strong");
  if (brandTitle) brandTitle.textContent = system.siteName || "SKBC GIPUZKOA";
  const brandSubtitle = document.querySelector(".brand small");
  if (brandSubtitle) brandSubtitle.textContent = system.brandSubtitle || "Shorinji Kempo · Tolosa";
  const baseNav = uniqueNavItems([
    { label: labels.home, href: "#inicio" },
    { label: labels.kids, href: "#ninos" },
    { label: labels.adults, href: "#adultos" },
    { label: labels.club, href: "#club" },
    { label: copy.ika.badge, href: ikaPageUrl() },
    { label: labels.team, href: "#equipo" },
    { label: labels.learn, href: "#aprendizaje" },
    { label: labels.schedule, href: "#horarios" },
    { label: labels.calendar, href: "#calendario" },
    { label: labels.gallery, href: "#galeria" },
    { label: labels.testimonials, href: "#testimonios" },
    { label: labels.faq, href: "#faq" },
    { label: labels.news, href: "#noticias" },
    { label: labels.social, href: "#redes" },
    { label: labels.merch, href: clothingStoreUrl },
    ...customNavItems(state.content.settings),
    { label: labels.contact, href: "#contacto" }
  ]);
  mainNav.innerHTML = baseNav.map((item) => `<a href="${item.href}">${item.label}</a>`).join("");
  mainNav.setAttribute("aria-label", labels.navigation);
  menuButton.querySelector(".menu-label").textContent = labels.menu;
  document.querySelector(".nav-cta").textContent = copy.ctaShort;
  document.querySelector(".nav-cta").href = whatsappLink(copy.contact.title);
  const kenshiAccess = document.querySelector(".kenshi-access");
  if (kenshiAccess) kenshiAccess.textContent = labels.kenshi || "Area Kenshi";
  document.querySelectorAll("[data-lang]").forEach((button) => {
    button.classList.toggle("active", button.dataset.lang === state.lang);
  });
  document.querySelector(".whatsapp-float").textContent = `WhatsApp · ${copy.ctaShort}`;
  document.querySelector(".whatsapp-float").href = whatsappLink(copy.contact.title);
}

function specialVisualSettings(settings) {
  const visual = settings.specialVisual || {};
  const particleModes = new Set(["christmas", "autumn", "carnival"]);
  const allowedModes = new Set(["none", ...particleModes, "womensDay", "mourning", "breastCancer"]);
  const allowedIntensities = new Set(["low", "medium", "high"]);
  const enabled = value => value === true || value === "true";
  const manual = {
    mode: allowedModes.has(visual.mode) ? visual.mode : "none",
    intensity: allowedIntensities.has(visual.intensity) ? visual.intensity : "medium",
    message: String(visual.message || "").trim()
  };
  const todayKey = dateKey(new Date());
  const active = (Array.isArray(visual.schedule) ? visual.schedule : []).filter(item => {
    if (!item || item.enabled === false || item.enabled === "false") return false;
    if (!allowedModes.has(item.mode) || item.mode === "none") return false;
    const start = String(item.start || "").trim();
    const end = String(item.end || start).trim();
    return start && end && todayKey >= start && todayKey <= end;
  });
  const seasonal = active.find(item => particleModes.has(item.mode));
  const mourningSchedule = active.find(item => item.mode === "mourning");
  const womensSchedule = active.find(item => item.mode === "womensDay");
  const pinkSchedule = active.find(item => item.mode === "breastCancer");
  const mourning = enabled(visual.mourning) || manual.mode === "mourning" || Boolean(mourningSchedule);
  const womensDay = enabled(visual.womensDay) || manual.mode === "womensDay" || Boolean(womensSchedule);
  const breastCancer = enabled(visual.breastCancer) || manual.mode === "breastCancer" || Boolean(pinkSchedule);
  const weather = seasonal?.mode || (particleModes.has(manual.mode) ? manual.mode : "none");
  return {
    mode: weather !== "none" ? weather : womensDay ? "womensDay" : mourning ? "mourning" : breastCancer ? "breastCancer" : "none",
    intensity: allowedIntensities.has(seasonal?.intensity) ? seasonal.intensity : manual.intensity,
    message: String(seasonal?.message || manual.message || "").trim(),
    mourning,
    womensDay,
    breastCancer,
    breastCancerMessage: String(pinkSchedule?.message || (manual.mode === "breastCancer" ? manual.message : "")).trim(),
    mourningMessage: String(mourningSchedule?.message || (manual.mode === "mourning" ? manual.message : "")).trim(),
    womensDayMessage: String(womensSchedule?.message || (manual.mode === "womensDay" ? manual.message : "")).trim()
  };
}

function specialVisualCopy(mode) {
  const labels = {
    es: {
      christmas: "¡Feliz Navidad!",
      autumn: "Oto\u00f1o en el dojo",
      carnival: "Carnavales en Tolosa",
      womensDay: "8M · respeto, igualdad y confianza",
      mourning: "SKBC GIPUZKOA se suma al luto",
      breastCancer: "Solidaridad con las personas afectadas por el cáncer de mama"
    },
    eu: {
      christmas: "Eguberri on!",
      autumn: "Udazkena dojon",
      carnival: "Inauteriak Tolosan",
      womensDay: "M8 · errespetua, berdintasuna eta konfiantza",
      mourning: "SKBC GIPUZKOA doluarekin bat egiten du",
      breastCancer: "Elkartasuna bularreko minbiziak eragindako pertsonekin"
    },
    en: {
      christmas: "Merry Christmas!",
      autumn: "Autumn at the dojo",
      carnival: "Carnival in Tolosa",
      womensDay: "8M · respect, equality and confidence",
      mourning: "SKBC GIPUZKOA joins in mourning",
      breastCancer: "Solidarity with people affected by breast cancer"
    }
  };
  return (labels[state.lang] || labels.es)[mode] || "";
}

function seasonalParticles(mode) {
  if (!["christmas", "autumn", "carnival"].includes(mode)) return "";
  return Array.from({ length: 42 }, (_, index) => {
    const x = (index * 17) % 101;
    const delay = -((index * 0.73) % 14).toFixed(2);
    const duration = 9 + (index % 9);
    const size = 6 + (index % 8);
    const drift = ((index % 2 ? 1 : -1) * (16 + (index % 5) * 8));
    return `<span style="--x:${x};--delay:${delay}s;--duration:${duration}s;--size:${size}px;--drift:${drift}px"></span>`;
  }).join("");
}

function mourningRibbon(settings, variant = "hero") {
  return logoRibbon(settings, variant, "mourning");
}

function pinkRibbon(settings, variant = "hero") {
  return logoRibbon(settings, variant, "breastCancer");
}

function logoRibbon(settings, variant, kind) {
  const visual = specialVisualSettings(settings);
  if (!visual[kind]) return "";
  const id = variant === "brand" ? "brand" : "hero";
  const pink = kind === "breastCancer";
  const name = pink ? "pink" : "mourning";
  const colors = pink ? ["#a91c60", "#f28cbb", "#bc236b", "#d23b82", "#ffb2d4", "#a11b56"] : ["#0b0f10", "#293134", "#050505", "#111719", "#4a5356", "#030303"];
  const label = escapeHtml(visual[`${kind}Message`] || specialVisualCopy(kind));
  return `<span class="logo-${name} logo-${name}--${id}" role="img" aria-label="${label}" title="${label}"><svg class="${name}-ribbon" viewBox="0 0 220 300" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="${name}Ribbon-${id}-A" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stop-color="${colors[0]}" />
            <stop offset="0.48" stop-color="${colors[1]}" />
            <stop offset="1" stop-color="${colors[2]}" />
          </linearGradient>
          <linearGradient id="${name}Ribbon-${id}-B" x1="1" x2="0" y1="0" y2="1">
            <stop offset="0" stop-color="${colors[3]}" />
            <stop offset="0.5" stop-color="${colors[4]}" />
            <stop offset="1" stop-color="${colors[5]}" />
          </linearGradient>
        </defs>
        <path d="M110 20C63 20 38 55 47 98c7 34 31 70 63 111 31-41 56-77 63-111 9-43-16-78-63-78Zm0 34c24 0 36 16 32 39-4 20-17 44-32 68-16-24-29-48-33-68-4-23 9-39 33-39Z" fill="url(#${name}Ribbon-${id}-A)" />
        <path d="M102 143 28 272h55l73-128c15-26 21-47 16-71-3-17-11-31-24-40 6 33-5 65-46 110Z" fill="url(#${name}Ribbon-${id}-A)" />
        <path d="M119 143 192 272h-55L64 144C49 118 43 97 48 73c3-17 11-31 24-40-6 33 5 65 47 110Z" fill="url(#${name}Ribbon-${id}-B)" />
        <path d="M80 244h35l-31 43-15-29 11-14Zm60 0h-35l31 43 15-29-11-14Z" fill="${colors[2]}" />
      </svg></span>`;
}

const solidarityDateFormatter = new Intl.DateTimeFormat("en", {
  timeZone: "Europe/Madrid", month: "numeric", day: "numeric"
});

function solidarityTribute(settings, now = new Date()) {
  const { month = 11, day = 25 } = settings.specialVisual?.solidarityTribute || {};
  const date = Object.fromEntries(solidarityDateFormatter.formatToParts(now).map(({ type, value }) => [type, value]));
  if (Number(date.month) !== Number(month) || Number(date.day) !== Number(day)) return "";

  const messages = {
    es: "En solidaridad con las víctimas de la violencia de género",
    eu: "Genero-indarkeriaren biktimekin elkartasunez",
    en: "In solidarity with victims of gender-based violence"
  };
  const titles = {
    es: "25N · Día Internacional contra la Violencia de Género",
    eu: "A25 · Genero Indarkeriaren Aurkako Nazioarteko Eguna",
    en: "25 Nov · International Day Against Gender-Based Violence"
  };
  return `<aside class="solidarity-tribute" aria-labelledby="solidarity-tribute-title">
    <div class="solidarity-tribute__inner">
      <img src="assets/25n-violencia-machista.jpg" width="596" height="596" alt="" />
      <div>
        <h2 id="solidarity-tribute-title">${titles[state.lang] || titles.es}</h2>
        <p>${messages[state.lang] || messages.es}</p>
      </div>
    </div>
  </aside>`;
}

function specialVisualLayer(settings) {
  const visual = specialVisualSettings(settings);
  const particles = seasonalParticles(visual.mode);
  const layer = particles ? `<div class="seasonal-layer seasonal-layer--${visual.mode}" aria-hidden="true">${particles}</div>` : "";
  const badgeMode = visual.womensDay ? "womensDay" : visual.mode;
  if (["none", "mourning", "breastCancer"].includes(badgeMode)) return layer;
  const standardChristmasGreeting = badgeMode === "christmas" && /^[¡!]*feliz navidad[!]*$/i.test(visual.message);
  const seasonalMessage = standardChristmasGreeting ? "" : visual.message;
  const message = escapeHtml(visual.womensDay
    ? visual.womensDayMessage || specialVisualCopy("womensDay")
    : seasonalMessage || specialVisualCopy(badgeMode));
  const badge = message ? `<div class="special-badge special-badge--${badgeMode}"><span aria-hidden="true"></span><strong>${message}</strong></div>` : "";
  return `${layer}${badge}`;
}

function alertBannerSettings(settings) {
  const banner = settings.alertBanner || {};
  const enabled = banner.enabled === true || banner.enabled === "true";
  const expiresAt = String(banner.expiresAt || "").trim();
  const expiresDate = expiresAt ? new Date(expiresAt) : null;
  const isExpired = expiresDate && Number.isFinite(expiresDate.getTime()) && expiresDate.getTime() <= Date.now();
  const allowedStyles = new Set(["construction", "vacation", "dojo", "info", "urgent"]);
  const textSource = banner.text && typeof banner.text === "object" ? banner.text : { es: banner.text || "" };
  const text = String(textSource[state.lang] || textSource.es || "").trim();
  const speedSeconds = Math.max(15, Math.min(180, Number(banner.speedSeconds || 55)));
  return {
    enabled: enabled && !isExpired && Boolean(text),
    style: allowedStyles.has(banner.style) ? banner.style : "vacation",
    text,
    speedSeconds: Number.isFinite(speedSeconds) ? speedSeconds : 55,
    url: String(banner.url || "").trim()
  };
}

function alertBannerLayer(settings) {
  const banner = alertBannerSettings(settings);
  if (!banner.enabled) return "";
  const text = escapeHtml(banner.text);
  const repeatedText = Array.from({ length: 6 }, () => text).join(" · ");
  const content = `<span>${repeatedText} · </span><span aria-hidden="true">${repeatedText} · </span>`;
  const tag = banner.url ? "a" : "div";
  const attrs = banner.url ? ` href="${banner.url}" target="_blank" rel="noreferrer"` : "";
  return `
    <aside class="alert-ribbon alert-ribbon--${banner.style}" aria-label="${text}" style="--alert-ribbon-speed:${banner.speedSeconds}s">
      <${tag} class="alert-ribbon__track"${attrs}>
        ${content}
      </${tag}>
    </aside>
  `;
}

const dojoClassSchedules = {
  gainberri: { weekdays: [2, 4], lastStart: "18:30" },
  seishin: { weekdays: [1, 3], lastStart: "11:00", opens: "2026-11-30" }
};

const madridClassClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23"
});

function nextDojoClass(events, dojo, now) {
  const calendar = window.SKBC_PUBLIC_CALENDAR;
  if (!calendar) return "";
  const schedule = dojoClassSchedules[dojo];
  const clock = Object.fromEntries(madridClassClock.formatToParts(now).map(({ type, value }) => [type, value]));
  const today = clock.year + "-" + clock.month + "-" + clock.day;
  const closures = events.filter(event => {
    const scope = String(event.appliesTo || "all").toLowerCase().trim();
    if (scope !== "all" && scope !== dojo && scope !== dojo + " dojo") return false;
    return event.sourceTable === "skbc_calendar_closures"
      || [event.type, event.kind].some(kind => ["closure", "holiday", "vacation"].includes(kind))
      || /^(vacaciones|puente|festivo|cierre)\b/i.test(event.languages?.es?.title?.trim() || "");
  });
  const blocked = new Set([Number(clock.year), Number(clock.year) + 1].flatMap(year =>
    calendar.eventsForYear(closures, year).flatMap(event => calendar.dates(event, year))
  ));
  const candidate = new Date(today + "T12:00:00Z");
  if (clock.hour + ":" + clock.minute >= schedule.lastStart) candidate.setUTCDate(candidate.getUTCDate() + 1);
  for (let offset = 0; offset < 366; offset++, candidate.setUTCDate(candidate.getUTCDate() + 1)) {
    const day = candidate.toISOString().slice(0, 10);
    if (schedule.weekdays.includes(candidate.getUTCDay()) && (!schedule.opens || day >= schedule.opens) && !blocked.has(day)) return day;
  }
  return "";
}

function updateNextDojoClasses(now) {
  const labels = { es: "Próxima clase", eu: "Hurrengo entrenamendua", en: "Next class" };
  const formatter = new Intl.DateTimeFormat(state.lang, {
    weekday: "long", day: "numeric", month: "long", timeZone: "UTC"
  });
  for (const element of document.querySelectorAll("[data-next-dojo-class]")) {
    const next = nextDojoClass(state.content.settings.events || [], element.dataset.nextDojoClass, now);
    element.hidden = !next;
    if (!next || element.querySelector("time")?.dateTime === next) continue;
    const date = formatter.format(new Date(next + "T12:00:00Z"));
    element.innerHTML = `<strong>${labels[state.lang] || labels.es}</strong> · <time datetime="${next}">${escapeHtml(date)}</time>`;
  }
}

function updateDojoStatuses(now = new Date()) {
  updateNextDojoClasses(now);
  const status = document.querySelector("[data-seishin-status]");
  if (!status) return;
  const schedule = t().schedule;
  // Midnight in Madrid on the opening date (CET, UTC+1).
  const isActive = now >= new Date("2026-11-30T00:00:00+01:00");
  status.classList.toggle("dojo-status--active", isActive);
  status.classList.toggle("dojo-status--upcoming", !isActive);
  status.innerHTML = isActive
    ? escapeHtml(schedule.active)
    : `<time datetime="2026-11-30">${escapeHtml(schedule.seishin.opening)}</time>`;
}

const kidsPhotoInterval = 10 * 60 * 1000;

function kidsPhotoStyle(images) {
  const showFamilies = images.kidsFamily && Math.floor(Date.now() / kidsPhotoInterval) % 2 === 1;
  return backgroundImageStyle(showFamilies ? images.kidsFamily : images.kids, showFamilies ? "kidsFamily" : "kids");
}

function scheduleKidsPhoto() {
  setTimeout(() => {
    const photo = document.querySelector("#ninos .split-media");
    if (photo) photo.style.cssText = kidsPhotoStyle(state.content.settings.images);
    scheduleKidsPhoto();
  }, kidsPhotoInterval - Date.now() % kidsPhotoInterval);
}

function dojoTeam(copy, images) {
  const labels = {
    es: ["Responsables de dojo", "Ver horarios", "Experiencia y trayectoria", "cinturones negros", "El cinturón negro representa el compromiso de seguir aprendiendo. Cada grado es una etapa de un camino que nunca termina."],
    eu: ["Dojoetako arduradunak", "Ikusi ordutegiak", "Esperientzia eta ibilbidea", "gerriko beltz", "Gerriko beltzak ikasten jarraitzeko konpromisoa adierazten du. Gradu bakoitza amaierarik gabeko bidearen etapa bat da."],
    en: ["Dojo instructors", "View timetable", "Experience and dedication", "black belts", "A black belt represents a commitment to keep learning. Each grade is a step on a lifelong journey."]
  }[state.lang];
  const team = state.content.languages.es.technicalTeam;
  const roster = [...team.leads, ...team.members];
  const bharat = roster.find(([name]) => personImageKey({ name }) === "bharat");
  const grades = roster.map(([, grade]) => parseInt(grade, 10));
  const directorDan = team.directorDan ?? 4;
  grades.push(directorDan);
  const ranks = [["初段","Shodan"], ["二段","Nidan"], ["三段","Sandan"], ["四段","Yondan"]];
  const dojos = [
    ["gainberri", "Gainberri", copy.instructor.title, directorDan, images.alvaro, copy.schedule.place],
    ["seishin", "Seishin", bharat?.[0], parseInt(bharat?.[1], 10), images.bharat, "Plaza Lizardi, 2 · Tolosa"]
  ];
  return `<div class="dojo-team">
    <div class="section-heading"><p class="eyebrow">SKBC Gipuzkoa</p><h2>${labels[0]}</h2></div>
    <div class="dojo-heads">${dojos.filter(d => d[2]).map(([key, dojo, name, grade, photo, location]) => `
      <article>
        <img src="${escapeHtml(photo)}" alt="" loading="lazy">
        <div><p class="dojo-name">${dojo} Dojo</p>
        <h3>${escapeHtml(name)}</h3>
        <strong>${grade}${state.lang === "es" ? ".º" : state.lang === "eu" ? "." : ""} DAN</strong>
        <p>${escapeHtml(location)}</p>
        <a href="#horarios-${key}">${labels[1]} <span aria-hidden="true">→</span></a></div>
      </article>`).join("")}</div>
    <div class="dan-panel">
      <p class="dojo-name">${labels[2]}</p>
      <h3>${grades.length} ${labels[3]}</h3>
      <ul>${ranks.map(([kanji, rank], index) => `<li>
        <b>${grades.filter(g => g === index + 1).length}</b>
        <span lang="ja">${kanji}</span>
        <strong>${index + 1}${state.lang === "es" ? ".º" : state.lang === "eu" ? "." : ""} DAN</strong>
        <small>${rank}</small></li>`).join("")}</ul>
      <p class="dan-note">${labels[4]}</p>
    </div>
  </div>`;
}

function render() {
  const copy = t();
  const { settings } = state.content;
  const system = systemSettings();
  const decorative = decorativeBackgroundSettings();
  const visual = specialVisualSettings(settings);
  const alertBanner = alertBannerSettings(settings);
  document.documentElement.dataset.theme = settings.theme?.palette || "skbc";
  document.documentElement.dataset.overlay = settings.theme?.heroOverlay || "classic";
  document.documentElement.dataset.specialVisual = visual.mode;
  document.documentElement.dataset.womensDay = String(visual.womensDay);
  document.documentElement.dataset.mourning = String(visual.mourning);
  document.documentElement.dataset.specialIntensity = visual.intensity;
  document.documentElement.dataset.alertBanner = alertBanner.enabled ? alertBanner.style : "none";
  document.documentElement.dataset.decorativeBackground = decorative.enabled ? decorative.preset : "none";
  document.documentElement.dataset.decorativeScope = decorative.scope;
  document.documentElement.style.setProperty("--decorative-bg-size", decorative.size);
  document.documentElement.style.setProperty("--decorative-bg-position", decorative.position);
  document.documentElement.style.setProperty("--decorative-bg-opacity", decorative.opacity);
  document.documentElement.style.setProperty("--decorative-bg-image", decorative.preset === "custom" && decorative.customImage ? `url("${optimizedImage(decorative.customImage)}")` : "none");
  const peopleImages = settings.images.people || {};
  const socialEmbeds = embeddedSocial(settings);
  const galleryImages = uniqueImages(settings.images.gallery);
  setMeta(copy);
  setupAnalytics();
  renderNav(copy);

  document.querySelector("#app").innerHTML = `
    <section class="hero" id="inicio">
      <div class="hero-bg" style="${backgroundImageStyle(settings.images.hero, "hero")}"></div>
      ${solidarityTribute(settings)}
      <div class="hero-logo"><img src="${systemLogo("heroLogo", "assets/logo-skbc.png")}" alt="Logo ${system.siteName || "SKBC GIPUZKOA"}" />${mourningRibbon(settings, "hero")}${pinkRibbon(settings, "hero")}${dojoSeal('desktop')}</div>
      <div class="hero-content">
        <div class="hero-intro">
          <p class="eyebrow">${copy.hero.eyebrow}</p>
          ${visibleNewsItems(settings).some(item => item.url === "/wrapped-2026.html") ? `<a class="hero-wrapped" href="/wrapped-2026.html?lang=${state.lang === 'eu' ? 'eu' : 'es'}">
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="10" fill="currentColor"/><path d="M8 5.7 14.5 10 8 14.3Z" fill="#141619"/></svg>
            ${state.lang === 'eu' ? 'Ikusi Wrapped 2026' : state.lang === 'en' ? 'Watch Wrapped 2026' : 'Ver Wrapped 2026'} <span>1:30</span>
          </a>` : ""}
        </div>
        <h1>${copy.hero.title}</h1>
        <p>${copy.hero.text}</p>
        ${copy.schedule.summary ? `<a class="dojo-summary" href="#horarios">${escapeHtml(copy.schedule.summary)}</a>` : ""}
        <div class="hero-actions">
          <a class="button" href="${whatsappLink(copy.hero.primary)}" target="_blank" rel="noreferrer">${copy.hero.primary}</a>
          <a class="button secondary" href="#horarios">${copy.hero.secondary}</a>
        </div>
        ${dojoSeal('mobile')}
        <a class="hero-ika" href="${ikaPageUrl()}">
          <img src="${optimizedImage('assets/ika-logo-white.png')}" width="52" height="66" alt="International Kempo Association (IKA)" />
          <span><strong>SKBC GIPUZKOA</strong><span>${state.lang === 'eu' ? 'IKAren ordezkari ofiziala Espainian' : state.lang === 'en' ? 'Official IKA representative in Spain' : 'Representante oficial IKA España'}</span></span>
          <span class="hero-ika__arrow" aria-hidden="true">↗</span>
        </a>
        ${socialShortcuts(settings)}
      </div>
      <div class="hero-proof">
        ${copy.hero.cards.map((card) => `<article><strong>${card[0]}</strong><span>${card[1]}</span></article>`).join("")}
      </div>
    </section>

    <section class="section">
      <div class="section-heading"><p class="eyebrow">${copy.benefits.eyebrow}</p><h2>${copy.benefits.title}</h2><p>${copy.benefits.text}</p></div>
      ${cardGrid(copy.benefits.items, 4)}
    </section>

    <section class="section soft">
      <div class="section-heading"><p class="eyebrow">${copy.shorinji.eyebrow}</p><h2>${copy.shorinji.title}</h2><p>${copy.shorinji.text}</p></div>
      ${cardGrid(copy.shorinji.blocks, 4)}
    </section>

    ${trialSection(copy)}

    <section class="section" id="ninos">
      <div class="split">
        <div class="split-media" style="${kidsPhotoStyle(settings.images)}"></div>
        <div class="split-copy">
          <p class="eyebrow">${copy.kids.eyebrow}</p>
          <h2>${copy.kids.title}</h2>
          <p>${copy.kids.text}</p>
          <ul class="check-list">${copy.kids.items.map((item) => `<li>${item}</li>`).join("")}</ul>
          <a class="button" href="${whatsappLink(copy.kids.cta)}" target="_blank" rel="noreferrer">${copy.kids.cta}</a>
        </div>
      </div>
    </section>

    <section class="section soft" id="adultos">
      <div class="split">
        <div class="split-copy">
          <p class="eyebrow">${copy.adults.eyebrow}</p>
          <h2>${copy.adults.title}</h2>
          <p>${copy.adults.text}</p>
          ${cardGrid(copy.adults.items, 3)}
        </div>
        <div class="split-media" style="${backgroundImageStyle(settings.images.adults, "adults")}"></div>
      </div>
    </section>

    <section class="section" id="club">
      <div class="club-intro">
        <div class="club-logo-panel">
          <img src="${systemLogo("clubLogo", "assets/logo-skbc-full.png")}" alt="Logo completo ${system.siteName || "SKBC GIPUZKOA"}" />
        </div>
        <div>
          <p class="eyebrow">${copy.club.eyebrow}</p>
          <h2>${copy.club.title}</h2>
          <p>${copy.club.text}</p>
        </div>
      </div>
      ${cardGrid(copy.club.items, 3)}
    </section>

    <section class="section ika-band">
      <div class="ika-layout">
        <div>
          <p class="eyebrow">${copy.ika.eyebrow}</p>
          <h2>${copy.ika.title}</h2>
          <p>${copy.ika.text}</p>
          <p>${copy.ika.note || ""}</p>
          <a class="button" href="${ikaPageUrl()}">${copy.ika.badge}</a>
          <a class="button" href="${settings.ikaUrl}" target="_blank" rel="noreferrer">${copy.ika.button}</a>
        </div>
        <div class="ika-badge">
          <img src="${optimizedImage('assets/ika-logo-white.png?v=2')}" alt="Logo International Kempo Association" />
          <strong>${copy.ika.badge || copy.ika.title}</strong>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="instructor-layout">
        <div class="instructor-photo" style="${backgroundImageStyle(peopleImages.alvaro || settings.images.learn, "alvaro", "center 18%")}"></div>
        <div class="instructor-copy">
          <p class="eyebrow">${copy.instructor.eyebrow}</p>
          <h2>${copy.instructor.title}</h2>
          <p>${copy.instructor.text}</p>
          <p>${copy.instructor.extra}</p>
        </div>
      </div>
    </section>

    <section class="section soft" id="equipo">
      ${dojoTeam(copy, peopleImages)}
    </section>

    <section class="section">
      <div class="section-heading"><p class="eyebrow">${copy.board.eyebrow}</p><h2>${copy.board.title}</h2></div>
      ${personCarousel(copy.board.members || [], "board")}
    </section>

    ${learnSection(settings, copy)}

    <section class="section" id="galeria">
      <div class="section-heading"><p class="eyebrow">${copy.media.eyebrow}</p><h2>${copy.media.title}</h2><p>${copy.media.text}</p></div>
      ${galleryCarousel(galleryImages, copy)}
      <div class="link-list">${(settings.galleryLinks || []).map((item) => `<a href="${item.url}" target="_blank" rel="noreferrer">${item.label}</a>`).join("")}</div>
    </section>

    <section class="section dark" id="horarios">
      <div class="section-heading"><p class="eyebrow">${copy.schedule.eyebrow}</p><h2>${copy.schedule.title}</h2><p>${copy.schedule.text}</p></div>
      <div class="grid-2 dojo-locations">
        <article id="horarios-gainberri" class="card dojo-location">
          <h3>Gainberri Dojo</h3>
          <p>${escapeHtml(copy.schedule.place)}</p>
          <p class="dojo-opening dojo-status--active">${escapeHtml(copy.schedule.active)}</p>
          <p class="dojo-offer" data-next-dojo-class="gainberri" hidden></p>
          <ul>
            <li>${escapeHtml(copy.schedule.kids)}</li>
            <li>${escapeHtml(copy.schedule.adults)}</li>
            ${copy.schedule.gainberri ? `<li>${escapeHtml(copy.schedule.gainberri.teacher)}</li>` : ""}
          </ul>
          ${copy.schedule.gainberri ? `<p class="dojo-offer">${escapeHtml(copy.schedule.gainberri.offer)}</p>` : ""}
          <a href="${escapeHtml(settings.maps)}" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.schedule.maps)}</a>
          ${copy.schedule.gainberri ? `<a class="button" href="${whatsappLink(copy.schedule.gainberri.cta)}" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.schedule.gainberri.cta)}</a>` : ""}
        </article>
        ${copy.schedule.seishin ? `
        <article id="horarios-seishin" class="card dojo-location dojo-location--seishin">
          <h3>Seishin Dojo</h3>
          <p>Plaza Lizardi, 2 · Tolosa</p>
          <p class="dojo-opening" data-seishin-status></p>
          <p class="dojo-offer" data-next-dojo-class="seishin" hidden></p>
          <ul>
            <li>${escapeHtml(copy.schedule.seishin.audience)}</li>
            <li>${escapeHtml(copy.schedule.seishin.schedule)}</li>
            <li>${escapeHtml(copy.schedule.seishin.teacher)}</li>
          </ul>
          <p class="dojo-offer">${escapeHtml(copy.schedule.seishin.offer)}</p>
          <a href="https://www.google.com/maps?q=Plaza%20Lizardi%202%20Tolosa" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.schedule.maps)}</a>
          <a class="button" href="${whatsappLink(copy.schedule.seishin.cta)}" target="_blank" rel="noopener noreferrer">${escapeHtml(copy.schedule.seishin.cta)}</a>
        </article>` : ""}
      </div>
    </section>

    ${calendarSection(settings, copy)}

    ${upcomingNewsSection(settings, copy)}

    ${testimonialsSection(copy)}

    ${faqSection(copy)}

    <section class="section soft" id="redes">
      <div class="section-heading"><p class="eyebrow">${copy.social.eyebrow}</p><h2>${copy.social.title}</h2><p>${copy.social.text}</p></div>
      ${socialEmbeds.hasEmbeds ? `
        <div class="embed-layout">
          ${socialEmbeds.instagram}
          ${socialEmbeds.stories}
          ${socialEmbeds.youtube}
        </div>
      ` : ""}
      <div class="${settings.spotify ? "grid-4" : "grid-3"}">
        ${socialPlatformCard(settings.instagram, "Instagram", copy.social.instagram)}
        ${socialPlatformCard(settings.facebook, "Facebook", copy.social.facebook)}
        ${socialPlatformCard(settings.youtube, "YouTube", copy.social.youtube)}
        ${settings.spotify ? socialPlatformCard(settings.spotify, "Spotify", copy.social.spotify) : ""}
      </div>
    </section>

    ${merchSection(settings)}

    ${customSections(settings)}

    <section class="section soft" id="contacto">
      <div class="contact-layout">
        <div>
          <p class="eyebrow">${copy.contact.eyebrow}</p>
          <h2>${copy.contact.title}</h2>
          <p>${copy.contact.text}</p>
          <div class="social-row">
            <a href="${settings.instagram}" target="_blank" rel="noreferrer">Instagram</a>
            <a href="${settings.facebook}" target="_blank" rel="noreferrer">Facebook</a>
            <a href="${settings.youtube}" target="_blank" rel="noreferrer">YouTube</a>
          </div>
        </div>
        <form class="contact-form">
          <label>${copy.contact.name}<input name="name" required /></label>
          <label>${copy.contact.phone || "Teléfono"}<input name="phone" inputmode="tel" /></label>
          <label>${copy.contact.email || "Email"}<input name="email" type="email" /></label>
          <label>${copy.contact.interest}<select name="interest">${copy.contact.options.map((option) => `<option>${option}</option>`).join("")}</select></label>
          <label>${copy.contact.message}<textarea name="message" rows="4" required></textarea></label>
          ${antiSpamFields("contact")}
          <button class="button" type="submit">${copy.contact.submit}</button>
        </form>
      </div>
    </section>
    ${alertBannerLayer(settings)}
    ${specialVisualLayer(settings)}
  `;

  updateDojoStatuses();

  document.querySelector(".contact-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      verifyPublicForm(event.currentTarget, "contact", { minMs: 3000, cooldownMs: 60000 });
    } catch (error) {
      alert(error.message || "No se pudo enviar el formulario.");
      return;
    }
    const data = new FormData(event.currentTarget);
    const lead = {
      name: String(data.get("name") || "").trim(),
      phone: String(data.get("phone") || "").trim(),
      email: String(data.get("email") || "").trim(),
      interest: String(data.get("interest") || "").trim(),
      message: String(data.get("message") || "").trim(),
      status: "new",
      source: "website_contact",
      page_lang: state.lang
    };
    try {
      await submitLeadToSupabase(lead);
      trackEvent("contact_submit", { interest: lead.interest, saved: true });
    } catch (error) {
      console.warn(error);
      trackEvent("contact_submit", { interest: lead.interest, saved: false });
    }
    const text = `${lead.name} · ${lead.phone || "-"} · ${lead.email || "-"} · ${lead.interest} · ${lead.message}`;
    window.open(whatsappLink(text), "_blank", "noopener,noreferrer");
  });
  document.querySelectorAll("a[href*='wa.me']").forEach((link) => {
    link.addEventListener("click", () => trackEvent("whatsapp_click", { label: link.textContent.trim().slice(0, 80) }));
  });
  bindTestimonials(copy);
  bindTestimonialCards(copy);
  bindGalleryPhotos();
  bindProfiles();
  bindCalendar();
  bindKenshiPortal(copy);
}

function bindTestimonials(copy) {
  document.querySelector(".testimonial-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    try {
      verifyPublicForm(formElement, "testimonial", { minMs: 3500, cooldownMs: 120000 });
    } catch (error) {
      alert(error.message || "No se pudo enviar el testimonio.");
      return;
    }
    const form = new FormData(formElement);
    const photoFile = form.get("photo");
    const payload = {
      name: String(form.get("name") || "").trim(),
      role: String(form.get("role") || "").trim(),
      message: String(form.get("message") || "").trim(),
      rating: Number(form.get("rating") || 5),
      page_lang: state.lang,
      status: "pending",
      source: "website"
    };
    try {
      const saved = await submitTestimonialToSupabase(payload, photoFile);
      if (saved) {
        formElement.reset();
        alert(copy.testimonials.thanks || "Gracias. Revisaremos el testimonio antes de publicarlo.");
        return;
      }
    } catch (error) {
      alert(`${error.message}. Se abrirá WhatsApp como alternativa.`);
    }
    const text = [
      "Nuevo testimonio para SKBC GIPUZKOA",
      "",
      `Nombre: ${payload.name}`,
      `Perfil: ${payload.role}`,
      "",
      `Testimonio: ${payload.message}`,
      "",
      "Pendiente de aprobación antes de publicarse en la web."
    ].join("\n");
    window.open(whatsappLink(text), "_blank", "noopener,noreferrer");
    formElement.reset();
    alert(copy.testimonials.thanks || "Gracias. Revisaremos el testimonio antes de publicarlo.");
  });
}

function bindKenshi(copy) {
  document.querySelector(".kenshi-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    const status = formElement.querySelector(".kenshi-form-status");
    try {
      verifyPublicForm(formElement, "kenshi-request", { minMs: 4000, cooldownMs: 300000 });
    } catch (error) {
      const message = error.message || "No se pudo enviar la solicitud.";
      if (status) status.textContent = message;
      alert(message);
      return;
    }
    const form = new FormData(formElement);
    const request = {
      full_name: String(form.get("full_name") || "").trim(),
      email: String(form.get("email") || "").trim(),
      phone: String(form.get("phone") || "").trim(),
      relationship: String(form.get("relationship") || "").trim(),
      grade: String(form.get("grade") || "").trim(),
      message: String(form.get("message") || "").trim(),
      status: "pending",
      page_lang: state.lang,
      source: "website_kenshi"
    };
    if (!request.full_name || !request.email) return;
    const kenshi = copy.kenshi || {};
    if (status) status.textContent = kenshi.sending || "Enviando solicitud...";
    try {
      const saved = await submitKenshiRequestToSupabase(request);
      if (!saved) throw new Error(kenshi.notConfigured || "El Area Kenshi todavia no esta conectada");
      formElement.reset();
      if (status) status.textContent = kenshi.thanks || "Solicitud enviada. El club la revisara antes de activar el acceso.";
      alert(kenshi.thanks || "Solicitud enviada. El club la revisara antes de activar el acceso.");
    } catch (error) {
      const message = `${error.message || "No se pudo enviar la solicitud"}.`;
      if (status) status.textContent = message;
      alert(message);
    }
  });
}

function bindKenshiPortal(copy) {
  const modal = document.querySelector("#kenshiModal");
  if (!modal) return;
  const kenshi = copy.kenshi || {};
  modal.querySelector("#kenshiModalEyebrow").textContent = kenshi.eyebrow || "Area privada";
  modal.querySelector("#kenshiModalTitle").textContent = kenshi.title || "Area Kenshi SKBC";
  modal.querySelector("#kenshiModalText").textContent = kenshi.text || "Acceso privado para miembros con acceso habilitado por el club.";
  const status = modal.querySelector(".kenshi-auth-status");
  const privatePanel = modal.querySelector(".kenshi-private-panel");
  document.querySelectorAll("[data-open-kenshi]").forEach((button) => {
    button.addEventListener("click", () => openKenshiModal());
  });
  modal.querySelector(".kenshi-modal__close")?.addEventListener("click", closeKenshiModal);
  modal.addEventListener("click", (event) => {
    if (event.target.id === "kenshiModal") closeKenshiModal();
  });
  modal.querySelectorAll("[data-kenshi-tab]").forEach((button) => {
    button.addEventListener("click", () => activateKenshiTab(button.dataset.kenshiTab));
  });
  modal.querySelector('[data-kenshi-form="register"]')?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      verifyPublicForm(event.currentTarget, "kenshi-register", { minMs: 4000, cooldownMs: 300000 });
    } catch (error) {
      if (status) status.textContent = error.message || "No se pudo enviar el registro.";
      return;
    }
    const form = new FormData(event.currentTarget);
    const request = {
      full_name: String(form.get("full_name") || "").trim(),
      email: String(form.get("email") || "").trim(),
      password: String(form.get("password") || ""),
      phone: String(form.get("phone") || "").trim(),
      relationship: String(form.get("relationship") || "").trim(),
      grade: String(form.get("grade") || "").trim(),
      message: String(form.get("message") || "").trim(),
      page_lang: state.lang
    };
    if (status) status.textContent = kenshi.sending || "Creando cuenta y enviando solicitud...";
    try {
      await signUpKenshiUser(request);
      event.currentTarget.reset();
      if (status) status.textContent = kenshi.registerThanks || "Cuenta creada y solicitud enviada. Cuando el club apruebe el acceso, podras entrar con este email y contraseña.";
    } catch (error) {
      if (status) status.textContent = error.message || "No se pudo crear la cuenta.";
    }
  });
  modal.querySelector('[data-kenshi-form="login"]')?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (status) status.textContent = kenshi.checking || "Comprobando acceso...";
    privatePanel.hidden = true;
    try {
      const session = await loginKenshiUser(String(form.get("email") || "").trim(), String(form.get("password") || ""));
      const access = await loadKenshiAccessForSession(session);
      if (!access) {
        if (status) status.textContent = kenshi.noRequest || "Cuenta creada, pero no encontramos una solicitud Kenshi asociada. Solicita acceso desde la pestaña Registrarme.";
        return;
      }
      if (access.status === "approved") {
        if (status) status.textContent = kenshi.approved || "Acceso habilitado.";
        const messages = await loadKenshiMessagesForSession(session);
        modal.classList.add("is-authenticated");
        privatePanel.innerHTML = renderKenshiDashboard(access, session, kenshi, messages);
        privatePanel.hidden = false;
        bindKenshiDashboardActions(modal, session, access);
        return;
      }
      if (access.status === "revoked") {
        if (status) status.textContent = kenshi.revoked || "Tu acceso Kenshi ha sido revocado por el club.";
        return;
      }
      if (access.status === "rejected") {
        if (status) status.textContent = kenshi.rejected || "Tu solicitud no ha sido aprobada.";
        return;
      }
      if (status) status.textContent = kenshi.pending || "Tu solicitud esta pendiente de aprobacion por el club.";
    } catch (error) {
      if (status) status.textContent = error.message || "No se pudo iniciar sesion.";
    }
  });
}

function kenshiUpcomingEvents(copy) {
  const settings = state.content.settings || {};
  const events = window.SKBC_PUBLIC_CALENDAR.eventsForYear(settings.events || [], new Date().getFullYear());
  return upcomingEvents(events).slice(0, 3).map((event) => {
    const text = event.languages?.[state.lang] || event.languages?.es || {};
    return {
      title: text.title || copy.calendar?.empty || "Evento",
      date: eventDateLabel(event),
      color: event.color || "#1f6fa9"
    };
  });
}

function renderKenshiDashboard(access = {}, session = {}, kenshi = {}, messages = []) {
  const copy = t();
  const name = access.full_name || session?.user?.user_metadata?.full_name || session?.user?.email || "Kenshi";
  const email = access.email || session?.user?.email || "";
  const phone = access.phone || "No indicado";
  const grade = access.grade || "Pendiente de completar";
  const relationship = access.relationship || "Miembro SKBC";
  const classGroup = access.class_group || "No indicado";
  const attendanceTotal = Number(access.attendance_total);
  const attendancePercent = Number(access.attendance_percent);
  const nextExam = access.next_exam || "No indicado";
  const examNotice = access.exam_notice || "";
  const webPhoto = personImage({ name }, 0);
  const photoUrl = access.photo_url || webPhoto || session?.user?.user_metadata?.avatar_url || "";
  const fichaUrl = access.ficha_url || "";
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "K";
  const approved = access.approved_at ? new Date(access.approved_at).toLocaleDateString(state.lang === "en" ? "en-GB" : "es-ES") : "Activo";
  const seniority = formatKenshiSeniority(access.entry_date);
  const requestMessage = access.message || "Sin mensaje registrado";
  const events = kenshiUpcomingEvents(copy);
  const openMessages = messages.filter((item) => item.status === "open").length;
  const answeredMessages = messages.filter((item) => item.status === "answered" || item.admin_reply).length;
  const closedMessages = messages.filter((item) => item.status === "closed").length;
  const nextEvent = events[0];
  const eventCards = events.length ? events.map((event) => `
    <li style="--event-color:${escapeHtml(event.color)}">
      <span>${escapeHtml(event.date)}</span>
      <strong>${escapeHtml(event.title)}</strong>
    </li>
  `).join("") : `<li><span>SKBC</span><strong>${copy.calendar?.empty || "Sin eventos próximos"}</strong></li>`;
  const messageCards = messages.length ? messages.map((item) => `
    <li>
      <span>${escapeHtml(item.created_at ? String(item.created_at).slice(0, 10) : "Sin fecha")} · ${escapeHtml(item.status || "open")}</span>
      <strong>${escapeHtml(item.subject || "Consulta")}</strong>
      <p>${escapeHtml(item.admin_reply || item.message || "")}</p>
    </li>
  `).join("") : `<li><span>SKBC</span><strong>No hay mensajes todavia</strong><p>Cuando envies una consulta desde este panel, aparecera aqui.</p></li>`;
  const profileRows = [
    ["Nombre", name],
    ["Email", email],
    ["Telefono", phone],
    ["Relacion con el club", relationship],
    ["Grado / nivel", grade],
    ["Grupo", classGroup],
    ["Asistencias registradas", Number.isFinite(attendanceTotal) ? String(attendanceTotal) : "No indicado"],
    ["Asistencia del ciclo", Number.isFinite(attendancePercent) ? `${attendancePercent}%` : "No indicado"],
    ["Proximo examen orientativo", nextExam],
    ["Antig\u00fcedad", seniority]
  ].map(([label, value]) => `
    <div>
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value || "No indicado")}</strong>
    </div>
  `).join("");
  const accessLinks = [
    fichaUrl ? { label: "Ficha real", action: "ficha", url: fichaUrl } : { label: "Ficha visible", action: "profile" },
    { label: "Comunicacion", action: "message" },
    { label: "Calendario", action: "go", target: "#calendario" },
    { label: "Reservas", action: "go", target: "#merchandising" }
  ];
  const accessLinkMarkup = (item) => item.url
    ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" data-kenshi-action="${escapeHtml(item.action)}" data-url="${escapeHtml(item.url)}">${escapeHtml(item.label)}</a>`
    : `<button type="button" data-kenshi-action="${escapeHtml(item.action)}"${item.target ? ` data-target="${escapeHtml(item.target)}"` : ""}>${escapeHtml(item.label)}</button>`;
  return `
    <div class="kenshi-dashboard">
      <section class="kenshi-simple">
        <div class="kenshi-simple__profile">
          <div class="kenshi-simple__photo">
            ${photoUrl ? `<img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(name)}" />` : `<span>${escapeHtml(initials)}</span>`}
          </div>
          <div>
            <p class="eyebrow">Panel de alumno</p>
            <h3>${escapeHtml(name)}</h3>
            <p>${escapeHtml(grade)} · ${escapeHtml(relationship)}</p>
          </div>
        </div>
        <div class="kenshi-simple__summary">
          <article><span>Acceso</span><strong>Habilitado</strong><small>${escapeHtml(approved)}</small></article>
          <article><span>Próximo evento</span><strong>${nextEvent ? escapeHtml(nextEvent.title) : "Sin eventos"}</strong><small>${nextEvent ? escapeHtml(nextEvent.date) : "No hay eventos próximos"}</small></article>
          <article><span>Grado</span><strong>${escapeHtml(grade)}</strong><small>${escapeHtml(classGroup)}</small></article>
          <article><span>Asistencia</span><strong>${Number.isFinite(attendancePercent) ? `${attendancePercent}%` : "Pendiente"}</strong><small>${Number.isFinite(attendanceTotal) ? `${attendanceTotal} asistencia(s)` : "Sin dato conectado"}</small></article>
        </div>
        <div class="kenshi-simple__actions">
          ${accessLinks.map(accessLinkMarkup).join("")}
          <button class="kenshi-simple__logout" type="button" data-kenshi-logout>Salir</button>
        </div>
      </section>
      <section class="kenshi-dashboard__profile">
        <div>
          <span class="eyebrow">Mi ficha</span>
          <h4>Datos del alumno</h4>
          <p>Informacion registrada por SKBC GIPUZKOA. Si algun dato no esta actualizado, puedes avisarnos desde el apartado de consultas.</p>
        </div>
        <div class="kenshi-dashboard__profile-grid">
          ${profileRows}
        </div>
        <button class="kenshi-dashboard__module-action" type="button" data-kenshi-action="message">Solicitar correccion de datos</button>
        <details class="kenshi-dashboard__request">
          <summary>Mensaje de solicitud inicial</summary>
          <p>${escapeHtml(requestMessage)}</p>
        </details>
        ${examNotice ? `<details class="kenshi-dashboard__request"><summary>Aviso tecnico registrado</summary><p>${escapeHtml(examNotice)}</p></details>` : ""}
      </section>
      <section class="kenshi-dashboard__communication" id="kenshiCommunication">
        <div>
          <span class="eyebrow">Comunicacion directa</span>
          <h4>Consulta con el club</h4>
          <p>Este mensaje queda registrado en la intranet Kenshi para que el equipo pueda revisarlo desde el admin.</p>
        </div>
        <form class="kenshi-message-form">
          <label>Asunto<input name="subject" required placeholder="Ej. Duda sobre horario, curso o material" /></label>
          <label>Mensaje<textarea name="message" rows="4" required placeholder="Escribe aqui tu consulta"></textarea></label>
          <button class="kenshi-dashboard__module-action" type="submit">Enviar mensaje</button>
          <p class="kenshi-message-status" aria-live="polite"></p>
        </form>
        <div class="kenshi-message-list">
          <h5>Ultimos mensajes</h5>
          <ul>${messageCards}</ul>
        </div>
      </section>
      <div class="kenshi-dashboard__main">
        <section class="kenshi-dashboard__events">
          <div>
            <span class="eyebrow">Agenda</span>
            <h4>Proximos eventos</h4>
          </div>
          <ul>${eventCards}</ul>
        </section>
        <section class="kenshi-dashboard__quicklinks">
          <div>
            <span class="eyebrow">Accesos rapidos</span>
            <h4>Herramientas utiles</h4>
            <p>Accede solo a lo que aporta valor real desde el panel: datos, comunicacion, agenda y reservas del club.</p>
          </div>
          <div class="kenshi-dashboard__quickgrid">
          ${accessLinks.map(accessLinkMarkup).join("")}
          </div>
        </section>
      </div>
    </div>
  `;
}

function parseKenshiDate(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const european = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (european) {
    const year = Number(european[3].length === 2 ? `20${european[3]}` : european[3]);
    const date = new Date(year, Number(european[2]) - 1, Number(european[1]));
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function formatKenshiSeniority(entryDate) {
  const start = parseKenshiDate(entryDate);
  if (!start) return "No indicado";
  const today = new Date();
  let years = today.getFullYear() - start.getFullYear();
  let months = today.getMonth() - start.getMonth();
  if (today.getDate() < start.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years <= 0 && months <= 0) return "Menos de 1 mes";
  const parts = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? "a\u00f1o" : "a\u00f1os"}`);
  if (months > 0 && years < 3) parts.push(`${months} ${months === 1 ? "mes" : "meses"}`);
  return parts.join(" y ");
}

function bindKenshiDashboardActions(modal, session = null, access = null) {
  modal.querySelector("[data-kenshi-logout]")?.addEventListener("click", () => {
    modal.classList.remove("is-authenticated");
    const privatePanel = modal.querySelector(".kenshi-private-panel");
    if (privatePanel) privatePanel.hidden = true;
    activateKenshiTab("login");
  });
  modal.querySelectorAll("[data-kenshi-action]").forEach((button) => {
    button.addEventListener("click", (event) => {
      const action = button.dataset.kenshiAction;
      if (action === "profile") {
        modal.querySelector(".kenshi-dashboard__profile")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (action === "message") {
        modal.querySelector("#kenshiCommunication")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (action === "ficha") {
        event.preventDefault();
        const url = button.dataset.url || access?.ficha_url || button.getAttribute("href");
        if (url) window.open(url, "_blank", "noopener,noreferrer");
        return;
      }
      const target = button.dataset.target;
      if (target) {
        closeKenshiModal();
        setTimeout(() => document.querySelector(target)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
      }
    });
  });
  modal.querySelector(".kenshi-message-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const status = form.querySelector(".kenshi-message-status");
    const data = new FormData(form);
    const payload = {
      subject: String(data.get("subject") || "").trim(),
      message: String(data.get("message") || "").trim()
    };
    if (!payload.subject || !payload.message) return;
    if (status) status.textContent = "Enviando mensaje...";
    try {
      await submitKenshiMessage(session, access, payload);
      form.reset();
      if (status) status.textContent = "Mensaje enviado. Lo revisaremos desde el admin.";
    } catch (error) {
      if (status) status.textContent = `${error.message}. De momento puedes usar WhatsApp como alternativa.`;
    }
  });
}

function openKenshiModal() {
  const modal = document.querySelector("#kenshiModal");
  modal?.querySelectorAll('input[name="form_started_at"]').forEach((input) => {
    input.value = String(Date.now());
  });
  modal?.classList.add("is-open");
  modal?.setAttribute("aria-hidden", "false");
}

function closeKenshiModal() {
  document.querySelector("#kenshiModal")?.classList.remove("is-open");
  document.querySelector("#kenshiModal")?.setAttribute("aria-hidden", "true");
}

function activateKenshiTab(tab) {
  const modal = document.querySelector("#kenshiModal");
  modal?.querySelectorAll("[data-kenshi-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.kenshiTab === tab);
  });
  modal?.querySelectorAll("[data-kenshi-form]").forEach((form) => {
    form.classList.toggle("active", form.dataset.kenshiForm === tab);
  });
  const status = modal?.querySelector(".kenshi-auth-status");
  const privatePanel = modal?.querySelector(".kenshi-private-panel");
  modal?.classList.remove("is-authenticated");
  if (status) status.textContent = "";
  if (privatePanel) privatePanel.hidden = true;
}

function bindProfiles() {
  document.querySelectorAll("[data-profile]").forEach((button) => {
    button.addEventListener("click", () => {
      openProfile(JSON.parse(button.dataset.profile));
    });
  });
}

function bindGalleryPhotos() {
  document.querySelectorAll("[data-gallery-image]").forEach((button) => {
    button.addEventListener("click", () => openGalleryImage(button.dataset.galleryImage));
  });
}

function bindTestimonialCards(copy) {
  document.querySelectorAll("[data-testimonial-index]").forEach((button) => {
    button.addEventListener("click", () => {
      const testimonials = copy.testimonials?.items || [];
      const item = testimonials[Number(button.dataset.testimonialIndex)];
      if (item) openTestimonial(item, copy);
    });
  });
}

function bindCalendar() {}

function closeCalendarModal() {
  document.querySelector("#calendarModal")?.classList.remove("is-open");
  document.querySelector("#calendarModal")?.setAttribute("aria-hidden", "true");
}

function bindMerch(copy = t()) {
  if (!window.SKBC_ADMIN_PREVIEW) void bindClothingCatalog();
  const shell = document.querySelector("[data-merch-drawer]");
  const drawer = shell?.querySelector(".merch-drawer");
  const sizeGuideModal = shell?.querySelector("[data-size-guide-modal]");
  const sizeGuidePanel = sizeGuideModal?.querySelector(".merch-size-modal__panel");
  const lineForm = shell?.querySelector(".merch-line-form");
  const orderForm = shell?.querySelector(".merch-form");
  let returnFocus = null;
  let sizeGuideReturnFocus = null;

  const setMerchSubmitting = (submitting) => {
    state.merchOrder = { ...state.merchOrder, status: submitting ? "loading" : state.merchOrder.status };
    document.querySelectorAll("[data-order-product], [data-open-merch]").forEach((control) => { control.disabled = submitting; });
    shell?.querySelectorAll(".merch-line-form input, .merch-line-form select, .merch-line-form button, .merch-form input, .merch-form textarea, .merch-form button, [data-remove-merch]").forEach((control) => { control.disabled = submitting; });
  };

  const readContact = () => {
    const form = new FormData(orderForm);
    return {
      name: form.get("name"),
      email: form.get("email"),
      phone: form.get("phone"),
      memberReference: form.get("memberReference"),
      comments: form.get("comments"),
      privacyAccepted: form.get("privacyAccepted") === "on",
      pageLang: state.lang
    };
  };

  const updateCart = () => {
    shell?.querySelector("#merchCart")?.replaceChildren();
    const cart = shell?.querySelector("#merchCart");
    if (cart) cart.innerHTML = merchCartHtml(copy);
    const count = document.querySelector("[data-open-merch] span");
    if (count) count.textContent = state.merchCart.length;
    const submit = orderForm?.querySelector('button[type="submit"]');
    if (submit) submit.disabled = !state.merchCart.length || state.merchOrder.status === "loading";
    bindRemoveButtons();
  };

  const closeDrawer = () => {
    if (!shell) return;
    sizeGuideModal?.classList.remove("is-open");
    sizeGuideModal?.setAttribute("aria-hidden", "true");
    shell.classList.remove("size-guide-open");
    shell.classList.remove("is-open");
    shell.setAttribute("aria-hidden", "true");
    document.body.classList.remove("merch-drawer-open");
    returnFocus?.focus();
  };

  const openSizeGuide = (trigger) => {
    if (!sizeGuideModal || !sizeGuidePanel) return;
    sizeGuideReturnFocus = trigger;
    shell?.classList.add("size-guide-open");
    sizeGuideModal.classList.add("is-open");
    sizeGuideModal.setAttribute("aria-hidden", "false");
    sizeGuidePanel.focus();
  };

  const closeSizeGuide = () => {
    if (!sizeGuideModal) return;
    sizeGuideModal.classList.remove("is-open");
    sizeGuideModal.setAttribute("aria-hidden", "true");
    shell?.classList.remove("size-guide-open");
    sizeGuideReturnFocus?.focus();
  };

  const updateLineProduct = (productId) => {
    if (!lineForm) return;
    const productSelect = lineForm.elements.productId;
    const variantSelect = lineForm.elements.variantId;
    if (productId) productSelect.value = productId;
    variantSelect.innerHTML = merchVariantOptions(productSelect.value);
    const variant = state.merchCatalog.variants.find((item) => item.id === variantSelect.value);
    const price = lineForm.querySelector("[data-merch-line-price]");
    if (price) price.textContent = variant ? `Precio: ${money(activeVariantPrice(variant))}` : "Sin variantes disponibles";
  };

  const openDrawer = (trigger, productId = "") => {
    if (!shell || !drawer) return;
    returnFocus = trigger;
    shell.classList.add("is-open");
    shell.setAttribute("aria-hidden", "false");
    document.body.classList.add("merch-drawer-open");
    updateLineProduct(productId);
    drawer.focus();
  };

  const bindRemoveButtons = () => {
    shell?.querySelectorAll("[data-remove-merch]").forEach((button) => {
      button.addEventListener("click", async () => {
        if (state.merchOrder.status === "loading") return;
        const { removeCartLine } = await loadMerchOrderHelpers();
        state.merchCart = removeCartLine(state.merchCart, button.dataset.removeMerch);
        updateCart();
      });
    });
  };

  document.querySelector("[data-open-merch]")?.addEventListener("click", (event) => openDrawer(event.currentTarget));
  document.querySelectorAll("[data-order-product]").forEach((button) => {
    button.addEventListener("click", () => openDrawer(button, button.dataset.orderProduct));
  });
  shell?.querySelectorAll("[data-close-merch]").forEach((button) => button.addEventListener("click", closeDrawer));
  document.querySelectorAll("[data-open-size-guide]").forEach((button) => button.addEventListener("click", () => openSizeGuide(button)));
  shell?.querySelectorAll("[data-close-size-guide]").forEach((button) => button.addEventListener("click", closeSizeGuide));
  drawer?.addEventListener("keydown", (event) => {
    if (event.key === "Escape") sizeGuideModal?.classList.contains("is-open") ? closeSizeGuide() : closeDrawer();
    if (event.key === "Tab") {
      const focusable = [...drawer.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, a[href]')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
  });

  lineForm?.elements.productId?.addEventListener("change", (event) => updateLineProduct(event.target.value));
  lineForm?.elements.variantId?.addEventListener("change", () => updateLineProduct());
  lineForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (state.merchOrder.status === "loading" || state.merchCatalog.catalogSource === "fallback") return;
    if (!lineForm.reportValidity()) return;
    const product = state.merchCatalog.products.find((item) => item.id === lineForm.elements.productId.value);
    const variant = state.merchCatalog.variants.find((item) => item.id === lineForm.elements.variantId.value);
    if (!product || !variant || variant.is_orderable === false) return;
    const { addCartLine } = await loadMerchOrderHelpers();
    state.merchCart = addCartLine(state.merchCart, {
      variantId: variant.id,
      recipient: lineForm.elements.recipient.value.trim(),
      quantity: Number(lineForm.elements.quantity.value),
      unitPriceCents: activeVariantPrice(variant),
      productName: product.name,
      variantName: variant.attributes?.size || variant.name,
      price_cents: variant.price_cents,
      promotion_price_cents: variant.promotion_price_cents,
      promotion_is_active: variant.promotion_is_active,
      promotion_starts_at: variant.promotion_starts_at,
      promotion_ends_at: variant.promotion_ends_at
    });
    lineForm.elements.recipient.value = "";
    lineForm.elements.quantity.value = "1";
    updateCart();
  });

  bindRemoveButtons();
  if (lineForm?.elements.productId?.value) updateLineProduct();

  orderForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (state.merchOrder.status === "loading" || state.merchCatalog.catalogSource === "fallback") return;
    const status = orderForm.querySelector(".merch-form-status");
    const submit = orderForm.querySelector('button[type="submit"]');
    const contact = readContact();
    const { buildOrderPayload, orderPayloadFingerprint, removeSubmittedCartLines, resolveIdempotencyKey, validateCartRecipients, validateOrderContact } = await loadMerchOrderHelpers();
    const validation = validateOrderContact(contact);
    const recipientValidation = validateCartRecipients(state.merchCart);
    if (!validation.valid || !recipientValidation.valid || !orderForm.reportValidity()) {
      state.merchOrder = { ...state.merchOrder, status: "error", message: "Revisa los campos obligatorios antes de enviar." };
      status.className = "merch-form-status merch-status--error";
      status.textContent = state.merchOrder.message;
      return;
    }
    if (!state.merchCart.length) return;
    const submittedCart = state.merchCart.map((line) => ({ ...line }));
    const submittedContact = { ...contact };
    let payload = buildOrderPayload(submittedContact, submittedCart, state.merchOrder.idempotencyKey);
    const fingerprint = orderPayloadFingerprint(payload);
    const idempotencyKey = resolveIdempotencyKey(state.merchOrder, fingerprint);
    if (idempotencyKey !== state.merchOrder.idempotencyKey) {
      payload = buildOrderPayload(submittedContact, submittedCart, idempotencyKey);
    }
    state.merchOrder = { ...state.merchOrder, idempotencyKey, status: "loading", message: "Enviando pedido..." };
    setMerchSubmitting(true);
    state.merchOrder = { ...state.merchOrder, status: "loading", message: "Enviando pedido..." };
    status.className = "merch-form-status merch-status--loading";
    status.textContent = state.merchOrder.message;
    try {
      const result = await submitMerchOrderToSupabase(payload);
      state.merchCart = removeSubmittedCartLines(state.merchCart, submittedCart);
      state.merchOrder = {
        idempotencyKey: crypto.randomUUID(),
        failedFingerprint: "",
        status: "success",
        message: `Pedido ${result?.order_number || "recibido"}. Te contactaremos para confirmarlo.`
      };
      if (JSON.stringify(readContact()) === JSON.stringify(submittedContact)) orderForm.reset();
      status.className = "merch-form-status merch-status--success";
      status.textContent = state.merchOrder.message;
      updateCart();
    } catch (error) {
      state.merchOrder = { ...state.merchOrder, failedFingerprint: fingerprint, status: "error", message: error.message || "No se pudo enviar. Tus datos y tu pedido siguen aquí para reintentarlo." };
      status.className = "merch-form-status merch-status--error";
      status.textContent = state.merchOrder.message;
    } finally {
      setMerchSubmitting(false);
      submit.disabled = !state.merchCart.length;
    }
  });

  document.querySelector("[data-retry-merch]")?.addEventListener("click", () => {
    state.merchCatalog.status = "idle";
    render();
  });

  if (state.merchCatalog.status === "idle") {
    state.merchCatalog.status = "loading";
    loadMerchCatalog().then(render).catch((error) => {
      state.merchCatalog = { status: "ready", catalogSource: "fallback", products: APPROVED_FALLBACK_CATALOG, variants: [], error: error.message };
      render();
    });
  }
}

function openProfile(profile) {
  const modal = document.querySelector("#profileModal");
  const imageElement = modal.querySelector("#profileImage");
  if (profile.image) {
    imageElement.src = profile.image;
    imageElement.alt = profile.name;
    imageElement.style.objectPosition = profile.position || "center 18%";
    imageElement.hidden = false;
  } else {
    imageElement.hidden = true;
    imageElement.removeAttribute("src");
    imageElement.style.objectPosition = "";
  }
  modal.querySelector("#profileRole").textContent = profile.role;
  modal.querySelector("#profileTitle").textContent = profile.name;
  modal.querySelector("#profileText").textContent = profile.text;
  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
}

function openGalleryImage(image) {
  if (!image) return;
  const modal = document.querySelector("#galleryModal");
  const imageElement = modal.querySelector("#galleryModalImage");
  imageElement.src = image;
  imageElement.alt = t().media?.title || "Galería SKBC GIPUZKOA";
  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
}

function openTestimonial(item, copy) {
  const [audience, quote, name, image, rating] = item;
  const modal = document.querySelector("#testimonialModal");
  modal.querySelector("#testimonialModalName").textContent = name || copy.testimonials.title || "Testimonio";
  modal.querySelector("#testimonialModalRole").textContent = audience || "";
  modal.querySelector("#testimonialModalStars").innerHTML = ratingStars(rating);
  modal.querySelector("#testimonialModalText").textContent = quote || "";
  const imageElement = modal.querySelector("#testimonialModalImage");
  if (image) {
    imageElement.src = image;
    imageElement.alt = name || audience || "Testimonio";
    imageElement.hidden = false;
  } else {
    imageElement.hidden = true;
    imageElement.removeAttribute("src");
  }
  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
}

function closeTestimonial() {
  const modal = document.querySelector("#testimonialModal");
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
}

function closeProfile() {
  const modal = document.querySelector("#profileModal");
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
}

function closeGalleryImage() {
  const modal = document.querySelector("#galleryModal");
  const imageElement = modal.querySelector("#galleryModalImage");
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
  imageElement.removeAttribute("src");
}

document.querySelectorAll("[data-lang]").forEach((button) => {
  button.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    state.lang = button.dataset.lang;
    const url = new URL(location.href);
    url.searchParams.delete("lang");
    if (state.lang !== "es") url.searchParams.set("lang", state.lang);
    history.replaceState(null, "", url);
    localStorage.setItem("skbc_lang", state.lang);
    trackEvent("language_change", { language: state.lang });
    render();
  });
});

const menuButton = document.querySelector(".menu-button");
const mainNav = document.querySelector(".main-nav");

function setMenuOpen(isOpen) {
  mainNav.hidden = !isOpen;
  menuButton.setAttribute("aria-expanded", String(isOpen));
}

menuButton.addEventListener("click", () => setMenuOpen(mainNav.hidden));

document.addEventListener("click", (event) => {
  if (mainNav.hidden || menuButton.contains(event.target)) return;
  if (!mainNav.contains(event.target) || event.target.closest("a[href]")) setMenuOpen(false);
});

window.addEventListener("hashchange", () => setMenuOpen(false));

document.querySelector(".profile-modal__close").addEventListener("click", closeProfile);
document.querySelector("#profileModal").addEventListener("click", (event) => {
  if (event.target.id === "profileModal") closeProfile();
});
document.querySelector(".testimonial-modal__close").addEventListener("click", closeTestimonial);
document.querySelector("#testimonialModal").addEventListener("click", (event) => {
  if (event.target.id === "testimonialModal") closeTestimonial();
});
document.querySelector(".gallery-modal__close").addEventListener("click", closeGalleryImage);
document.querySelector("#galleryModal").addEventListener("click", (event) => {
  if (event.target.id === "galleryModal") closeGalleryImage();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!mainNav.hidden) {
      setMenuOpen(false);
      menuButton.focus();
    }
    closeProfile();
    closeGalleryImage();
    closeTestimonial();
  }
});

window.addEventListener("scroll", () => {
  document.querySelector(".topbar").classList.toggle("is-scrolled", window.scrollY > 12);
}, { passive: true });

render();
if (!window.SKBC_ADMIN_PREVIEW) scheduleKidsPhoto();
setInterval(updateDojoStatuses, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updateDojoStatuses();
});
