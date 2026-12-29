var YouTubeMusicProvider = {
  id: "youtube-music",
  name: "YouTube Music",

  filterParams: {
    track: "EgWKAQIIAWoMEAMQBBAJEAoQBRAV",
    album: "EgWKAQIYAWoMEAMQBBAJEAoQBRAV",
    artist: "EgWKAQIgAWoMEAMQBBAJEAoQBRAV",
    playlist: "EgeKAQQoAEABagwQAxAEEAkQChAFEBU="
  },

  extractRunsText: function (column) {
    var renderer = column && column.musicResponsiveListItemFlexColumnRenderer;
    var runs = renderer && renderer.text && renderer.text.runs;
    if (!Array.isArray(runs)) return "";
    return runs.map(function (r) { return r && r.text ? r.text : ""; }).join("").trim();
  },

  bestThumbnail: function (renderer) {
    var thumbs = renderer && renderer.thumbnail && renderer.thumbnail.musicThumbnailRenderer &&
      renderer.thumbnail.musicThumbnailRenderer.thumbnail &&
      renderer.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;
    if (!Array.isArray(thumbs) || !thumbs.length) return "";
    return String(thumbs[thumbs.length - 1].url || "");
  },

  search: function (query, filter, limit) {
    var cleanQuery = String(query || "").trim();
    var kind = this.filterParams[filter] ? filter : "track";
    if (!cleanQuery) return [];

    var payload = {
      context: {
        client: {
          clientName: "WEB_REMIX",
          clientVersion: "1.20241201.01.00",
          hl: "en",
          gl: "US"
        }
      },
      query: cleanQuery,
      params: this.filterParams[kind]
    };

    var res = postJson(
      "https://music.youtube.com/youtubei/v1/search?prettyPrint=false",
      payload,
      {
        "User-Agent": "Mozilla/5.0",
        "Origin": "https://music.youtube.com"
      }
    );

    if (!res.success || !res.data || !res.data.contents) {
      return [];
    }

    var tabs = res.data.contents.tabbedSearchResultsRenderer &&
      res.data.contents.tabbedSearchResultsRenderer.tabs;
    var sections = Array.isArray(tabs) && tabs[0] && tabs[0].tabRenderer &&
      tabs[0].tabRenderer.content && tabs[0].tabRenderer.content.sectionListRenderer &&
      tabs[0].tabRenderer.content.sectionListRenderer.contents;

    if (!Array.isArray(sections)) {
      return [];
    }

    var results = [];
    var maxItems = Number(limit) || 20;

    for (var s = 0; s < sections.length; s++) {
      var shelf = sections[s] && sections[s].musicShelfRenderer;
      var items = shelf && shelf.contents;
      if (!Array.isArray(items)) continue;

      for (var i = 0; i < items.length; i++) {
        if (results.length >= maxItems) break;
        var item = items[i] && items[i].musicResponsiveListItemRenderer;
        if (!item) continue;

        var cols = Array.isArray(item.flexColumns) ? item.flexColumns : [];
        var title = this.extractRunsText(cols[0]);
        var subtitle = this.extractRunsText(cols[1]);
        var parts = subtitle ? subtitle.split("•").map(function (p) { return p.trim(); }).filter(Boolean) : [];
        var cover = this.bestThumbnail(item);
        var videoId = item.playlistItemData && item.playlistItemData.videoId ? String(item.playlistItemData.videoId) : "";
        var browseId = item.navigationEndpoint && item.navigationEndpoint.browseEndpoint &&
          item.navigationEndpoint.browseEndpoint.browseId ? String(item.navigationEndpoint.browseEndpoint.browseId) : "";

        var normalized = null;
        if (kind === "track" && videoId && title) {
          var durText = parts.length ? parts[parts.length - 1] : "";
          var durationMs = parseDurationToMs(durText);
          var artist = parts[0] || "";
          var album = parts.length >= 3 ? parts[1] : (durationMs === 0 && parts[1] ? parts[1] : "");
          normalized = normalizeTrack({
            id: videoId,
            name: title,
            artists: artist,
            album_name: album,
            duration_ms: durationMs,
            cover_url: cover,
            external_urls: "https://music.youtube.com/watch?v=" + encodeURIComponent(videoId),
            item_type: "track",
            provider_id: "youtube-music"
          }, "youtube-music");
        } else if (kind === "album" && browseId && title) {
          var albumArtist = parts.length >= 2 ? parts[1] : (parts[0] || "");
          var year = parts.length >= 3 && /^\d{4}$/.test(parts[parts.length - 1]) ? parts[parts.length - 1] : "";
          normalized = normalizeTrack({
            id: browseId,
            name: title,
            artists: albumArtist,
            album_name: title,
            duration_ms: 0,
            release_date: year,
            cover_url: cover,
            external_urls: "https://music.youtube.com/browse/" + encodeURIComponent(browseId),
            item_type: "album",
            provider_id: "youtube-music"
          }, "youtube-music");
        } else if (kind === "artist" && browseId && title) {
          normalized = normalizeTrack({
            id: browseId,
            name: title,
            artists: title,
            album_name: "",
            duration_ms: 0,
            cover_url: cover,
            external_urls: "https://music.youtube.com/channel/" + encodeURIComponent(browseId),
            item_type: "artist",
            provider_id: "youtube-music"
          }, "youtube-music");
        } else if (kind === "playlist" && browseId && title) {
          var owner = parts[0] || "YouTube Music";
          var listId = browseId.indexOf("VL") === 0 ? browseId.slice(2) : browseId;
          normalized = normalizeTrack({
            id: browseId,
            name: title,
            artists: owner,
            album_name: "",
            duration_ms: 0,
            cover_url: cover,
            external_urls: "https://music.youtube.com/playlist?list=" + encodeURIComponent(listId),
            item_type: "playlist",
            provider_id: "youtube-music"
          }, "youtube-music");
        }

        if (normalized && isValidTrack(normalized)) {
          results.push(normalized);
        }
      }
    }

    return results;
  }
};
