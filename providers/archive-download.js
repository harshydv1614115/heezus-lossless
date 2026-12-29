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
