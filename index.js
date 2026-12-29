function requestJson(url, headers) {
  try {
    var response = http.get(url, headers || {});

    if (!response || response.error ||
        response.statusCode < 200 ||
        response.statusCode >= 300) {
      return {
        success: false,
        status: response ? response.statusCode : 0,
        data: null,
        error: response && response.error
          ? String(response.error)
          : "HTTP request failed"
      };
    }

    var body = typeof response.body === "string"
      ? JSON.parse(response.body)
      : response.body;

    return {
      success: true,
      status: response.statusCode,
      data: body,
      error: null
    };
  } catch (error) {
    return {
      success: false,
      status: 0,
      data: null,
      error: String(error)
    };
  }
}

function postJson(url, payload, headers) {
  try {
    var reqHeaders = Object.assign({ "Content-Type": "application/json" }, headers || {});
    var bodyStr = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    var response = http.post(url, bodyStr, reqHeaders);

    if (!response || response.error ||
        response.statusCode < 200 ||
        response.statusCode >= 300) {
      return {
        success: false,
        status: response ? response.statusCode : 0,
        data: null,
        error: response && response.error
          ? String(response.error)
          : "HTTP POST failed"
      };
    }

    var body = typeof response.body === "string"
      ? JSON.parse(response.body)
      : response.body;

    return {
      success: true,
      status: response.statusCode,
      data: body,
      error: null
    };
  } catch (error) {
    return {
      success: false,
      status: 0,
      data: null,
      error: String(error)
    };
  }
}

