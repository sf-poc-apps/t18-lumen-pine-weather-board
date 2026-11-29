(function () {
  "use strict";

  var API_URL = "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=en";
  var TIMEOUT_MS = 8000;

  function isFiniteNumber(value) {
    return typeof value === "number" && isFinite(value);
  }

  function parseWeather(json) {
    if (!json || typeof json !== "object") {
      throw new Error("Empty or invalid response.");
    }
    var temperature = json.temperature;
    var humidity = json.humidity;
    if (!temperature || !Array.isArray(temperature.data) || temperature.data.length === 0) {
      throw new Error("No temperature data in response.");
    }
    if (!humidity || !Array.isArray(humidity.data) || humidity.data.length === 0) {
      throw new Error("No humidity data in response.");
    }
    var stations = temperature.data.map(function (entry) {
      if (!entry || typeof entry !== "object" || typeof entry.place !== "string" || !entry.value || !isFiniteNumber(entry.value)) {
        throw new Error("Malformed temperature entry.");
      }
      return { name: entry.place, value: entry.value };
    });
    var humidityEntry = humidity.data[0];
    if (!humidityEntry || typeof humidityEntry !== "object" || !isFiniteNumber(humidityEntry.value)) {
      throw new Error("Malformed humidity entry.");
    }
    var observedAt = temperature.recordTime || json.updateTime;
    if (typeof observedAt !== "string" || observedAt.length === 0) {
      throw new Error("Missing observation time.");
    }
    return { stations: stations, humidity: humidityEntry.value, observedAt: observedAt };
  }

  function el(id) {
    return document.getElementById(id);
  }

  function render(data) {
    var humidity = el("humidity");
    var observedAt = el("observed-at");
    var rows = el("station-rows");
    if (!humidity || !observedAt || !rows) {
      return;
    }
    humidity.textContent = data.humidity + "%";
    observedAt.textContent = data.observedAt;
    while (rows.firstChild) {
      rows.removeChild(rows.firstChild);
    }
    data.stations.forEach(function (station) {
      var tr = document.createElement("tr");
      var nameCell = document.createElement("td");
      nameCell.textContent = station.name;
      var valueCell = document.createElement("td");
      valueCell.textContent = station.value.toFixed(1) + " °C";
      tr.appendChild(nameCell);
      tr.appendChild(valueCell);
      rows.appendChild(tr);
    });
    el("status").hidden = true;
    el("summary").hidden = false;
    el("stations").hidden = false;
    el("error").hidden = true;
  }

  function showError() {
    var status = el("status");
    if (status) {
      status.hidden = true;
    }
    var summary = el("summary");
    if (summary) {
      summary.hidden = true;
    }
    var stations = el("stations");
    if (stations) {
      stations.hidden = true;
    }
    var error = el("error");
    if (error) {
      error.hidden = false;
    }
  }

  function load() {
    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, TIMEOUT_MS);
    return fetch(API_URL, { signal: controller.signal, method: "GET" })
      .then(function (response) {
        if (!response.ok) {
          throw new Error("HTTP error " + response.status);
        }
        return response.json();
      })
      .then(function (json) {
        render(parseWeather(json));
      })
      .catch(function () {
        showError();
      })
      .then(function () {
        clearTimeout(timer);
      });
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", function () {
      load();
    });
  }

  var api = { parseWeather: parseWeather, render: render, showError: showError, load: load, API_URL: API_URL };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof window !== "undefined") {
    window.weatherBoard = api;
  }
})();
