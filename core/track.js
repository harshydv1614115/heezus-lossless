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