var NON_MUSIC_NOISE_RE = /\b(podcast|audiobook|episode\s*#?\d+|ep\.?\s*\d+|ringtone|tribute\s+marimba)\b/i;

function stringifyField(value, fallback) {
  if (Array.isArray(value)) {
    var joined = value
      .map(function (item) { return String(item || "").trim(); })
      .filter(Boolean)
      .join(", ");
    return joined || (fallback || "");
  }
  var text = value === undefined || value === null ? "" : String(value).trim();
  return text || (fallback || "");
}

function parseDurationToMs(text) {
  var raw = String(text || "").trim();
  if (!/^\d+(?::\d{2}){1,2}$/.test(raw)) {
    return 0;
  }
  var parts = raw.split(":").map(Number);
  var seconds = 0;
  if (parts.length === 2) {
    seconds = parts[0] * 60 + parts[1];
  } else if (parts.length === 3) {
    seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  return seconds * 1000;
}

function normalizeTrack(source, providerId) {
  if (!source || typeof source !== "object") {
    return null;
  }

  var id = stringifyField(source.id || source.trackId, "");
  var name = stringifyField(source.name || source.title, "");
  var artists = stringifyField(source.artists || source.artist, "");
  var albumName = stringifyField(source.album_name || source.albumName || source.album, "");
  var durationMs = Number(source.duration_ms || source.durationMs || source.duration || 0);
  if (!isFinite(durationMs) || durationMs < 0) {
    durationMs = 0;
  }
  var resolvedProvider = stringifyField(
    providerId || source.provider_id || source.providerId || source.provider,
    ""
  );
  var itemType = stringifyField(source.item_type || source.itemType, "track");
  if (itemType !== "track" && itemType !== "artist" && itemType !== "album" && itemType !== "playlist") {
    itemType = "track";
  }
  var coverUrl = stringifyField(source.cover_url || source.coverUrl || source.artwork || source.thumbnail, "");
  var externalUrl = stringifyField(source.external_urls || source.externalUrls || source.url || source.sourceUrl, "");
  var releaseDate = stringifyField(source.release_date || source.releaseDate || source.year, "");

  var track = {
    id: id,
    name: name,
    artists: artists,
    album_name: albumName,
    duration_ms: Math.floor(durationMs),
    provider_id: resolvedProvider,
    item_type: itemType
  };

  if (coverUrl) {
    track.cover_url = coverUrl;
  }
  if (externalUrl) {
    track.external_urls = externalUrl;
  }
  if (releaseDate) {
    track.release_date = releaseDate;
  }

  // Only attach audio_quality when verifiable codec, bitDepth, and sampleRate are present.
  var q = source.quality;
  if (q && typeof q === "object" && q.verified === true && q.codec && q.bitDepth && q.sampleRate) {
    track.audio_quality = String(q.codec) + " " + String(q.bitDepth) + "-bit/" + String(q.sampleRate) + "Hz";
  }

  return track;
}

function isValidTrack(track) {
  return Boolean(
    track &&
    track.id &&
    track.name &&
    track.provider_id
  );
}

function normalizeForCompare(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isMusicRelevant(item, filter) {
  if (!isValidTrack(item)) {
    return false;
  }
  if (filter !== "playlist" && NON_MUSIC_NOISE_RE.test(item.name)) {
    return false;
  }
  if (item.item_type === "track" && !item.artists) {
    return false;
  }
  return true;
}

function scoreRelevance(item, query, filter) {
  var qNorm = normalizeForCompare(query);
  var tokens = qNorm ? qNorm.split(" ") : [];
  var nameNorm = normalizeForCompare(item.name);
  var artistNorm = normalizeForCompare(item.artists);
  var combined = (nameNorm + " " + artistNorm).trim();

  var score = 0;
  if (nameNorm === qNorm || artistNorm === qNorm) {
    score += 100;
  } else if (combined.indexOf(qNorm) !== -1) {
    score += 60;
  }

  var matched = 0;
  for (var i = 0; i < tokens.length; i++) {
    if (combined.indexOf(tokens[i]) !== -1) {
      matched++;
    }
  }
  if (tokens.length > 0) {
    score += Math.round((matched / tokens.length) * 40);
  }

  if (item.provider_id === "youtube-music") score += 12;
  if (item.provider_id === "apple-music") score += 10;
  if (item.duration_ms > 0) score += 5;
  if (item.cover_url) score += 3;
  if (item.album_name && filter === "track") score += 3;

  return score;
}

function rankAndDeduplicate(items, query, filter, limit) {
  var scored = [];
  var seen = Object.create(null);

  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    if (!isMusicRelevant(item, filter)) {
      continue;
    }
    var key = item.item_type + "|" + normalizeForCompare(item.name) + "|" + normalizeForCompare(item.artists);
    var s = scoreRelevance(item, query, filter);

    if (seen[key] === undefined) {
      seen[key] = scored.length;
      scored.push({ item: item, score: s, order: i });
    } else if (s > scored[seen[key]].score) {
      scored[seen[key]] = { item: item, score: s, order: i };
    }
  }

  scored.sort(function (a, b) {
    if (b.score !== a.score) return b.score - a.score;
    return a.order - b.order;
  });

  return scored.slice(0, limit).map(function (entry) {
    return entry.item;
  });
}

var providers = [
  {
    id: "youtube-music",
    name: "YouTube Music",
    enabled: true,
    capabilities: ["search", "metadata", "track", "artist", "album", "playlist"]
  },
  {
    id: "apple-music",
    name: "Apple Music (iTunes)",
    enabled: true,
    capabilities: ["search", "metadata", "track", "artist", "album"]
  },
  {
    id: "deezer",
    name: "Deezer",
    enabled: false,
    capabilities: [],
    reason: "Public search returns empty results in restricted regions"
  },
  {
    id: "spotify",
    name: "Spotify",
    enabled: false,
    capabilities: [],
    reason: "Requires OAuth client credentials"
  },
  {
    id: "qobuz",
    name: "Qobuz",
    enabled: false,
    capabilities: [],
    reason: "Requires app_id and user authentication"
  },
  {
    id: "tidal",
    name: "Tidal",
    enabled: false,
    capabilities: [],
    reason: "Requires OAuth client credentials"
  },
  {
    id: "soundcloud",
    name: "SoundCloud",
    enabled: false,
    capabilities: [],
    reason: "Requires client_id authentication"
  },
  {
    id: "internet-archive",
    name: "Internet Archive",
    enabled: false,
    capabilities: [],
    reason: "Disabled for general music discovery due to non-music audio catalog noise"
  }
];

function getProviders() {
  return providers.slice();
}

function getProvider(id) {
  return providers.find(function (provider) {
    return provider.id === id && provider.enabled;
  }) || null;
}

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

var AppleMusicProvider = {
  id: "apple-music",
  name: "Apple Music (iTunes)",

  entityMap: {
    track: "song",
    album: "album",
    artist: "musicArtist"
  },

  upgradeArtwork: function (url) {
    return String(url || "").replace(/\/\d+x\d+bb\./, "/600x600bb.");
  },

  search: function (query, filter, limit) {
    var cleanQuery = String(query || "").trim();
    var entity = this.entityMap[filter];
    if (!cleanQuery || !entity) {
      return [];
    }

    var rows = Number(limit) || 20;
    if (rows < 1) rows = 1;
    if (rows > 25) rows = 25;

    var url =
      "https://itunes.apple.com/search?term=" +
      encodeURIComponent(cleanQuery) +
      "&media=music&entity=" + encodeURIComponent(entity) +
      "&limit=" + rows;

    var res = requestJson(url);
    if (!res.success || !res.data || !Array.isArray(res.data.results)) {
      return [];
    }

    var self = this;
    return res.data.results
      .map(function (item) {
        if (!item) return null;

        if (filter === "track" && item.trackId && item.trackName) {
          return normalizeTrack({
            id: String(item.trackId),
            name: item.trackName,
            artists: item.artistName || "",
            album_name: item.collectionName || "",
            duration_ms: Number(item.trackTimeMillis || 0),
            release_date: item.releaseDate ? String(item.releaseDate).slice(0, 10) : "",
            cover_url: self.upgradeArtwork(item.artworkUrl100),
            external_urls: item.trackViewUrl || "",
            item_type: "track",
            provider_id: "apple-music"
          }, "apple-music");
        }

        if (filter === "album" && item.collectionId && item.collectionName) {
          return normalizeTrack({
            id: String(item.collectionId),
            name: item.collectionName,
            artists: item.artistName || "",
            album_name: item.collectionName,
            duration_ms: 0,
            release_date: item.releaseDate ? String(item.releaseDate).slice(0, 10) : "",
            cover_url: self.upgradeArtwork(item.artworkUrl100),
            external_urls: item.collectionViewUrl || "",
            item_type: "album",
            provider_id: "apple-music"
          }, "apple-music");
        }

        if (filter === "artist" && item.artistId && item.artistName) {
          return normalizeTrack({
            id: String(item.artistId),
            name: item.artistName,
            artists: item.artistName,
            album_name: "",
            duration_ms: 0,
            external_urls: item.artistLinkUrl || "",
            item_type: "artist",
            provider_id: "apple-music"
          }, "apple-music");
        }

        return null;
      })
      .filter(isValidTrack);
  }
};

function escapeLuceneTerm(term) {
  return String(term || "").replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, "\\$1");
}

function scoreArchiveCandidate(doc, title, artist) {
  var docTitle = normalizeForCompare(Array.isArray(doc.title) ? doc.title[0] : doc.title);
  var docCreator = normalizeForCompare(Array.isArray(doc.creator) ? doc.creator.join(" ") : doc.creator);
  var targetTitle = normalizeForCompare(title);
  var targetArtist = normalizeForCompare(artist);

  if (!docTitle || !targetTitle) return 0;

  var score = 0;
  if (docTitle === targetTitle) score += 60;
  else if (docTitle.indexOf(targetTitle) !== -1) score += 35;

  if (targetArtist) {
    if (docCreator === targetArtist) score += 40;
    else if (docCreator.indexOf(targetArtist) !== -1 || docTitle.indexOf(targetArtist) !== -1) score += 25;
  }
  return score;
}

function encodeArchivePath(filename) {
  return String(filename || "")
    .split("/")
    .map(function (segment) { return encodeURIComponent(segment); })
    .join("/");
}

function pickArchiveAudioFile(files, quality) {
  if (!Array.isArray(files) || !files.length) return null;

  var wantLossless = quality === "lossless";
  var wantLossy = quality === "high";

  var losslessExts = [".flac", ".wav"];
  var lossyExts = [".mp3", ".m4a", ".ogg", ".opus"];
  var order = wantLossy
    ? lossyExts
    : wantLossless
      ? losslessExts
      : losslessExts.concat(lossyExts);

  for (var e = 0; e < order.length; e++) {
    var ext = order[e];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!f || !f.name) continue;
      var lower = String(f.name).toLowerCase();
      if (lower.slice(-ext.length) !== ext) continue;
      if (f.source === "metadata") continue;
      return {
        name: String(f.name),
        ext: ext,
        codec: ext.slice(1).toUpperCase(),
        format: f.format ? String(f.format) : "",
        size: Number(f.size || 0)
      };
    }
  }
  return null;
}

