"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const publicDir = path.join(__dirname, "..", "public");
const app = require(path.join(publicDir, "app.js"));

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixture-rhrread.json"), "utf8"));
const EXPECTED_URL = "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=en";

const ERROR_MESSAGE = "Weather data is unavailable right now. Please try again later.";

function makeDom() {
  function makeElement(id) {
    return {
      id,
      tagName: "",
      hidden: false,
      textContent: "",
      children: [],
      appendChild(child) { this.children.push(child); },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i !== -1) { this.children.splice(i, 1); }
        return child;
      },
      get firstChild() { return this.children[0] || null; },
    };
  }
  const ids = ["status", "error", "summary", "stations", "humidity", "observed-at", "station-rows"];
  const dom = {};
  ids.forEach((id) => { dom[id] = makeElement(id); });
  dom.createElement = (tag) => {
    const e = makeElement("");
    e.tagName = tag;
    return e;
  };
  dom.createTextNode = (text) => ({ text });
  return dom;
}

test("parseWeather turns the fixture into stations, humidity and observation time", () => {
  const data = app.parseWeather(fixture);
  assert.equal(data.humidity, 78);
  assert.equal(data.observedAt, "2026-11-29T10:00:00+08:00");
  assert.equal(data.stations.length, 16);
  assert.equal(data.stations[0].name, "Hong Kong Observatory");
  assert.equal(data.stations[0].value, 24.3);
  assert.ok(data.stations.every((s) => typeof s.name === "string" && Number.isFinite(s.value)));
});

test("parseWeather falls back to updateTime when recordTime is missing", () => {
  const json = JSON.parse(JSON.stringify(fixture));
  delete json.temperature.recordTime;
  const data = app.parseWeather(json);
  assert.equal(data.observedAt, json.updateTime);
});

test("parseWeather throws on unusable data", () => {
  const cases = [
    null,
    {},
    { temperature: {} },
    { ...JSON.parse(JSON.stringify(fixture)), temperature: { ...fixture.temperature, data: [] } },
    { ...JSON.parse(JSON.stringify(fixture)), humidity: { ...fixture.humidity, data: [] } },
  ];
  cases.forEach((c) => assert.throws(() => app.parseWeather(c), Error, `should throw for ${JSON.stringify(c)}`));

  const nonNumeric = JSON.parse(JSON.stringify(fixture));
  nonNumeric.temperature.data[0].value = "hot";
  assert.throws(() => app.parseWeather(nonNumeric), Error);

  const nonNumericHumidity = JSON.parse(JSON.stringify(fixture));
  nonNumericHumidity.humidity.data[0].value = null;
  assert.throws(() => app.parseWeather(nonNumericHumidity), Error);
});

test("render lists every station and shows humidity and time", () => {
  const dom = makeDom();
  global.document = {
    getElementById: (id) => dom[id],
    createElement: dom.createElement,
    createTextNode: dom.createTextNode,
  };
  try {
    const data = app.parseWeather(fixture);
    app.render(data);
    assert.equal(dom.humidity.textContent, "78%");
    assert.equal(dom["observed-at"].textContent, "2026-11-29T10:00:00+08:00");
    assert.equal(dom["station-rows"].children.length, data.stations.length);
    const row = dom["station-rows"].children[0];
    assert.equal(row.children[0].textContent, data.stations[0].name);
    assert.ok(row.children[1].textContent.includes("°C"));
    assert.ok(row.children[1].textContent.includes(String(data.stations[0].value)));
    assert.equal(dom.status.hidden, true);
    assert.equal(dom.summary.hidden, false);
    assert.equal(dom.stations.hidden, false);
    assert.equal(dom.error.hidden, true);
  } finally {
    delete global.document;
  }
});

test("render uses textContent only, never innerHTML", () => {
  const src = fs.readFileSync(path.join(publicDir, "app.js"), "utf8");
  assert.ok(!src.includes("innerHTML"));
});

test("showError shows the message and hides the data areas", () => {
  const dom = makeDom();
  dom.summary.hidden = false;
  dom.stations.hidden = false;
  global.document = { getElementById: (id) => dom[id] };
  try {
    app.showError();
    assert.equal(dom.error.hidden, false);
    assert.equal(dom.error.textContent !== undefined, true);
    assert.equal(dom.status.hidden, true);
    assert.equal(dom.summary.hidden, true);
    assert.equal(dom.stations.hidden, true);
    assert.equal(dom["station-rows"].children.length, 0);
  } finally {
    delete global.document;
  }
});

test("index.html contains the exact friendly error message", () => {
  const html = fs.readFileSync(path.join(publicDir, "index.html"), "utf8");
  assert.ok(html.includes(ERROR_MESSAGE));
});

test("load fetches the exact rhrread URL exactly once", async () => {
  const dom = makeDom();
  const calls = [];
  const json = JSON.parse(JSON.stringify(fixture));
  global.document = {
    getElementById: (id) => dom[id],
    createElement: dom.createElement,
    createTextNode: dom.createTextNode,
    addEventListener: () => {},
  };
  global.fetch = (url, opts) => {
    calls.push({ url, opts });
    return Promise.resolve({ ok: true, json: () => Promise.resolve(json) });
  };
  global.AbortController = class {
    constructor() { this.signal = {}; }
    abort() {}
  };
  global.setTimeout = () => 0;
  global.clearTimeout = () => {};
  try {
    await app.load();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, EXPECTED_URL);
    assert.equal((calls[0].opts || {}).method, "GET");
    assert.equal(dom.error.hidden, true);
    assert.equal(dom.summary.hidden, false);
  } finally {
    delete global.fetch;
    delete global.AbortController;
    delete global.setTimeout;
    delete global.clearTimeout;
    delete global.document;
  }
});

test("load shows the error message and no readings on failure", async () => {
  const dom = makeDom();
  global.document = {
    getElementById: (id) => dom[id],
    createElement: dom.createElement,
    createTextNode: dom.createTextNode,
    addEventListener: () => {},
  };
  global.fetch = () => Promise.reject(new Error("network down"));
  global.AbortController = class {
    constructor() { this.signal = {}; }
    abort() {}
  };
  global.setTimeout = () => 0;
  global.clearTimeout = () => {};
  try {
    await app.load();
    assert.equal(dom.error.hidden, false);
    assert.equal(dom.status.hidden, true);
    assert.equal(dom.summary.hidden, true);
    assert.equal(dom.stations.hidden, true);
    assert.equal(dom["station-rows"].children.length, 0);
  } finally {
    delete global.fetch;
    delete global.AbortController;
    delete global.setTimeout;
    delete global.clearTimeout;
    delete global.document;
  }
});

test("source files reference no host other than data.weather.gov.hk", () => {
  const hostRe = /https?:\/\/([A-Za-z0-9.\-]+)/g;
  const allowed = new Set(["data.weather.gov.hk"]);
  const files = ["index.html", "app.js", "styles.css"];
  for (const file of files) {
    const text = fs.readFileSync(path.join(publicDir, file), "utf8");
    let m;
    while ((m = hostRe.exec(text)) !== null) {
      assert.ok(allowed.has(m[1].toLowerCase()), `${file} references unapproved host ${m[1]}`);
    }
  }
});