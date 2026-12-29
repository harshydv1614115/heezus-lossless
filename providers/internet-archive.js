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
