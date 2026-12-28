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

const DPAD_REPEAT_THROTTLE_MS = 80;
const BACKDROP_DEBOUNCE_MS = 180;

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
    this._focusRows = [];
    this._heroRefs = null;
    this._backdropTimer = null;
    this._lastBackdropUrl = "";
    this._lastRepeatAt = 0;
    this.abortController = typeof AbortController === "function" ? new AbortController() : null;

    if (!this.container.__scoutClickBound) {
      this.container.__scoutClickBound = true;
      this.container.addEventListener("click", (event) => {
        const node = event.target?.closest?.("[data-scout-action]");
        if (!node || !this.container?.contains(node)) return;
        this.activateNode(node);
      });
    }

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

    const discoverTask = queryScoutTitles(this.filters, { signal })
      .then((discoverRes) => {
        if (signal?.aborted) return;
        this.discoverItems = Array.isArray(discoverRes?.items) ? discoverRes.items : [];
        if (discoverRes?.needsTmdbKey && !this.discoverItems.length && !this.dailyShelves.length) {
          this.error = pt
            ? "Configure uma chave da API TMDB nas Configurações para usar o Scout."
            : "Configure a TMDB API key in Settings to use Scout.";
        }
        if (!this.focusedItem && this.discoverItems.length) {
          this.focusedItem = this.discoverItems[0];
        }
        this.loading = false;
        this.render();
      })
      .catch((err) => {
        if (signal?.aborted) return;
        this.error = String(
          err?.message || (pt ? "Não foi possível carregar o Scout." : "Unable to load Scout recommendations.")
        );
        this.loading = false;
        this.render();
      });

    const dailyTask = (
      this.dailyShelves.length && !forceDaily
        ? Promise.resolve({ shelves: this.dailyShelves })
        : getDailyScoutPicks({ forceRefresh: forceDaily, signal })
    )
      .then((dailyRes) => {
        if (signal?.aborted) return;
        const nextShelves = Array.isArray(dailyRes?.shelves) ? dailyRes.shelves : [];
        if (nextShelves.length) {
          this.dailyShelves = nextShelves;
          if (!this.focusedItem) {
            this.focusedItem = nextShelves[0]?.items?.[0] || null;
          }
          this.render();
        }
      })
      .catch(() => {
        // Non-fatal: discover shelf remains usable.
      });

    await Promise.all([discoverTask, dailyTask]);
  },

  async reloadDiscoverOnly() {
    const signal = this.abortController?.signal || null;
    this.loading = true;
    this.render();
    try {
      const res = await queryScoutTitles(this.filters, { signal });
      if (signal?.aborted) return;
      this.discoverItems = Array.isArray(res?.items) ? res.items : [];
      this.focusedItem = this.discoverItems[0] || this.focusedItem;
    } catch (_) {
      // keep existing items on transient error
    } finally {
      if (!signal?.aborted) {
        this.loading = false;
        this.render();
      }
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

  buildMetaPillsMarkup(hero) {
    return [
      hero?.releaseInfo ? `<span class="scout-meta-pill">${escapeHtml(hero.releaseInfo)}</span>` : "",
      hero?.imdbRating ? `<span class="scout-meta-pill is-rating">★ ${escapeHtml(hero.imdbRating)}</span>` : ""
    ]
      .filter(Boolean)
      .join("");
  },

  render() {
    if (!this.container) return;
    const pt = usePt();
    const shelves = this.getShelves();
    const totalRows = 1 + shelves.length;
    this.focusRow = Math.max(0, Math.min(totalRows - 1, this.focusRow));
    const maxCol =
      this.focusRow === 0
        ? this.getFilterChips().length - 1
        : Math.max(0, (shelves[this.focusRow - 1]?.items?.length || 1) - 1);
    this.focusCol = Math.max(0, Math.min(maxCol, this.focusCol));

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

    const bgUrl = hero?.background || "";
    const bgStyle = bgUrl ? ` style="background-image:url('${escapeHtml(bgUrl.replace(/'/g, "%27"))}')"` : "";
    this._lastBackdropUrl = bgUrl;

    this.container.innerHTML = `
      <div class="scout-shell">
        <div id="scoutBackdrop" class="scout-backdrop"${bgStyle}></div>
        <div class="scout-backdrop-scrim"></div>
        <div class="scout-content">
          <header class="scout-hero">
            <div class="scout-kicker">${escapeHtml(pt ? "SCOUT • CURADORIA PESSOAL" : "SCOUT • PERSONAL CURATOR")}</div>
            <div class="scout-title-row">
              <h1 id="scoutTitle" class="scout-title">${escapeHtml(hero?.name || "Scout")}</h1>
              <div id="scoutMetaPills" class="scout-meta-pills">${this.buildMetaPillsMarkup(hero)}</div>
            </div>
            <p id="scoutOverview" class="scout-overview">${escapeHtml(hero?.overview || "")}</p>
            <div class="scout-filter-bar">${chipsMarkup}</div>
          </header>
          <main class="scout-shelves">${shelvesMarkup}</main>
        </div>
      </div>
    `;

    this._cacheDomRefs();
    this._scrollFocusedIntoView();
  },

  _cacheDomRefs() {
    if (!this.container) {
      this._focusRows = [];
      this._heroRefs = null;
      return;
    }
    this._heroRefs = {
      backdrop: this.container.querySelector("#scoutBackdrop"),
      title: this.container.querySelector("#scoutTitle"),
      metaPills: this.container.querySelector("#scoutMetaPills"),
      overview: this.container.querySelector("#scoutOverview"),
      content: this.container.querySelector(".scout-content")
    };
    const rows = [];
    rows[0] = Array.from(this.container.querySelectorAll('.scout-chip[data-row="0"]'));
    this.container.querySelectorAll(".scout-shelf-row").forEach((rowEl, idx) => {
      rows[idx + 1] = Array.from(rowEl.querySelectorAll(".scout-card"));
    });
    this._focusRows = rows;
  },

  _scrollFocusedIntoView() {
    const content = this._heroRefs?.content;
    if (this.focusRow === 0) {
      if (content) content.scrollTop = 0;
      return;
    }
    const node = this._focusRows[this.focusRow]?.[this.focusCol];
    if (node?.scrollIntoView) {
      node.scrollIntoView({ block: "nearest", inline: "center" });
    }
  },

  _scheduleBackdropUpdate(bgUrl) {
    if (!bgUrl || bgUrl === this._lastBackdropUrl) return;
    if (this._backdropTimer) {
      clearTimeout(this._backdropTimer);
    }
    this._backdropTimer = setTimeout(() => {
      this._backdropTimer = null;
      const backdropEl = this._heroRefs?.backdrop;
      if (!backdropEl) return;
      const safe = String(bgUrl).replace(/'/g, "%27");
      backdropEl.style.backgroundImage = `url('${safe}')`;
      this._lastBackdropUrl = bgUrl;
    }, BACKDROP_DEBOUNCE_MS);
  },

  updateFocus(prevRow, prevCol, shelves) {
    const prevNode = this._focusRows[prevRow]?.[prevCol];
    if (prevNode) prevNode.classList.remove("focused");
    const nextNode = this._focusRows[this.focusRow]?.[this.focusCol];
    if (nextNode) nextNode.classList.add("focused");

    this._scrollFocusedIntoView();

    if (this.focusRow > 0) {
      const item = shelves[this.focusRow - 1]?.items?.[this.focusCol];
      if (item) {
        this.focusedItem = item;
        const refs = this._heroRefs;
        if (refs?.title) refs.title.textContent = item.name || "Scout";
        if (refs?.metaPills) refs.metaPills.innerHTML = this.buildMetaPillsMarkup(item);
        if (refs?.overview) refs.overview.textContent = item.overview || "";
        this._scheduleBackdropUpdate(item.background || "");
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
    if (event?.repeat && (code === 37 || code === 38 || code === 39 || code === 40)) {
      const now = Date.now();
      if (now - this._lastRepeatAt < DPAD_REPEAT_THROTTLE_MS) {
        event?.preventDefault?.();
        return;
      }
      this._lastRepeatAt = now;
    }

    const shelves = this.getShelves();
    const totalRows = 1 + shelves.length;
    const prevRow = this.focusRow;
    const prevCol = this.focusCol;

    if (code === 37) {
      event?.preventDefault?.();
      this.focusCol = Math.max(0, this.focusCol - 1);
      if (this.focusCol !== prevCol) this.updateFocus(prevRow, prevCol, shelves);
      return;
    }
    if (code === 39) {
      event?.preventDefault?.();
      const maxCol =
        this.focusRow === 0
          ? this.getFilterChips().length - 1
          : Math.max(0, (shelves[this.focusRow - 1]?.items?.length || 1) - 1);
      this.focusCol = Math.min(maxCol, this.focusCol + 1);
      if (this.focusCol !== prevCol) this.updateFocus(prevRow, prevCol, shelves);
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
      if (this.focusRow !== prevRow || this.focusCol !== prevCol) {
        this.updateFocus(prevRow, prevCol, shelves);
      }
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
      if (this.focusRow !== prevRow || this.focusCol !== prevCol) {
        this.updateFocus(prevRow, prevCol, shelves);
      }
      return;
    }
    if (code === 13) {
      event?.preventDefault?.();
      const focusedNode = this._focusRows[this.focusRow]?.[this.focusCol];
      if (focusedNode) this.activateNode(focusedNode);
    }
  },

  cleanup() {
    if (this._backdropTimer) {
      clearTimeout(this._backdropTimer);
      this._backdropTimer = null;
    }
    this.abortController?.abort?.();
    this.abortController = null;
    this._focusRows = [];
    this._heroRefs = null;
    if (this.container) {
      ScreenUtils.hide(this.container);
    }
  }
};
