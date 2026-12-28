import { saveReusableStreamLink } from "../../../core/streams/streamLinkReuse.js";
import { hasClearKeys } from "../../../core/streams/clearKeys.js";
import { streamProviderHeader } from "../../../core/streams/streamOrdering.js";
import * as internals from "./streamScreen.js";

export function createStreamScreenMethods08() {
  const {
    ScreenUtils,
    contentTextDirection,
    getCachedAddonLogoDisplayUrl,
    hasFailedAddonLogo,
    requestAddonLogo,
    resolveStreamLogo,
    Environment,
    WebOsLunaService,
    renderLoadingIndicator,
    t,
    isPerformanceConstrainedRuntime,
    escapeHtml,
    buildWebOsDlnaProtocolInfo,
    normalizeExternalLaunchFileName,
    getStreamHeadline,
    getStreamDescriptionLines,
    renderStreamBadges,
    hasStreamBadges,
    resolveStreamBadgePlacement
  } = internals;

  return {
    buildWebOsNativePlayerLaunchParameters(stream = {}) {
      const appId = String(this.webOsNativePlayerAppId || "").trim();
      const launchUrl = this.getWebOsNativeLaunchUrl(stream);
      if (!appId || !launchUrl) {
        return null;
      }
      const filename = normalizeExternalLaunchFileName(
        stream?.behaviorHints?.filename ||
          stream?.raw?.behaviorHints?.filename ||
          stream?.title ||
          stream?.name ||
          this.params?.itemTitle ||
          this.params?.playerTitle
      );
      const mimeType = this.resolveStreamMimeType(stream, launchUrl);
      return {
        id: appId,
        params: {
          payload: [
            {
              fullPath: launchUrl,
              artist: "",
              subtitle: "",
              dlnaInfo: {
                flagVal: 4096,
                cleartextSize: "-1",
                contentLength: "-1",
                opVal: 1,
                protocolInfo: buildWebOsDlnaProtocolInfo(mimeType),
                duration: 0
              },
              mediaType: "VIDEO",
              thumbnail: "",
              deviceType: "DMR",
              album: "",
              fileName: filename,
              lastPlayPosition: -1
            }
          ]
        }
      };
    },
    async openStreamInNativePlayer(streamId) {
      if (!Environment.isWebOS() || !this.webOsNativePlayerAppId || !WebOsLunaService.isAvailable()) {
        return;
      }
      const selectedStream = this.getFilteredStreams?.().find((stream) => stream.id === streamId) || this.getCurrentStreamCandidate?.();
      if (hasClearKeys(selectedStream?.behaviorHints?.clearKeys || selectedStream?.raw?.behaviorHints?.clearKeys)) {
        // The external LG player cannot be handed the ClearKey pairs.
        return;
      }
      if (this.nativePlayerPendingStreamId) {
        return;
      }
      const selected =
        this.getFilteredStreams().find((stream) => stream.id === streamId) || this.streams.find((stream) => stream.id === streamId) || null;
      if (!selected) {
        return;
      }

      const linkContext = { params: { ...this.params }, streamLinkCacheProfileId: this.streamLinkCacheProfileId };
      this.nativePlayerPendingStreamId = streamId;
      this.requestRender({ delayMs: 0 });
      try {
        const result = await this.resolveStreamForNativePlayer(selected);
        if (result?.status !== "success" || !result.stream) {
          this.showStreamToast(t("player_external_launch_unavailable", {}, "This stream cannot be opened in Native Player"));
          return;
        }

        this.replaceStreamInList(streamId, result.stream);
        const launchParameters = this.buildWebOsNativePlayerLaunchParameters(result.stream);
        if (!launchParameters) {
          this.requestRender({ delayMs: 0 });
          this.showStreamToast(t("player_external_launch_unavailable", {}, "This stream cannot be opened in Native Player"));
          return;
        }

        await WebOsLunaService.request("luna://com.webos.applicationManager", {
          method: "launch",
          parameters: launchParameters
        });
        saveReusableStreamLink(linkContext, result.stream, {
          url: this.getWebOsNativeLaunchUrl(result.stream),
          headers: this.getStreamRequestHeaders(result.stream)
        });
        this.showStreamToast(t("player_external_launching_media_player", {}, "Opening Native Player"));
      } catch (error) {
        console.warn("Failed to open stream in native player", { streamId, error });
        this.showStreamToast(t("player_external_launch_failed", {}, "Could not open Native Player"));
      } finally {
        this.nativePlayerPendingStreamId = "";
        this.requestRender({ delayMs: 0 });
      }
    },
    buildSourceChipMarkup() {
      const arcRules = internals.ArcStreamRulesStore.snapshot();
      const stats = this._filteredStreamsCache?.arcStats || this._lastArcStats || null;
      const styleLabel = internals.ARC_STYLE_LABELS[arcRules.style] || arcRules.style;
      const sortLabel = internals.ARC_SORT_LABELS[arcRules.listSort] || arcRules.listSort;
      const speedLabel = arcRules.speedLimitMbps > 0 ? `≤${arcRules.speedLimitMbps}M` : "Speed: Off";
      const atmosLabel = arcRules.requireAtmos
        ? stats
          ? `Atmos: On (${stats.shown})`
          : "Atmos: On"
        : "Atmos";
      const hdrLabel = arcRules.requireHdr
        ? stats
          ? `HDR: On (${stats.shown})`
          : "HDR: On"
        : "HDR/DV";
      const ptLabel = arcRules.requirePortuguese
        ? stats
          ? `PT-BR: On (${stats.shown})`
          : "PT-BR: On"
        : "PT-BR";
      const cachedLabel = arcRules.requireCached
        ? stats
          ? `Cached: On (${stats.shown})`
          : "Cached: On"
        : "Cached";
      const lqLabel = arcRules.hideLowQualityGroups
        ? stats &&
          !arcRules.requireAtmos &&
          !arcRules.requireHdr &&
          !arcRules.requirePortuguese &&
          !arcRules.requireCached &&
          stats.hiddenCount > 0
          ? `LQ: On (-${stats.hiddenCount})`
          : "LQ: On"
        : "LQ: Off";
      const hasArcFilterActive =
        arcRules.style !== "CUSTOM" ||
        arcRules.listSort !== "SOURCE_ORDER" ||
        arcRules.speedLimitMbps > 0 ||
        Boolean(arcRules.requireAtmos) ||
        Boolean(arcRules.requireHdr) ||
        Boolean(arcRules.requirePortuguese) ||
        Boolean(arcRules.requireCached) ||
        Boolean(arcRules.hideLowQualityGroups);
      const arcChips = [
        `<button class="stream-route-chip stream-route-arc-chip focusable${arcRules.style !== "CUSTOM" ? " is-active" : ""}" data-action="arcCycleStyle" aria-label="Viewing style">${escapeHtml(styleLabel)}</button>`,
        `<button class="stream-route-chip stream-route-arc-chip focusable${arcRules.listSort !== "SOURCE_ORDER" ? " is-active" : ""}" data-action="arcCycleSort" aria-label="Sort order">${escapeHtml(sortLabel)}</button>`,
        `<button class="stream-route-chip stream-route-arc-chip focusable${arcRules.speedLimitMbps > 0 ? " is-active" : ""}" data-action="arcCycleSpeed" aria-label="Internet speed limit">${escapeHtml(speedLabel)}</button>`,
        `<button class="stream-route-chip stream-route-arc-chip focusable${arcRules.requireAtmos ? " is-active" : ""}" data-action="arcToggleAtmos" aria-label="Filter Dolby Atmos audio">${escapeHtml(atmosLabel)}</button>`,
        `<button class="stream-route-chip stream-route-arc-chip focusable${arcRules.requireHdr ? " is-active" : ""}" data-action="arcToggleHdr" aria-label="Filter HDR or Dolby Vision">${escapeHtml(hdrLabel)}</button>`,
        `<button class="stream-route-chip stream-route-arc-chip focusable${arcRules.requirePortuguese ? " is-active" : ""}" data-action="arcTogglePortuguese" aria-label="Filter Portuguese audio">${escapeHtml(ptLabel)}</button>`,
        `<button class="stream-route-chip stream-route-arc-chip focusable${arcRules.requireCached ? " is-active" : ""}" data-action="arcToggleCached" aria-label="Filter cached instant streams">${escapeHtml(cachedLabel)}</button>`,
        `<button class="stream-route-chip stream-route-arc-chip focusable${arcRules.hideLowQualityGroups ? " is-active" : ""}" data-action="arcToggleLq" aria-label="Filter low quality groups">${escapeHtml(lqLabel)}</button>`,
        ...(hasArcFilterActive
          ? [
              `<button class="stream-route-chip stream-route-arc-chip focusable" data-action="arcResetFilters" aria-label="Reset Arc filters">${escapeHtml(t("action_reset", {}, "Reset"))}</button>`
            ]
          : [])
      ];
      return [
        `<button class="stream-route-chip focusable" data-action="refreshStreams" aria-label="${escapeHtml(t("cd_refresh", {}, "Refresh"))}"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.93 9h-2.02A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z"/></svg></button>`,
        this.renderChip("all", this.addonFilter === "all", "success"),
        ...this.getOrderedFilterNames().map((name) => {
          const chip = this.sourceChips.find((entry) => entry.name === name) || {
            name,
            status: "success"
          };
          return this.renderChip(name, this.addonFilter === name, chip.status);
        }),
        ...arcChips
      ].join("");
    },
    refreshSourceChipsOnly() {
      const selectedFilter = String(this.addonFilter || "all");
      const availableFilters = this.getOrderedFilterNames();
      let filterReset = false;
      if (selectedFilter !== "all" && !availableFilters.includes(selectedFilter)) {
        // An error chip can disappear after the user selected it. Do not leave
        // the state pointing at a filter that no longer has a chip or rows.
        this.addonFilter = "all";
        this.listScrollTop = 0;
        const allStreams = this.getFilteredStreams("all");
        this.focusState = allStreams.length ? { zone: "card", row: 0, action: "play" } : { zone: "filter", index: 1 };
        this.streamVirtualFocusReset = true;
        this.streamVirtualPreferredIndex = allStreams.length ? 0 : null;
        filterReset = true;
      }
      const track = this.container?.querySelector?.(".stream-route-chip-track");
      if (!track) {
        return false;
      }
      const markup = this.buildSourceChipMarkup();
      const markupChanged = track.innerHTML !== markup;
      if (markupChanged) {
        track.innerHTML = markup;
        this.renderedMarkup = null;
        this._filteredStreamsCache = null;
        this.streamFocusDomCache = null;
        // New chip nodes need the same indexes assigned during a full render for
        // generic focus helpers; StreamScreen's own focus state is then reapplied.
        ScreenUtils.indexFocusables(this.container, ".focusable:not([hidden])");
        if (this.focusState?.zone === "filter") {
          this.applyFocus();
        }
      }
      if (filterReset || !this.renderedStreamListStable || this.renderedStreamListStreams !== this.streams) {
        this.renderedMarkup = null;
        return false;
      }
      const allStreams = this.getFilteredStreams("all");
      const filtered = this.getFilteredStreams();
      if (!this.applyAddonFilterDomState(filtered, allStreams)) {
        this.renderedMarkup = null;
        return false;
      }
      this.renderedStreamListSourceChips = this.sourceChips;
      return true;
    },
    renderChip(name, selected, status) {
      const chipStatus = String(status || "success");
      const classes = ["stream-route-chip", "focusable", selected ? "selected" : "", chipStatus !== "success" ? chipStatus : ""]
        .filter(Boolean)
        .join(" ");
      const spinner = chipStatus === "loading" ? renderLoadingIndicator({ className: "stream-route-chip-spinner" }) : "";
      const health = name !== "all" ? internals.AddonHealthStore?.get?.(name) : null;
      const healthDot = health
        ? `<span class="arc-health-dot is-${escapeHtml(health.status)}" title="${escapeHtml(`${health.status.toUpperCase()} • ${health.lastLatencyMs}ms`)}" aria-hidden="true"></span>`
        : "";
      const healthAria = health ? ` (${health.status}, ${health.lastLatencyMs}ms)` : "";
      return `
          <button class="${classes}" data-action="setFilter" data-addon="${escapeHtml(name)}" aria-selected="${selected ? "true" : "false"}" aria-label="${escapeHtml((name === "all" ? t("common.all", {}, "All") : name) + healthAria)}">
            ${spinner}
            ${healthDot}
            <span dir="${contentTextDirection(name === "all" ? t("common.all", {}, "All") : name)}">${escapeHtml(name === "all" ? t("common.all", {}, "All") : name)}</span>
          </button>
        `;
    },
    renderStreamCard(
      stream,
      index,
      streamBadgesEnabled = true,
      badgeSettings = null,
      { streamKey = index, virtualized = false, virtualRowGap = null, virtualLast = false, previousStream = null } = {}
    ) {
      const headline = getStreamHeadline(stream);
      const providerHeader = streamProviderHeader(stream, previousStream);
      const partyShared = Boolean(stream.partyShared);
      const partySource = !partyShared && Boolean(this.isPartySourceStream?.(stream));
      const lazyBadges = isPerformanceConstrainedRuntime() && hasStreamBadges(stream, streamBadgesEnabled, badgeSettings);
      const badges = lazyBadges
        ? `<div class="stream-route-card-badges stream-route-card-badges-lazy" data-lazy-stream-badges data-stream-badge-row="${index}" data-badges-hydrated="false" aria-label="${escapeHtml(t("settings_stream_badges_section", {}, "Fusion Style"))}"></div>`
        : renderStreamBadges(stream, streamBadgesEnabled, badgeSettings);
      const showAddonLogo = badgeSettings?.showAddonLogo === true;
      const badgePlacement = resolveStreamBadgePlacement(badgeSettings);
      const topBadges = badgePlacement === "TOP" ? badges : "";
      const bottomBadges = badgePlacement === "BOTTOM" ? badges : "";
      // Filename punctuation needs wrap opportunities to avoid an icon-only first line.
      const descriptionLines = getStreamDescriptionLines(stream);
      let addonIdentity = "";
      if (showAddonLogo) {
        const addonLogoUrl = resolveStreamLogo(stream, this.addonLogoLookup);
        const cachedAddonLogoUrl = getCachedAddonLogoDisplayUrl(addonLogoUrl);
        let displayAddonLogoUrl = cachedAddonLogoUrl || "";
        if (addonLogoUrl && !displayAddonLogoUrl && !hasFailedAddonLogo(addonLogoUrl)) {
          requestAddonLogo(addonLogoUrl, () => this.requestRender({ delayMs: 160 }));
          if (Environment.isWebOS()) {
            displayAddonLogoUrl = getCachedAddonLogoDisplayUrl(addonLogoUrl);
          }
        }
        const addonBadge = displayAddonLogoUrl
          ? `<div class="stream-route-addon-badge"><img src="${escapeHtml(displayAddonLogoUrl)}" alt="" data-addon-logo="${escapeHtml(addonLogoUrl)}" decoding="async" loading="lazy" referrerpolicy="no-referrer" /></div>`
          : "";
        addonIdentity = `
              <div class="stream-route-card-side">
                ${addonBadge}
                <div class="stream-route-addon-name" dir="${contentTextDirection(stream.addonName || "Addon")}">${escapeHtml(stream.addonName || "Addon")}</div>
              </div>`;
      }

      const virtualRowStyle =
        virtualized && Number.isFinite(Number(virtualRowGap))
          ? ` style="margin-bottom:${virtualLast ? 0 : Math.max(0, Number(virtualRowGap))}px"`
          : "";
      const arcReasons = Array.isArray(stream.arcReasons) && stream.arcReasons.length
        ? `<div class="stream-route-arc-reasons">${stream.arcReasons
            .map((reason) => {
              const cls =
                reason.kind === "MAY_BUFFER"
                  ? " is-warn"
                  : reason.kind === "TRUSTED_GROUP" || reason.kind === "FITS_SPEED" || reason.kind === "ATMOS" || reason.kind === "HDR" || reason.kind === "PT_BR" || reason.kind === "CACHED"
                    ? " is-good"
                    : " is-muted";
              return `<span class="stream-route-arc-reason${cls}">${escapeHtml(reason.label)}</span>`;
            })
            .join("")}</div>`
        : "";
      return `
          <div class="stream-route-card-row${partyShared ? " is-party-shared" : ""}" data-stream-key="${escapeHtml(String(streamKey))}" data-stream-row="${index}"${virtualRowStyle}>
            ${providerHeader ? `<div class="stream-route-provider-label" dir="${contentTextDirection(providerHeader)}">${escapeHtml(providerHeader)}</div>` : ""}
            ${partyShared ? `<div class="stream-route-party-label">${escapeHtml(t("party_shared_by", [stream.partyHostName || ""], "Shared by %1$s"))}</div>` : ""}
            <article class="stream-route-card stream-route-card-action focusable${partyShared ? " is-party-marked" : ""}${this.isCardActionFocused(index, "play") ? " focused" : ""}"
                     data-action="playStream"
                     data-card-action="play"
                     data-stream-id="${escapeHtml(stream.id)}"
                     data-stream-row="${index}">
              <div class="stream-route-card-copy">
                ${topBadges || ""}
                <div class="stream-route-card-heading" dir="${contentTextDirection(headline)}">${escapeHtml(headline)}</div>
                ${arcReasons}
                ${partySource ? `<div class="stream-route-party-source" dir="auto">${escapeHtml(t("party_source", {}, "Party's source"))}</div>` : ""}
                ${descriptionLines.map((line, lineIndex) => `<div class="stream-route-card-line${lineIndex > 0 ? " secondary" : ""}" dir="${contentTextDirection(line)}">${escapeHtml(line).replace(/([._-])(?=\S)/g, "$1<wbr>")}</div>`).join("")}
                ${bottomBadges || ""}
              </div>
              ${addonIdentity}
            </article>
          </div>
        `;
    },
    renderLoadingCards(count = 3) {
      return `
          <div class="stream-route-card-row">
            <div class="stream-route-card skeleton">
              <div class="stream-route-card-copy">
                <div class="stream-route-skeleton-line"></div>
                <div class="stream-route-skeleton-line"></div>
                <div class="stream-route-skeleton-line"></div>
                <div class="stream-route-skeleton-line"></div>
              </div>
            </div>
          </div>
        `.repeat(count);
    },
    renderStableStreamLoadingRow() {
      return `
          <div class="stream-route-card-row" data-stream-loading-row hidden style="display:none">
            <div class="stream-route-card skeleton">
              <div class="stream-route-card-copy">
                <div class="stream-route-skeleton-line"></div>
                <div class="stream-route-skeleton-line"></div>
                <div class="stream-route-skeleton-line"></div>
                <div class="stream-route-skeleton-line"></div>
              </div>
            </div>
          </div>
        `;
    },
    renderStableStreamEmptyState() {
      return `<div class="stream-route-empty" data-stream-empty hidden style="display:none"><p>${escapeHtml(t("sources_no_streams", {}, "No streams found"))}</p><p>${escapeHtml(t("stream_no_streams_hint"))}</p></div>`;
    }
  };
}
