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

    var url =
      "https://archive.org/advancedsearch.php?q=" +
      encodeURIComponent("mediatype:audio AND (" + cleanQuery + ")") +
      "&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=year" +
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
