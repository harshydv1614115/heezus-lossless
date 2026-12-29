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
