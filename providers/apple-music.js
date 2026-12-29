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