function findArchiveIdentifier(title, artist) {
  var titleTokens = normalizeForCompare(title).split(" ").filter(Boolean);
  var artistTokens = normalizeForCompare(artist).split(" ").filter(Boolean);
  if (!titleTokens.length) return "";

  var clauses = titleTokens.map(function (t) { return "title:" + escapeLuceneTerm(t); });
  if (artistTokens.length) {
    clauses.push("(" + artistTokens.map(function (t) {
      return "(creator:" + escapeLuceneTerm(t) + " OR title:" + escapeLuceneTerm(t) + ")";
    }).join(" AND ") + ")");
  }

  var expr =
    "mediatype:audio AND " + clauses.join(" AND ") +
    " AND -collection:(podcasts OR podcasts_mirror OR podcasts_miscellaneous OR librivoxaudio OR audio_bookspoetry OR oldtimeradio)";

  var url =
    "https://archive.org/advancedsearch.php?q=" + encodeURIComponent(expr) +
    "&fl[]=identifier&fl[]=title&fl[]=creator&sort[]=downloads+desc&rows=5&output=json";

  var res = requestJson(url);
  if (!res.success || !res.data || !res.data.response || !Array.isArray(res.data.response.docs)) {
    return "";
  }

  var docs = res.data.response.docs;
  var bestId = "";
  var bestScore = 0;
  for (var i = 0; i < docs.length; i++) {
    var s = scoreArchiveCandidate(docs[i], title, artist);
    if (s > bestScore && docs[i].identifier) {
      bestScore = s;
      bestId = String(docs[i].identifier);
    }
  }
  return bestScore >= 35 ? bestId : "";
}

