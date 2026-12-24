import { Router } from "../../navigation/routerState.js";
import { ScreenUtils } from "../../navigation/screen.js";
import { Platform } from "../../../platform/index.js";
import { I18n } from "../../../i18n/index.js";
import { escapeHtml } from "../home/homeUtils.js";
import {
  DEFAULT_SCOUT_FILTERS,
  SCOUT_AWARDS,
  SCOUT_COUCH,
  SCOUT_COUNTRIES,
  SCOUT_DECADES,
  SCOUT_MEDIA_TYPES,
  SCOUT_MOODS,
  SCOUT_RUNTIMES,
  findPreset,
  isPortugueseLocale,
  scoutLabel
} from "../../../core/scout/scoutPresets.js";
import { getDailyScoutPicks, queryScoutTitles } from "../../../core/scout/scoutEngine.js";

function cyclePreset(list, currentId) {
  const idx = list.findIndex((entry) => entry.id === currentId);
  if (idx < 0) return list[0].id;
  return list[(idx + 1) % list.length].id;
}

function usePt() {
  try {
    return isPortugueseLocale(I18n.getLanguage?.());
  } catch (_) {
    return isPortugueseLocale();
  }
}

export const ScoutScreen = {
  async mount(params = {}) {
    this.container = document.getElementById("scout");
    if (!this.container) {
      this.container = document.createElement("div");
      this.container.id = "scout";
      this.container.className = "screen scout-screen";
      document.body.appendChild(this.container);
    }
    this.params = params;
    this.filters = { ...DEFAULT_SCOUT_FILTERS };
    this.discoverItems = [];
    this.dailyShelves = [];
    this.loading = true;
    this.error = "";
    this.focusedItem = null;
    this.focusRow = 0; // 0 = filter bar, 1+ = item shelves
    this.focusCol = 0;
    this.abortController = typeof AbortController === "function" ? new AbortController() : null;

    ScreenUtils.show(this.container);
    this.render();
    await this.loadData();
  },

  async loadData({ forceDaily = false } = {}) {
    const signal = this.abortController?.signal || null;
    const pt = usePt();
    this.loading = true;
    this.error = "";
    this.render();

    try {
      const [discoverRes, dailyRes] = await Promise.all([
        queryScoutTitles(this.filters, { signal }),
        this.dailyShelves.length && !forceDaily
          ? Promise.resolve({ shelves: this.dailyShelves })
          : getDailyScoutPicks({ forceRefresh: forceDaily, signal })
      ]);

      this.discoverItems = Array.isArray(discoverRes?.items) ? discoverRes.items : [];
      this.dailyShelves = Array.isArray(dailyRes?.shelves) ? dailyRes.shelves : [];
      if (discoverRes?.needsTmdbKey && !this.discoverItems.length && !this.dailyShelves.length) {
        this.error = pt
          ? "Configure uma chave da API TMDB nas Configurações para usar o Scout."
          : "Configure a TMDB API key in Settings to use Scout.";
      }
      this.focusedItem = this.discoverItems[0] || this.dailyShelves[0]?.items?.[0] || null;
    } catch (err) {
      if (signal?.aborted) return;
      this.error = String(
        err?.message || (pt ? "Não foi possível carregar o Scout." : "Unable to load Scout recommendations.")
      );
    } finally {
      this.loading = false;
      this.render();
    }
  },

  async reloadDiscoverOnly() {
    const signal = this.abortController?.signal || null;
    this.loading = true;
    this.render();
    try {
      const res = await queryScoutTitles(this.filters, { signal });
      this.discoverItems = Array.isArray(res?.items) ? res.items : [];
      this.focusedItem = this.discoverItems[0] || this.focusedItem;
    } catch (_) {
      // keep existing items on transient error
    } finally {
      this.loading = false;
      this.render();
    }
  },

  getFilterChips() {
    const pt = usePt();
    return [
      { key: "mediaType", label: scoutLabel(findPreset(SCOUT_MEDIA_TYPES, this.filters.mediaType), pt), list: SCOUT_MEDIA_TYPES },
      { key: "mood", label: scoutLabel(findPreset(SCOUT_MOODS, this.filters.mood), pt), list: SCOUT_MOODS },
      { key: "runtime", label: scoutLabel(findPreset(SCOUT_RUNTIMES, this.filters.runtime), pt), list: SCOUT_RUNTIMES },
      { key: "couch", label: scoutLabel(findPreset(SCOUT_COUCH, this.filters.couch), pt), list: SCOUT_COUCH },
      { key: "decade", label: scoutLabel(findPreset(SCOUT_DECADES, this.filters.decade), pt), list: SCOUT_DECADES },
      { key: "country", label: scoutLabel(findPreset(SCOUT_COUNTRIES, this.filters.country), pt), list: SCOUT_COUNTRIES },
      { key: "award", label: scoutLabel(findPreset(SCOUT_AWARDS, this.filters.award), pt), list: SCOUT_AWARDS },
      { key: "reset", label: pt ? "Limpar" : "Reset", list: null }
    ];
  },

  getShelves() {
    const pt = usePt();
    const shelves = [];
    if (this.discoverItems.length) {
      const awardPreset = findPreset(SCOUT_AWARDS, this.filters.award);
      const moodPreset = findPreset(SCOUT_MOODS, this.filters.mood);
      const title =
        this.filters.award !== "none"
          ? scoutLabel(awardPreset, pt)
          : this.filters.mood !== "any"
            ? pt
              ? `Escolhas: ${scoutLabel(moodPreset, pt)}`
              : `${scoutLabel(moodPreset, pt)} Picks`
            : pt
              ? "Explorar no Scout"
              : "Explore with Scout";
      shelves.push({ id: "scout_discover", title, items: this.discoverItems });
    }
    this.dailyShelves.forEach((shelf) => {
      if (Array.isArray(shelf?.items) && shelf.items.length) {
        shelves.push(shelf);
      }
    });
    return shelves;
  },

  render() {
    if (!this.container) return;
    const pt = usePt();
    const shelves = this.getShelves();
    const hero = this.focusedItem || shelves[0]?.items?.[0] || null;
    const chips = this.getFilterChips();

    const chipsMarkup = chips
      .map((chip, idx) => {
        const focused = this.focusRow === 0 && this.focusCol === idx;
        const active =
          chip.key !== "reset" &&
          chip.key !== "mediaType" &&
          this.filters[chip.key] !== DEFAULT_SCOUT_FILTERS[chip.key];
        return `<button class="scout-chip focusable${focused ? " focused" : ""}${active ? " is-active" : ""}" data-scout-action="cycleFilter" data-filter-key="${escapeHtml(chip.key)}" data-row="0" data-col="${idx}">${escapeHtml(chip.label)}</button>`;
      })
      .join("");

    const shelvesMarkup = shelves.length
      ? shelves
          .map((shelf, shelfIdx) => {
            const rowIndex = shelfIdx + 1;
            const cards = shelf.items
              .map((item, colIdx) => {
                const focused = this.focusRow === rowIndex && this.focusCol === colIdx;
                return `
                  <article class="scout-card focusable${focused ? " focused" : ""}" data-scout-action="openItem" data-item-id="${escapeHtml(item.id)}" data-item-type="${escapeHtml(item.type)}" data-row="${rowIndex}" data-col="${colIdx}">
                    ${item.poster ? `<img src="${escapeHtml(item.poster)}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" />` : `<div class="scout-card-placeholder">${escapeHtml(item.name)}</div>`}
                    <div class="scout-card-meta">
                      <div class="scout-card-title">${escapeHtml(item.name)}</div>
                      <div class="scout-card-sub">${escapeHtml([item.releaseInfo, item.imdbRating ? `★ ${item.imdbRating}` : ""].filter(Boolean).join(" • "))}</div>
                    </div>
                  </article>`;
              })
              .join("");
            return `
              <section class="scout-shelf">
                <h2 class="scout-shelf-title">${escapeHtml(shelf.title)}</h2>
                <div class="scout-shelf-row">${cards}</div>
              </section>`;
          })
          .join("")
      : this.loading
        ? `<div class="scout-status">${escapeHtml(pt ? "Preparando sugestões no Scout..." : "Curating picks with Scout...")}</div>`
        : `<div class="scout-status">${escapeHtml(this.error || (pt ? "Nenhum título encontrado. Tente relaxar um filtro." : "No matching titles found. Try relaxing a filter."))}</div>`;

    const bgStyle = hero?.background
      ? ` style="background-image:url('${escapeHtml(hero.background.replace(/'/g, "%27"))}')"`
      : "";

    const metaPills = [
      hero?.releaseInfo ? `<span class="scout-meta-pill">${escapeHtml(hero.releaseInfo)}</span>` : "",
      hero?.imdbRating ? `<span class="scout-meta-pill is-rating">★ ${escapeHtml(hero.imdbRating)}</span>` : ""
    ]
      .filter(Boolean)
      .join("");

    this.container.innerHTML = `
      <div class="scout-shell">
        <div class="scout-backdrop"${bgStyle}></div>
        <div class="scout-backdrop-scrim"></div>
        <div class="scout-content">
          <header class="scout-hero">
            <div class="scout-kicker">${escapeHtml(pt ? "SCOUT • CURADORIA PESSOAL" : "SCOUT • PERSONAL CURATOR")}</div>
            <div class="scout-title-row">
              <h1 class="scout-title">${escapeHtml(hero?.name || "Scout")}</h1>
              ${metaPills ? `<div class="scout-meta-pills">${metaPills}</div>` : ""}
            </div>
            ${hero?.overview ? `<p class="scout-overview">${escapeHtml(hero.overview)}</p>` : ""}
            <div class="scout-filter-bar">${chipsMarkup}</div>
          </header>
          <main class="scout-shelves">${shelvesMarkup}</main>
        </div>
      </div>
    `;

    this.container.querySelectorAll("[data-scout-action]").forEach((node) => {
      node.addEventListener("click", () => this.activateNode(node));
    });

    const content = this.container.querySelector(".scout-content");
    if (this.focusRow === 0 && content) {
      content.scrollTop = 0;
    } else {
      const focusedNode = this.container.querySelector(".focusable.focused");
      if (focusedNode?.scrollIntoView) {
        focusedNode.scrollIntoView({ block: "nearest", inline: "center" });
      }
    }
  },

  activateNode(node) {
    const action = String(node?.dataset?.scoutAction || "");
    if (action === "cycleFilter") {
      const key = String(node.dataset.filterKey || "");
      if (key === "reset") {
        this.filters = { ...DEFAULT_SCOUT_FILTERS };
      } else {
        const chip = this.getFilterChips().find((c) => c.key === key);
        if (chip?.list) {
          this.filters[key] = cyclePreset(chip.list, this.filters[key]);
        }
      }
      void this.reloadDiscoverOnly();
      return;
    }
    if (action === "openItem") {
      const itemId = String(node.dataset.itemId || "");
      const itemType = String(node.dataset.itemType || "movie");
      if (itemId) {
        Router.navigate("detail", {
          itemId,
          itemType,
          fallbackBackdrop: this.focusedItem?.background || ""
        });
      }
    }
  },

  onKeyDown(event) {
    if (Platform.isBackEvent?.(event)) {
      event?.preventDefault?.();
      Router.back();
      return;
    }
    const code = Number(event?.keyCode || 0);
    const shelves = this.getShelves();
    const totalRows = 1 + shelves.length;

    if (code === 37) {
      event?.preventDefault?.();
      this.focusCol = Math.max(0, this.focusCol - 1);
      this.syncFocusedItem(shelves);
      this.render();
      return;
    }
    if (code === 39) {
      event?.preventDefault?.();
      const maxCol =
        this.focusRow === 0
          ? this.getFilterChips().length - 1
          : Math.max(0, (shelves[this.focusRow - 1]?.items?.length || 1) - 1);
      this.focusCol = Math.min(maxCol, this.focusCol + 1);
      this.syncFocusedItem(shelves);
      this.render();
      return;
    }
    if (code === 38) {
      event?.preventDefault?.();
      this.focusRow = Math.max(0, this.focusRow - 1);
      const maxCol =
        this.focusRow === 0
          ? this.getFilterChips().length - 1
          : Math.max(0, (shelves[this.focusRow - 1]?.items?.length || 1) - 1);
      this.focusCol = Math.min(this.focusCol, maxCol);
      this.syncFocusedItem(shelves);
      this.render();
      return;
    }
    if (code === 40) {
      event?.preventDefault?.();
      this.focusRow = Math.min(totalRows - 1, this.focusRow + 1);
      const maxCol =
        this.focusRow === 0
          ? this.getFilterChips().length - 1
          : Math.max(0, (shelves[this.focusRow - 1]?.items?.length || 1) - 1);
      this.focusCol = Math.min(this.focusCol, maxCol);
      this.syncFocusedItem(shelves);
      this.render();
      return;
    }
    if (code === 13) {
      event?.preventDefault?.();
      const focusedNode = this.container?.querySelector(".focusable.focused");
      if (focusedNode) this.activateNode(focusedNode);
    }
  },

  syncFocusedItem(shelves) {
    if (this.focusRow > 0) {
      const shelf = shelves[this.focusRow - 1];
      if (shelf?.items?.[this.focusCol]) {
        this.focusedItem = shelf.items[this.focusCol];
      }
    }
  },

  cleanup() {
    this.abortController?.abort?.();
    this.abortController = null;
    if (this.container) {
      ScreenUtils.hide(this.container);
    }
  }
};
