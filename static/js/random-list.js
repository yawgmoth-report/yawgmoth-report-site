import { prepareDecks, filterDecks, pickDeck } from "./random-list-core.mjs?v=pilot-search-1";

const root = document.querySelector("[data-random-list]");
if (root) {
  const form = root.querySelector("form");
  const from = form.elements.from;
  const to = form.elements.to;
  const eventType = form.elements.eventType;
  const pilot = form.elements.pilot;
  const pilotSuggestions = root.querySelector("#random-pilots");
  const count = root.querySelector("[data-count]");
  const error = root.querySelector("[data-error]");
  const button = root.querySelector("[data-pick]");
  const result = root.querySelector("[data-result]");
  let decks = [];
  let pool = [];
  let previousId = "";
  let state = "loading";

  function updateFilters() {
    if (state !== "ready") return;
    const invalid = from.value && to.value && from.value > to.value;
    from.setAttribute("aria-invalid", String(Boolean(invalid)));
    to.setAttribute("aria-invalid", String(Boolean(invalid)));
    error.textContent = invalid ? "Choose a start date on or before the end date." : "";
    error.hidden = !invalid;
    pool = filterDecks(decks, { from: from.value, to: to.value, eventType: eventType.value, pilot: pilot.value });
    button.disabled = !pool.length || Boolean(invalid);
    result.hidden = true;
    previousId = "";
    button.textContent = "Pick a random list";
    if (invalid) count.textContent = "Update the date range to draw a list.";
    else if (!decks.length) count.textContent = "There are no linked decklists in the archive yet.";
    else if (!pool.length) count.textContent = "No lists match these filters. Try another pilot, a wider date range, or a different event type.";
    else count.textContent = `${pool.length} ${pool.length === 1 ? "list matches" : "lists match"} · ${decks.length} in the archive`;
  }

  function text(selector, value) {
    result.querySelector(selector).textContent = value || "";
  }

  function showDeck(deck) {
    text("[data-title]", deck.title || "Yawgmoth decklist");
    text("[data-variant]", deck.variant);
    text("[data-event]", deck.event || "Event not specified");
    text("[data-finish]", deck.result || "Result not specified");
    text("[data-date]", deck.dateISO
      ? new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${deck.dateISO}T00:00:00Z`))
      : deck.date || "Date not specified");
    text("[data-notes]", deck.notes);
    result.querySelector("[data-notes]").hidden = !deck.notes;
    result.querySelector("[data-source]").href = deck.url;
    result.querySelector("[data-report]").href = deck.reportUrl;
    text("[data-source-label]", `Source: ${deck.source || new URL(deck.url).hostname}. Opens in a new tab.`);
    result.hidden = false;
    button.textContent = pool.length > 1 ? "Pick another list" : "Pick this list again";
  }

  async function loadArchive() {
    state = "loading";
    error.hidden = true;
    button.disabled = true;
    count.textContent = "Loading the weekly archive…";
    try {
      const response = await fetch(root.dataset.archiveUrl);
      if (!response.ok) throw new Error("Archive unavailable");
      const entries = await response.json();
      if (!Array.isArray(entries)) throw new Error("Invalid archive");
      decks = prepareDecks(entries);
      const pilots = [...new Set(decks.map(deck => String(deck.title || "").trim()).filter(Boolean))]
        .sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
      pilotSuggestions.replaceChildren(...pilots.map(name => {
        const option = document.createElement("option");
        option.value = name;
        return option;
      }));
      state = "ready";
      updateFilters();
    } catch {
      state = "error";
      count.textContent = "The archive could not be loaded. Please try again.";
      button.textContent = "Try again";
      button.disabled = false;
    }
  }

  form.addEventListener("input", updateFilters);
  form.addEventListener("change", updateFilters);
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (state === "error") { loadArchive(); return; }
    if (state !== "ready") return;
    const deck = pickDeck(pool, previousId);
    if (deck) { previousId = deck.id; showDeck(deck); }
  });
  root.querySelector("[data-reset]").addEventListener("click", () => {
    form.reset();
    updateFilters();
  });
  loadArchive();
}
