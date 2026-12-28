import { Router } from "../../navigation/routerState.js";
import { ScreenUtils } from "../../navigation/screen.js";
import { Platform } from "../../../platform/index.js";
import { I18n } from "../../../i18n/index.js";
import { NuvioDialog } from "../../components/nuvioDialog.js";
import { focusWithoutAutoScroll } from "../../components/sidebarNavigation.js";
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
import {
  clearDailyScoutPicksCache,
  getDailyScoutPicks,
  queryScoutTitles
} from "../../../core/scout/scoutEngine.js";
import { ScoutTasteStore } from "../../../data/local/scoutTasteStore.js";
import { askScoutAi } from "../../../core/scout/scoutAskService.js";
import { pickRandomMixEpisode } from "../../../core/scout/scoutMixService.js";

const DPAD_REPEAT_THROTTLE_MS = 80;
const BACKDROP_DEBOUNCE_MS = 180;
const ACTIVATE_DEBOUNCE_MS = 220;

const FILTER_DIALOG_TITLES = {
  mediaType: { en: "Type", pt: "Tipo" },
  mood: { en: "Mood", pt: "Humor" },
  runtime: { en: "Length", pt: "Duração" },
  couch: { en: "Watching with", pt: "Companhia" },
  decade: { en: "Era", pt: "Década" },
  country: { en: "Country", pt: "País" },
  award: { en: "Awards", pt: "Prêmios" }
};

function usePt() {
  try {
    return isPortugueseLocale(I18n.getLanguage?.());
  } catch (_) {
    return isPortugueseLocale();
  }
}

