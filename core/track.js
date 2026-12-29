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
  var resolvedProvider = stringifyField(providerId || source.provider_id || source.providerId || source.provider, "internet-archive");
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
