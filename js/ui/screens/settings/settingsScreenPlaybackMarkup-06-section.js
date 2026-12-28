import * as internals from "./settingsScreenContext.js";
import { renderPlaybackGroups } from "./settingsScreenPlaybackMarkup-01-general.js";
import { renderPlaybackInterfaceBody } from "./settingsScreenPlaybackMarkup-03-interface.js";
import { renderPlaybackAudioBody } from "./settingsScreenPlaybackMarkup-02-audio.js";
import { renderPlaybackSubtitleBody } from "./settingsScreenPlaybackMarkup-04-subtitles.js";
import { renderPlaybackP2pBody } from "./settingsScreenPlaybackMarkup-05-p2p.js";
import {
  ArcStreamRulesStore,
  ARC_SORT_LABELS,
  ARC_STYLE_LABELS
} from "../../../data/local/arcStreamRulesStore.js";

export function renderPlaybackSectionMarkup(model) {
  const {
    TorrentSettingsStore,
    P2pCacheService,
    TizenCapabilities,
    DeviceLocalPlayerPreferences,
    WebOsPlaybackBuffer,
    SECTION_META,
    t
  } = internals;
  const expanded = this.expandedSections.playback;
  const torrentSettings = model.torrent || TorrentSettingsStore.get();
  const tizenP2pUnsupported = TizenCapabilities.isP2pUnsupported();
  const p2pUnavailableSubtitle = tizenP2pUnsupported
    ? t("settings_p2p_unsupported_subtitle", {}, "Not supported on this TV.")
    : t("settings_p2p_subtitle");
  const groups = renderPlaybackGroups.call(this, model);
  const interfaceBody = renderPlaybackInterfaceBody.call(this, model);
  const audioBody = renderPlaybackAudioBody.call(this, model);
  const subtitleBody = renderPlaybackSubtitleBody.call(this, model);
  const p2pBody = renderPlaybackP2pBody.call(this, model, {
    torrentSettings,
    tizenP2pUnsupported,
    p2pUnavailableSubtitle,
    p2pCacheSupported: P2pCacheService.supportsCacheControls(),
    p2pCacheClearing: Boolean(this.p2pCacheClearing),
    p2pCacheClearedBytes: this.p2pCacheClearedBytes ?? null,
    p2pCacheState: this.p2pCacheState || null
  });
  const bufferSupported = Boolean(WebOsPlaybackBuffer?.isSupported?.());
  const bufferMb = bufferSupported
    ? Number(DeviceLocalPlayerPreferences?.getWebOsPlaybackBufferMb?.() || 0)
    : 0;
  const parallelConnections =
    bufferSupported && DeviceLocalPlayerPreferences.isWebOsParallelConnectionsEnabled();
  const bufferBody = bufferSupported
    ? `
          <div class="settings-stack">
            ${this.renderActionRow({
              focusKey: "playback:bufferSize",
              title: t("playback_buffer_target", {}, "Target Buffer Size"),
              subtitle: t(
                "playback_webos_buffer_sub",
                {},
                "RAM read-ahead buffer for direct MKV/MP4 playback on webOS 5 and newer. Pick 64, 128 or 256 MB for high-bitrate files; Auto keeps the TV's default. Memory is checked on the TV and lowered when little is free. Applies from the next video."
              ),
              value: bufferMb ? `${bufferMb} MB` : t("playback_buffer_auto", {}, "Auto")
            })}
            ${this.renderToggleRow({
              focusKey: "playback:parallelConnections",
              title: t("playback_net_parallel", {}, "Parallel Connections"),
              subtitle: t(
                "playback_net_parallel_sub",
                {},
                "Use multiple connections in parallel for fetching streams. Activate when you experience buffering although your download speed is definitely more than sufficient."
              ),
              checked: parallelConnections
            })}
            ${
              parallelConnections
                ? this.renderActionRow({
                    focusKey: "playback:connectionCount",
                    title: t("playback_net_connection_count", {}, "Connection Count"),
                    subtitle: t(
                      "playback_net_connection_count_sub",
                      {},
                      "Number of parallel TCP connections. Higher values increase memory usage and throughput but with diminishing returns."
                    ),
                    value: String(DeviceLocalPlayerPreferences.getWebOsParallelConnectionCount())
                  })
                : ""
            }
          </div>
        `
    : "";
  const arcRules = ArcStreamRulesStore.snapshot();
  const arcBody = `
          <div class="settings-stack">
            ${this.renderActionRow({
              focusKey: "playback:arc:style",
              title: t("arc_viewing_style", {}, "Viewing Style"),
              subtitle: t("arc_viewing_style_sub", {}, "Preset used to rank streams (Home Cinema, 4K Stream, HD 1080p, Data Saver, Quick Start, Anime)."),
              value: ARC_STYLE_LABELS[arcRules.style] || arcRules.style
            })}
            ${this.renderActionRow({
              focusKey: "playback:arc:sort",
              title: t("arc_stream_sort", {}, "Stream Sort"),
              subtitle: t("arc_stream_sort_sub", {}, "How streams are ordered within the list."),
              value: ARC_SORT_LABELS[arcRules.listSort] || arcRules.listSort
            })}
            ${this.renderActionRow({
              focusKey: "playback:arc:speedLimit",
              title: t("arc_speed_limit", {}, "Internet Speed Limit"),
              subtitle: t("arc_speed_limit_sub", {}, "Flags or demotes streams estimated above 60% of your connection speed."),
              value: arcRules.speedLimitMbps > 0 ? `${arcRules.speedLimitMbps} Mbps` : t("common_off", {}, "Off")
            })}
            ${this.renderToggleRow({
              focusKey: "playback:arc:stayWithinSpeed",
              title: t("arc_stay_within_speed", {}, "Stay Within Speed Limit"),
              subtitle: t("arc_stay_within_speed_sub", {}, "Move streams that may buffer below streams that fit your speed."),
              checked: Boolean(arcRules.stayWithinSpeed)
            })}
            ${this.renderToggleRow({
              focusKey: "playback:arc:hideLq",
              title: t("arc_hide_lq", {}, "Hide Low-Quality Groups"),
              subtitle: t("arc_hide_lq_sub", {}, "Filter out TRaSH-excluded and heavily compressed release groups when alternatives exist."),
              checked: Boolean(arcRules.hideLowQualityGroups)
            })}
            ${this.renderToggleRow({
              focusKey: "playback:arc:hideUpscales",
              title: t("arc_hide_upscales", {}, "Hide AI Upscales"),
              subtitle: t("arc_hide_upscales_sub", {}, "Avoid releases labelled as upscaled or AI-enhanced when alternatives exist."),
              checked: Boolean(arcRules.hideUpscales)
            })}
            ${this.renderToggleRow({
              focusKey: "playback:arc:requireAtmos",
              title: t("arc_require_atmos", {}, "Dolby Atmos Only"),
              subtitle: t("arc_require_atmos_sub", {}, "Show only streams with Dolby Atmos audio tracks."),
              checked: Boolean(arcRules.requireAtmos)
            })}
            ${this.renderToggleRow({
              focusKey: "playback:arc:cwPickStream",
              title: t("arc_cw_pick_stream", {}, "Continue Watching: pick stream"),
              subtitle: t("arc_cw_pick_stream_sub", {}, "Always open the stream picker when selecting Continue Watching items."),
              checked: arcRules.continueWatchingAlwaysPickStream !== false
            })}
            ${this.renderActionRow({
              focusKey: "playback:arc:refreshScout",
              title: t("arc_refresh_scout", {}, "Refresh Scout Recommendations"),
              subtitle: t("arc_refresh_scout_sub", {}, "Rebuild Scout's recently watched and daily picks cache on next visit."),
              value: t("cd_refresh", {}, "Refresh")
            })}
          </div>
        `;
  return `
          ${this.renderSectionHeader(SECTION_META.find((item) => item.id === "playback"))}
          <div class="settings-group-card settings-group-card-fill">
            <div class="settings-stack">
              ${this.renderCollapsibleRow({
                focusKey: "playback:toggle:stream",
                leadingIcon: "playlist_play",
                title: t("playback_section_stream_selection"),
                subtitle: t("playback_section_stream_selection_desc"),
                expanded: Boolean(expanded.stream),
                bodyHtml: groups.stream
              })}
              ${this.renderCollapsibleRow({
                focusKey: "playback:toggle:upNext",
                leadingIcon: "skip_next",
                title: t("playback_section_up_next"),
                subtitle: t("playback_section_up_next_desc"),
                expanded: Boolean(expanded.upNext),
                bodyHtml: groups.upNext
              })}
              ${this.renderCollapsibleRow({
                focusKey: "playback:toggle:skip",
                leadingIcon: "fast_forward",
                title: t("playback_section_skip"),
                subtitle: t("playback_section_skip_desc"),
                expanded: Boolean(expanded.skip),
                bodyHtml: groups.skip
              })}
              ${this.renderCollapsibleRow({
                focusKey: "playback:toggle:interface",
                leadingIcon: "tune",
                title: t("settings.playback.groups.interface.title"),
                subtitle: t("settings.playback.groups.interface.subtitle"),
                expanded: Boolean(expanded.interface),
                bodyHtml: interfaceBody
              })}
              ${this.renderCollapsibleRow({
                focusKey: "playback:toggle:audio",
                leadingIcon: "volume_up",
                title: t("settings.playback.groups.audio.title"),
                subtitle: t("settings.playback.groups.audio.subtitle"),
                expanded: Boolean(expanded.audio),
                bodyHtml: audioBody
              })}
              ${this.renderCollapsibleRow({
                focusKey: "playback:toggle:subtitles",
                leadingIcon: "subtitles",
                title: t("settings.playback.groups.subtitles.title"),
                subtitle: t("settings.playback.groups.subtitles.subtitle"),
                expanded: Boolean(expanded.subtitles),
                bodyHtml: subtitleBody
              })}
              ${
                bufferSupported
                  ? this.renderCollapsibleRow({
                      focusKey: "playback:toggle:buffer",
                      leadingIcon: "memory",
                      title: t("playback_section_buffer_network", {}, "Buffer & Network"),
                      subtitle: t("playback_section_buffer_network_desc", {}, "How much content to keep in memory and how to fetch streams."),
                      expanded: Boolean(expanded.buffer),
                      bodyHtml: bufferBody
                    })
                  : ""
              }
              ${this.renderCollapsibleRow({
                focusKey: "playback:toggle:p2p",
                leadingIcon: "share",
                title: t("settings_p2p_title"),
                subtitle: t("settings_p2p_subtitle"),
                expanded: Boolean(expanded.p2p),
                bodyHtml: p2pBody
              })}
              ${this.renderCollapsibleRow({
                focusKey: "playback:toggle:arc",
                leadingIcon: "auto_awesome",
                title: t("arc_settings_title", {}, "Nuvio Arc (Streams & Scout)"),
                subtitle: t("arc_settings_sub", {}, "Viewing styles, speed limit, release-group filters and Scout cache."),
                expanded: Boolean(expanded.arc),
                bodyHtml: arcBody
              })}
            </div>
          </div>
        `;
}
