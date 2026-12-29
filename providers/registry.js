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
