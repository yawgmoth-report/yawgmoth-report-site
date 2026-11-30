const months = ["january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december"];

function isoDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  return date.toISOString().slice(0, 10);
}

// Never depend on the browser's locale-dependent Date.parse for archive dates.
export function eventDate(value, reportDate = "") {
  const text = String(value || "").trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return isoDate(...iso.slice(1).map(Number));
  const written = text.match(/^([a-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/i);
  if (!written) return "";
  const month = months.indexOf(written[1].toLowerCase()) + 1;
  if (!month) return "";
  let year = Number(written[3] || reportDate.slice(0, 4));
  if (!year) return "";
  // A December event in a January report belongs to the previous year.
  if (!written[3] && month > Number(reportDate.slice(5, 7))) year -= 1;
  return isoDate(year, month, Number(written[2]));
}

export function classifyEvent(deck) {
  if (["league", "challenge", "other"].includes(deck.eventType)) return deck.eventType;
  const event = String(deck.event || "");
  if (/\bchallenge\b/i.test(event)) return "challenge";
  if (/\b(?:modern|mtgo)\b.*\bleague\b/i.test(event) && /\b5\s*[-–—−]\s*0\b/.test(deck.result || "")) return "league";
  return "other";
}

const normalize = value => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");

export function sourceURL(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

function sourceKey(url) {
  const canonical = new URL(url);
  // Preserve deck IDs in query strings and pilot anchors on tournament pages.
  if (/^(www\.)?mtggoldfish\.com$/.test(canonical.hostname) && ["#paper", "#online"].includes(canonical.hash)) canonical.hash = "";
  for (const key of [...canonical.searchParams.keys()]) {
    if (key.startsWith("utm_") || (canonical.hostname === "mtgcanarias.com" && key === "evo")) canonical.searchParams.delete(key);
  }
  canonical.searchParams.sort();
  return canonical.href;
}

export function prepareDecks(entries) {
  const seenSources = new Set();
  const seenEvents = new Set();
  const decks = [];
  for (const entry of entries) {
    const url = sourceURL(entry.url);
    if (!url) continue;
    const dateISO = eventDate(entry.eventDate || entry.date, entry.reportDate);
    const pilot = normalize(entry.title);
    const source = JSON.stringify([sourceKey(url), pilot, dateISO]);
    // Same pilot, event, date and finish can be linked from different providers.
    // Keep event numbers such as "(1)": these distinguish same-day tournaments.
    const event = dateISO && pilot && entry.event && entry.result
      ? JSON.stringify([pilot, dateISO, normalize(entry.event), normalize(entry.result)]) : "";
    const duplicate = seenSources.has(source) || (event && seenEvents.has(event));
    seenSources.add(source);
    if (event) seenEvents.add(event);
    if (!duplicate) decks.push({ ...entry, url: url.href, dateISO, eventType: classifyEvent(entry), id: source });
  }
  return decks;
}

export function filterDecks(decks, { from = "", to = "", eventType = "all", pilot = "" } = {}) {
  if (from && to && from > to) return [];
  const pilotQuery = normalize(pilot);
  return decks.filter(deck =>
    (!pilotQuery || normalize(deck.title).includes(pilotQuery)) &&
    (eventType === "all" || deck.eventType === eventType) &&
    (!from || (deck.dateISO && deck.dateISO >= from)) &&
    (!to || (deck.dateISO && deck.dateISO <= to))
  );
}

// Uniform among eligible lists, avoiding an immediate repeat when possible.
export function pickDeck(decks, previousId = "", random = Math.random) {
  const pool = decks.length > 1 ? decks.filter(deck => deck.id !== previousId) : decks;
  return pool.length ? pool[Math.floor(random() * pool.length)] : null;
}
