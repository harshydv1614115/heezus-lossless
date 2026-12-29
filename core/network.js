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