export const ScoutScreen = {
  getRouteStateKey() {
    return "scout";
  },

  captureRouteState() {
    return {
      filters: this.filters ? { ...this.filters } : { ...DEFAULT_SCOUT_FILTERS },
      discoverItems: Array.isArray(this.discoverItems) ? [...this.discoverItems] : [],
      dailyShelves: Array.isArray(this.dailyShelves) ? [...this.dailyShelves] : [],
      focusedItem: this.focusedItem ? { ...this.focusedItem } : null,
      focusRow: Number(this.focusRow || 0),
      focusCol: Number(this.focusCol || 0),
      scrollTop: Number(this._heroRefs?.content?.scrollTop || 0)
    };
  },

  hydrateFromRouteState(restoredState = null) {
    const snapshot = restoredState && typeof restoredState === "object" ? restoredState : null;
    if (!snapshot) {
      return false;
    }
    const discoverItems = Array.isArray(snapshot.discoverItems) ? snapshot.discoverItems : [];
    const dailyShelves = Array.isArray(snapshot.dailyShelves) ? snapshot.dailyShelves : [];
    if (!discoverItems.length && !dailyShelves.length) {
      return false;
    }
    this.filters = snapshot.filters ? { ...DEFAULT_SCOUT_FILTERS, ...snapshot.filters } : { ...DEFAULT_SCOUT_FILTERS };
    this.discoverItems = [...discoverItems];
    this.dailyShelves = [...dailyShelves];
    this.focusedItem = snapshot.focusedItem ? { ...snapshot.focusedItem } : null;
    this.focusRow = Math.max(0, Number(snapshot.focusRow || 0));
    this.focusCol = Math.max(0, Number(snapshot.focusCol || 0));
    this._restoredScrollTop = Math.max(0, Number(snapshot.scrollTop || 0));
    this.loading = false;
    this.error = "";
    return true;
  },

  async mount(params = {}, navigationContext = {}) {
    this.container = document.getElementById("scout");
    if (!this.container) {
      this.container = document.createElement("div");
      this.container.id = "scout";
      this.container.className = "screen scout-screen";
      (document.getElementById("app") || document.body).appendChild(this.container);
    }
    this.params = params;
    this.filters = { ...DEFAULT_SCOUT_FILTERS };
    this.discoverItems = [];
    this.dailyShelves = [];
    this.askItems = [];
    this.askPromptLabel = "";
    this.loading = true;
    this.error = "";
    this.focusedItem = null;
    this.focusRow = 0; // 0 = filter bar, 1+ = item shelves
    this.focusCol = 0;
    this._restoredScrollTop = null;
    this._focusRows = [];
    this._heroRefs = null;
    this._backdropTimer = null;
    this._lastBackdropUrl = "";
    this._lastRepeatAt = 0;
    this._lastActivate = null;
    this.filterDialog = null;
    this.abortController = typeof AbortController === "function" ? new AbortController() : null;

    if (!this.container.__scoutClickBound) {
      this.container.__scoutClickBound = true;
      this.container.addEventListener("click", (event) => {
        if (Number(event?.detail || 0) === 0) return;
        const node = event.target?.closest?.("[data-scout-action]");
        if (!node || !this.container?.contains(node)) return;
        this.activateNode(node);
      });
    }

    const restored =
      Boolean(navigationContext?.isBackNavigation) &&
      this.hydrateFromRouteState(navigationContext?.restoredState || null);

    ScreenUtils.show(this.container);
    this.render();
    if (restored) {
      if (this._heroRefs?.content && Number.isFinite(this._restoredScrollTop)) {
        this._heroRefs.content.scrollTop = this._restoredScrollTop;
      }
      this._restoredScrollTop = null;
      return;
    }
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
      { key: "askAi", label: pt ? "Perguntar IA" : "Ask AI", list: null },
      { key: "mix", label: pt ? "Mix" : "Mix", list: null },
      { key: "rate", label: pt ? "Avaliar" : "Rate", list: null },
      { key: "refresh", label: pt ? "Atualizar" : "Refresh", list: null },
      { key: "reset", label: pt ? "Limpar" : "Reset", list: null }
    ];
  },

  getShelves() {
    const pt = usePt();
    const shelves = [];
    if (Array.isArray(this.askItems) && this.askItems.length) {
      shelves.push({
        id: "scout_ask",
        title: this.askPromptLabel
          ? pt
            ? `Scout IA: "${this.askPromptLabel}"`
            : `Scout AI: "${this.askPromptLabel}"`
          : pt
            ? "Respostas do Scout IA"
            : "Scout AI Picks",
        items: this.askItems
      });
    }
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
      hero?.imdbRating ? `<span class="scout-meta-pill is-rating">★ ${escapeHtml(hero.imdbRating)}</span>` : "",
      hero?.scoutReason ? `<span class="scout-reason-pill">${escapeHtml(hero.scoutReason)}</span>` : ""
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
                const rating = ScoutTasteStore.getRating(item);
                const ratingBadge =
                  rating === "love"
                    ? `<span class="scout-rating-badge is-love" aria-label="Loved">♥</span>`
                    : rating === "like"
                      ? `<span class="scout-rating-badge is-like" aria-label="Liked">👍</span>`
                      : "";
                return `
                  <article class="scout-card focusable${focused ? " focused" : ""}" data-scout-action="openItem" data-item-id="${escapeHtml(item.id)}" data-item-type="${escapeHtml(item.type)}" data-row="${rowIndex}" data-col="${colIdx}">
                    ${ratingBadge}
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
    const node = this._focusRows[this.focusRow]?.[this.focusCol];
    if (node && !this.filterDialog) {
      focusWithoutAutoScroll(node);
    }
    if (this.focusRow === 0) {
      if (content) content.scrollTop = 0;
      return;
    }
    if (!node) return;
    const rowEl = node.closest?.(".scout-shelf-row");
    if (rowEl && typeof node.offsetLeft === "number") {
      const targetLeft = node.offsetLeft - Math.max(0, (rowEl.clientWidth - node.offsetWidth) / 2);
      rowEl.scrollLeft = Math.max(0, targetLeft);
    }
    const shelfEl = node.closest?.(".scout-shelf");
    if (content && shelfEl && typeof shelfEl.offsetTop === "number") {
      const top = shelfEl.offsetTop;
      const bottom = top + shelfEl.offsetHeight;
      if (top < content.scrollTop + 40) {
        content.scrollTop = Math.max(0, top - 40);
      } else if (bottom > content.scrollTop + content.clientHeight - 40) {
        content.scrollTop = Math.max(0, bottom - content.clientHeight + 40);
      }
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

  shouldIgnoreDuplicateActivate(key) {
    const now = Date.now();
    if (this._lastActivate && this._lastActivate.key === key && now - this._lastActivate.at < ACTIVATE_DEBOUNCE_MS) {
      return true;
    }
    this._lastActivate = { key, at: now };
    return false;
  },

  openFilterPicker(key) {
    const chip = this.getFilterChips().find((entry) => entry.key === key);
    if (!chip?.list?.length) {
      return;
    }
    if (this.filterDialog) {
      this.filterDialog.destroy?.();
      this.filterDialog = null;
    }
    const pt = usePt();
    const titleMeta = FILTER_DIALOG_TITLES[key];
    const title = titleMeta ? (pt ? titleMeta.pt : titleMeta.en) : chip.label;
    const currentValue = this.filters[key];
    const initialFocusIndex = Math.max(
      0,
      chip.list.findIndex((entry) => entry.id === currentValue)
    );

    const closeDialog = () => {
      const dialog = this.filterDialog;
      this.filterDialog = null;
      dialog?.destroy?.();
      const target = this._focusRows[this.focusRow]?.[this.focusCol];
      if (target) {
        focusWithoutAutoScroll(target);
      }
    };

    const dialog = new NuvioDialog({
      title,
      widthVw: 37.5,
      initialFocusIndex,
      suppressEnterUntilKeyUp: true,
      buttons: chip.list.map((entry) => ({
        label: `${entry.id === currentValue ? "✓ " : ""}${scoutLabel(entry, pt)}`,
        key: String(entry.id),
        onAction: () => {
          const changed = this.filters[key] !== entry.id;
          this.filters[key] = entry.id;
          closeDialog();
          if (changed) {
            void this.reloadDiscoverOnly();
          }
        }
      })),
      onDismiss: () => {
        closeDialog();
      }
    });
    this.filterDialog = dialog;
    dialog.mount(document.body);
  },

  openRateDialog() {
    const item = this.focusedItem;
    if (!item?.id) return;
    if (this.filterDialog) {
      this.filterDialog.destroy?.();
      this.filterDialog = null;
    }
    const pt = usePt();
    const currentRating = ScoutTasteStore.getRating(item);
    const inMix =
      item.type === "series" &&
      ScoutTasteStore.getMixShows().some((s) => s.id === item.id);
    const closeDialog = () => {
      const dialog = this.filterDialog;
      this.filterDialog = null;
      dialog?.destroy?.();
      const target = this._focusRows[this.focusRow]?.[this.focusCol];
      if (target) focusWithoutAutoScroll(target);
    };
    const buttons = [
      {
        label: `${currentRating === "love" ? "✓ " : ""}${pt ? "♥ Amei" : "♥ Love it"}`,
        key: "love",
        onAction: () => {
          ScoutTasteStore.setRating(item, "love");
          clearDailyScoutPicksCache();
          closeDialog();
          this.render();
        }
      },
      {
        label: `${currentRating === "like" ? "✓ " : ""}${pt ? "👍 Gostei" : "👍 Like it"}`,
        key: "like",
        onAction: () => {
          ScoutTasteStore.setRating(item, "like");
          clearDailyScoutPicksCache();
          closeDialog();
          this.render();
        }
      },
      {
        label: `${currentRating === "dislike" ? "✓ " : ""}${pt ? "✕ Não é pra mim" : "✕ Not for me"}`,
        key: "dislike",
        onAction: () => {
          ScoutTasteStore.setRating(item, "dislike");
          clearDailyScoutPicksCache();
          this.discoverItems = this.discoverItems.filter((x) => x.id !== item.id);
          this.askItems = this.askItems.filter((x) => x.id !== item.id);
          closeDialog();
          this.render();
        }
      }
    ];
    if (item.type === "series") {
      buttons.push({
        label: inMix
          ? pt
            ? "− Remover do Mix"
            : "− Remove from Mix"
          : pt
            ? "+ Adicionar ao Mix"
            : "+ Add to Mix",
        key: "toggleMix",
        onAction: () => {
          ScoutTasteStore.toggleMixShow(item);
          closeDialog();
        }
      });
    }
    if (currentRating) {
      buttons.push({
        label: pt ? "Limpar avaliação" : "Clear rating",
        key: "clear",
        onAction: () => {
          ScoutTasteStore.removeRating(item);
          closeDialog();
          this.render();
        }
      });
    }
    const dialog = new NuvioDialog({
      title: item.name || (pt ? "Avaliar" : "Rate"),
      widthVw: 38,
      suppressEnterUntilKeyUp: true,
      buttons,
      onDismiss: closeDialog
    });
    this.filterDialog = dialog;
    dialog.mount(document.body);
  },

  openAskAiDialog() {
    const pt = usePt();
    const aiConfig = ScoutTasteStore.getAiConfig();
    if (this.filterDialog) {
      this.filterDialog.destroy?.();
      this.filterDialog = null;
    }
    const closeDialog = () => {
      const dialog = this.filterDialog;
      this.filterDialog = null;
      dialog?.destroy?.();
      const target = this._focusRows[this.focusRow]?.[this.focusCol];
      if (target) focusWithoutAutoScroll(target);
    };
    const runPrompt = async (promptText) => {
      closeDialog();
      const trimmed = String(promptText || "").trim();
      if (!trimmed) return;
      this.loading = true;
      this.error = "";
      this.askPromptLabel = trimmed;
      this.render();
      try {
        const items = await askScoutAi(trimmed, {
          aiConfig,
          language: pt ? "pt-BR" : "en-US",
          signal: this.abortController?.signal || null
        });
        this.askItems = items;
        if (items.length) {
          this.focusedItem = items[0];
          this.focusRow = 1;
          this.focusCol = 0;
        } else {
          this.error = pt
            ? "A IA não retornou títulos válidos no TMDB."
            : "AI did not return valid TMDB titles.";
        }
      } catch (err) {
        this.error = String(err?.message || (pt ? "Erro ao consultar IA." : "Failed to query AI."));
      } finally {
        this.loading = false;
        this.render();
      }
    };
    if (!aiConfig.apiKey) {
      const dialog = new NuvioDialog({
        title: pt ? "Scout IA — Chave necessária" : "Scout AI — Key required",
        widthVw: 42,
        suppressEnterUntilKeyUp: true,
        buttons: [
          {
            label: pt ? "Abrir Configurações → Nuvio Arc" : "Open Settings → Nuvio Arc",
            key: "settings",
            onAction: () => {
              closeDialog();
              Router.navigate("settings");
            }
          },
          { label: pt ? "Fechar" : "Close", key: "close", onAction: closeDialog }
        ],
        onDismiss: closeDialog
      });
      this.filterDialog = dialog;
      dialog.mount(document.body);
      return;
    }
    const presets = pt
      ? [
          "Filmes tipo Inception mas mais curtos",
          "Suspense psicológico dos anos 2000",
          "Comédias leves para ver em família",
          "Ficção científica inteligente pouco conhecida"
        ]
      : [
          "Films like Inception but shorter",
          "2000s psychological thrillers",
          "Light comedies for family night",
          "Underrated smart sci-fi movies"
        ];
    const dialog = new NuvioDialog({
      title: pt ? "Perguntar ao Scout IA" : "Ask Scout AI",
      widthVw: 44,
      suppressEnterUntilKeyUp: true,
      buttons: [
        ...presets.map((p, idx) => ({
          label: p,
          key: `preset_${idx}`,
          onAction: () => void runPrompt(p)
        })),
        {
          label: pt ? "Digitar pedido personalizado..." : "Type custom prompt...",
          key: "custom",
          onAction: () => {
            const custom = globalThis.prompt?.(
              pt ? "O que você quer assistir?" : "What are you in the mood for?"
            );
            if (custom) void runPrompt(custom);
            else closeDialog();
          }
        }
      ],
      onDismiss: closeDialog
    });
    this.filterDialog = dialog;
    dialog.mount(document.body);
  },

  openMixDialog() {
    const pt = usePt();
    const mixShows = ScoutTasteStore.getMixShows();
    if (this.filterDialog) {
      this.filterDialog.destroy?.();
      this.filterDialog = null;
    }
    const closeDialog = () => {
      const dialog = this.filterDialog;
      this.filterDialog = null;
      dialog?.destroy?.();
      const target = this._focusRows[this.focusRow]?.[this.focusCol];
      if (target) focusWithoutAutoScroll(target);
    };
    const launchMix = async (unwatchedOnly) => {
      closeDialog();
      this.loading = true;
      this.error = "";
      this.render();
      try {
        const pick = await pickRandomMixEpisode(mixShows, {
          unwatchedOnly,
          signal: this.abortController?.signal || null
        });
        if (!pick) {
          this.error = pt
            ? "Nenhum episódio disponível no Mix. Adicione séries pelo botão Avaliar."
            : "No episodes found in Mix. Add series using the Rate button.";
        } else {
          Router.navigate("stream", {
            itemId: pick.show.id,
            itemType: "series",
            tmdbId: pick.show.tmdbId,
            itemTitle: pick.show.name,
            season: pick.season,
            episode: pick.episode,
            episodeTitle: pick.episodeTitle
          });
          return;
        }
      } catch (err) {
        this.error = String(err?.message || "Scout Mix error.");
      } finally {
        this.loading = false;
        this.render();
      }
    };
    const buttons = [];
    if (mixShows.length) {
      buttons.push({
        label: pt
          ? `▶ Episódio aleatório não assistido (${mixShows.length} séries)`
          : `▶ Random unwatched episode (${mixShows.length} shows)`,
        key: "playUnwatched",
        onAction: () => void launchMix(true)
      });
      buttons.push({
        label: pt ? "▶ Qualquer episódio aleatório" : "▶ Any random episode",
        key: "playAny",
        onAction: () => void launchMix(false)
      });
    }
    if (this.focusedItem?.type === "series") {
      const exists = mixShows.some((s) => s.id === this.focusedItem.id);
      buttons.push({
        label: exists
          ? pt
            ? `− Remover "${this.focusedItem.name}"`
            : `− Remove "${this.focusedItem.name}"`
          : pt
            ? `+ Adicionar "${this.focusedItem.name}"`
            : `+ Add "${this.focusedItem.name}"`,
        key: "toggleFocused",
        onAction: () => {
          ScoutTasteStore.toggleMixShow(this.focusedItem);
          closeDialog();
        }
      });
    }
    if (!buttons.length) {
      buttons.push({
        label: pt ? "Foque em uma série para adicionar ao Mix" : "Focus a series to add it to Mix",
        key: "empty",
        onAction: closeDialog
      });
    }
    const dialog = new NuvioDialog({
      title: pt ? "Scout Mix (Aleatório)" : "Scout Mix (Shuffle)",
      widthVw: 42,
      suppressEnterUntilKeyUp: true,
      buttons,
      onDismiss: closeDialog
    });
    this.filterDialog = dialog;
    dialog.mount(document.body);
  },

  onPointerActivate(target) {
    if (!target || !this.container?.contains(target)) {
      return false;
    }
    const node = target.closest?.("[data-scout-action]");
    if (!node || !this.container.contains(node)) {
      return false;
    }
    this.activateNode(node);
    return true;
  },

  activateNode(node) {
    const action = String(node?.dataset?.scoutAction || "");
    const key = String(node?.dataset?.filterKey || node?.dataset?.itemId || action);
    if (this.shouldIgnoreDuplicateActivate(`${action}:${key}`)) {
      return;
    }
    if (action === "cycleFilter") {
      const filterKey = String(node.dataset.filterKey || "");
      if (filterKey === "refresh") {
        clearDailyScoutPicksCache();
        void this.loadData({ forceDaily: true });
      } else if (filterKey === "reset") {
        this.filters = { ...DEFAULT_SCOUT_FILTERS };
        this.askItems = [];
        this.askPromptLabel = "";
        void this.reloadDiscoverOnly();
      } else if (filterKey === "askAi") {
        this.openAskAiDialog();
      } else if (filterKey === "mix") {
        this.openMixDialog();
      } else if (filterKey === "rate") {
        this.openRateDialog();
      } else {
        this.openFilterPicker(filterKey);
      }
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
      if (this.filterDialog) {
        const dialog = this.filterDialog;
        this.filterDialog = null;
        dialog?.destroy?.();
        return;
      }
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
      event?.stopPropagation?.();
      const focusedNode = this._focusRows[this.focusRow]?.[this.focusCol];
      if (focusedNode) this.activateNode(focusedNode);
    }
  },

  cleanup() {
    if (this.filterDialog) {
      this.filterDialog.destroy?.();
      this.filterDialog = null;
    }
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
