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

function encodeQuery(value) {
  return encodeURIComponent(String(value || "").trim());
}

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

function normalizeTrack(source, providerId) {
  if (!source || typeof source !== "object") {
    return null;
  }

  var id = stringifyField(source.id || source.trackId, "");
  var name = stringifyField(source.name || source.title, "Unknown title");
  var artists = stringifyField(source.artists || source.artist, "");
  var albumName = stringifyField(source.album_name || source.albumName || source.album, "");
  var durationMs = Number(source.duration_ms || source.durationMs || source.duration || 0);
  if (!isFinite(durationMs) || durationMs < 0) {
    durationMs = 0;
  }
  var resolvedProvider = stringifyField(
    providerId || source.provider_id || source.providerId || source.provider,
    "internet-archive"
  );
  var coverUrl = stringifyField(source.cover_url || source.coverUrl || source.artwork || source.thumbnail, "");
  var externalUrl = stringifyField(source.external_urls || source.externalUrls || source.url || source.sourceUrl, "");
  var releaseDate = stringifyField(source.release_date || source.releaseDate || source.year, "");

  var track = {
    id: id,
    name: name,
    artists: artists,
    album_name: albumName,
    duration_ms: Math.floor(durationMs),
    provider_id: resolvedProvider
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

var providers = [
  {
    id: "internet-archive",
    name: "Internet Archive",
    enabled: true,
    capabilities: ["search", "metadata"]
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

function escapeLuceneTerm(term) {
  return String(term || "").replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, "\\$1");
}

function buildArchiveSearchExpression(cleanQuery) {
  var tokens = cleanQuery
    .split(/\s+/)
    .map(escapeLuceneTerm)
    .filter(Boolean);

  if (!tokens.length) {
    return "";
  }

  var fieldClauses = tokens
    .map(function (token) {
      return "(title:" + token + " OR creator:" + token + ")";
    })
    .join(" AND ");

  return (
    "mediatype:audio AND (" + fieldClauses + ") " +
    "AND -collection:(podcasts OR podcasts_mirror OR podcasts_miscellaneous OR librivoxaudio OR audio_bookspoetry OR oldtimeradio)"
  );
}

var InternetArchiveProvider = {
  id: "internet-archive",
  name: "Internet Archive",

  search: function (query, limit) {
    var cleanQuery = String(query || "").trim();
    if (!cleanQuery) {
      return [];
    }

    var rows = Number(limit) || 20;
    if (rows < 1) rows = 1;
    if (rows > 50) rows = 50;

    var expr = buildArchiveSearchExpression(cleanQuery);
    if (!expr) {
      return [];
    }

    var url =
      "https://archive.org/advancedsearch.php?q=" +
      encodeURIComponent(expr) +
      "&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year" +
      "&sort[]=downloads+desc" +
      "&rows=" + rows +
      "&output=json";

    var result = requestJson(url);

    if (!result.success || !result.data || !result.data.response || !Array.isArray(result.data.response.docs)) {
      return [];
    }

    return result.data.response.docs
      .map(function (item) {
        var identifier = item && item.identifier ? String(item.identifier).trim() : "";
        if (!identifier) {
          return null;
        }
        return normalizeTrack({
          id: identifier,
          name: item.title || "Unknown title",
          artists: item.creator || "",
          album_name: "",
          duration_ms: 0,
          release_date: item.year ? String(item.year) : "",
          cover_url: "https://archive.org/services/img/" + encodeURIComponent(identifier),
          external_urls: "https://archive.org/details/" + encodeURIComponent(identifier),
          provider_id: "internet-archive"
        }, "internet-archive");
      })
      .filter(isValidTrack);
  }
};

function initialize() {
  log.info("HEEZUS Lossless initialized");
  return true;
}

function customSearch(query, options) {
  try {
    var limit = options && options.limit
      ? Number(options.limit)
      : 20;

    return InternetArchiveProvider.search(query, limit);
  } catch (error) {
    log.error("HEEZUS search failed: " + String(error));
    return [];
  }
}

function searchTracks(query, limit) {
  var tracks = customSearch(query, { limit: limit });
  return {
    tracks: tracks,
    total: tracks.length
  };
}

function enrichTrack(track) {
  return track;
}

function cleanup() {
  log.info("HEEZUS Lossless stopped");
}

registerExtension({
  initialize: initialize,
  customSearch: customSearch,
  searchTracks: searchTracks,
  enrichTrack: enrichTrack,
  cleanup: cleanup
});
