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
function normalizeTrack(source, providerId) {
  if (!source || typeof source !== "object") {
    return null;
  }

  return {
    id: String(source.id || source.trackId || ""),
    title: String(source.title || source.name || "Unknown title"),
    artists: Array.isArray(source.artists)
      ? source.artists.map(String)
      : source.artist
        ? [String(source.artist)]
        : [],
    album: String(source.album || ""),
    durationMs: Number(source.durationMs || source.duration || 0),
    artwork: String(source.artwork || source.thumbnail || ""),
    provider: String(providerId || source.provider || "unknown"),
    quality: {
      label: "Unknown",
      lossless: false,
      verified: false,
      codec: null,
      bitDepth: null,
      sampleRate: null
    },
    sourceUrl: String(source.url || source.sourceUrl || "")
  };
}

function isValidTrack(track) {
  return Boolean(
    track &&
    track.id &&
    track.title &&
    track.provider
  );
}
var InternetArchiveProvider = {
  id: "internet-archive",
  name: "Internet Archive",

  search: function (query, limit) {
    if (!query || !String(query).trim()) {
      return [];
    }

    var url =
      "https://archive.org/advancedsearch.php?q=" +
      encodeURIComponent(
        "mediatype:audio AND (" + String(query).trim() + ")"
      ) +
      "&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year" +
      "&rows=" + (limit || 20) +
      "&output=json";

    var result = requestJson(url);

    if (!result.success || !result.data.response) {
      return [];
    }

    return result.data.response.docs.map(function (item) {
      return {
        id: String(item.identifier || ""),
        title: String(item.title || "Unknown title"),
        artists: item.creator ? [String(item.creator)] : [],
        album: "",
        durationMs: 0,
        artwork: item.identifier
          ? "https://archive.org/services/img/" + item.identifier
          : "",
        provider: "internet-archive",
        quality: {
          label: "Unknown",
          lossless: false,
          verified: false
        },
        sourceUrl: item.identifier
          ? "https://archive.org/details/" + item.identifier
          : ""
      };
    });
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

    if (typeof InternetArchiveProvider === "undefined") {
      return [];
    }

    var results = InternetArchiveProvider.search(query, limit);

    return results.map(function (item) {
      return normalizeTrack(item, "internet-archive");
    });
  } catch (error) {
    log.error("HEEZUS search failed: " + String(error));
    return [];
  }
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
  enrichTrack: enrichTrack,
  cleanup: cleanup
});