function fetchArchiveMetadataAndFile(identifier, quality) {
  var metaUrl = "https://archive.org/metadata/" + encodeURIComponent(identifier);
  var res = requestJson(metaUrl);
  if (!res.success || !res.data || !Array.isArray(res.data.files)) {
    return null;
  }
  var picked = pickArchiveAudioFile(res.data.files, quality);
  if (!picked) return null;
  return {
    identifier: identifier,
    file: picked,
    downloadUrl: "https://archive.org/download/" + encodeURIComponent(identifier) + "/" + encodeArchivePath(picked.name)
  };
}

function initialize() {
  log.info("HEEZUS Lossless initialized (YouTube Music + Apple Music + Archive Downloader)");
  return true;
}

function resolveFilter(options) {
  var raw = options && options.filter ? String(options.filter).toLowerCase().trim() : "track";
  if (raw === "songs" || raw === "song") return "track";
  if (raw === "artists") return "artist";
  if (raw === "albums") return "album";
  if (raw === "playlists") return "playlist";
  if (raw === "track" || raw === "artist" || raw === "album" || raw === "playlist") {
    return raw;
  }
  return "track";
}

function customSearch(query, options) {
  try {
    var cleanQuery = String(query || "").trim();
    if (!cleanQuery) return [];

    var filter = resolveFilter(options);
    var limit = options && options.limit ? Number(options.limit) : 20;
    if (!isFinite(limit) || limit < 1) limit = 20;
    if (limit > 50) limit = 50;

    var combined = [];

    if (getProvider("youtube-music")) {
      combined = combined.concat(YouTubeMusicProvider.search(cleanQuery, filter, limit));
    }
    if (getProvider("apple-music") && filter !== "playlist") {
      combined = combined.concat(AppleMusicProvider.search(cleanQuery, filter, limit));
    }

    return rankAndDeduplicate(combined, cleanQuery, filter, limit);
  } catch (error) {
    log.error("HEEZUS search failed: " + String(error));
    return [];
  }
}

function searchTracks(query, limit) {
  var tracks = customSearch(query, { filter: "track", limit: limit || 20 });
  return {
    tracks: tracks,
    total: tracks.length
  };
}

function enrichTrack(track) {
  return track;
}

function checkAvailability(isrc, title, artist, options) {
  try {
    var track = options && options.track ? options.track : {};
    var resolvedTitle = title || track.name || "";
    var resolvedArtist = artist || track.artists || "";
    var quality = (options && options.quality) || "best";

    var candidateId = track.provider_id === "internet-archive" && track.id
      ? String(track.id)
      : findArchiveIdentifier(resolvedTitle, resolvedArtist);

    if (!candidateId) {
      return { available: false, reason: "No matching open-access audio item on Internet Archive" };
    }

    var resolved = fetchArchiveMetadataAndFile(candidateId, quality);
    if (!resolved) {
      return { available: false, reason: "No downloadable audio file found in Internet Archive item" };
    }

    return {
      available: true,
      track_id: candidateId,
      prepared_context: {
        identifier: candidateId,
        file_name: resolved.file.name,
        ext: resolved.file.ext,
        codec: resolved.file.codec,
        download_url: resolved.downloadUrl
      }
    };
  } catch (error) {
    return { available: false, reason: String(error) };
  }
}

function download(id, quality, path, options) {
  try {
    var resolved = fetchArchiveMetadataAndFile(String(id || ""), quality || "best");
    if (!resolved) {
      return { success: false, error_message: "Audio file not found on Internet Archive", error_type: "not_found" };
    }

    var dl = file.download(resolved.downloadUrl, path, { resume: true });
    if (!dl || !dl.success) {
      return {
        success: false,
        error_message: (dl && dl.error) ? String(dl.error) : "Download failed",
        error_type: (dl && dl.error_type) ? String(dl.error_type) : "network_error"
      };
    }

    return {
      success: true,
      file_path: dl.path || path,
      actual_extension: resolved.file.ext,
      audio_codec: resolved.file.codec
    };
  } catch (error) {
    return { success: false, error_message: String(error), error_type: "runtime_error" };
  }
}

function cleanup() {
  log.info("HEEZUS Lossless stopped");
}

registerExtension({
  initialize: initialize,
  customSearch: customSearch,
  searchTracks: searchTracks,
  enrichTrack: enrichTrack,
  checkAvailability: checkAvailability,
  download: download,
  cleanup: cleanup
});
