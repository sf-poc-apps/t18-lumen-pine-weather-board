# Lumen & Pine Weather Board

## Summary
Lumen & Pine Co. staff (a made-up candle shop) want one page that shows the current Hong Kong temperature at each weather station, the Hong Kong humidity reading and the observation time. On load, the page makes one read-only request from the browser to the Hong Kong Observatory open data API. If the data can't be loaded, the page shows a clear error message.

## Similar initiatives
- LP-003: Autumn collection landing page (static). This plan reuses its single-page static layout and the template's banner. It differs by fetching live data in the browser, where LP-003 shows fixed content.
- LP-025: Store opening hours editor (fastapi-crud). This plan does not reuse it. It has no backend, no editing and no stored data.
- LP-001: Meeting room booking (fastapi-crud). This plan does not reuse it. It has no bookings, no grid and no database, and it only displays read-only data.

## Scope
1. **Current temperatures by station**
   - User story: As a staff member, I want to see the current temperature at each weather station so that I know the conditions around Hong Kong.
   - Given the page opens and the API responds with temperature data, When the page finishes loading, Then each weather station is listed with its current temperature in °C.
   - Given the page opens, When it loads, Then the browser requests the rhrread endpoint exactly once.
2. **Humidity reading**
   - User story: As a staff member, I want to see the Hong Kong humidity so that I know how humid it is.
   - Given the API response contains a humidity value, When the page renders, Then the Hong Kong relative humidity is shown as a percentage.
3. **Observation time**
   - User story: As a staff member, I want to see when the readings were taken so that I can judge how recent they are.
   - Given the API response contains an observation time, When the page renders, Then that time is shown, taken from the API response.
4. **Clear error message**
   - User story: As a staff member, I want a clear message when the data can't be loaded so that I'm not misled by an empty or broken page.
   - Given the request fails, times out or returns unusable data, When the page handles the result, Then a clear error message is shown and no readings are shown.
5. **Single static page with POC banner**
   - User story: As a reviewer, I want the page to be clearly marked as a proof of concept.
   - Given the page is opened, When it renders, Then the template's POC banner is visible.
   - Given the page is opened, When it loads, Then no host other than data.weather.gov.hk is contacted.

## Out of scope
- Forecasts
- Rainfall data
- Weather warnings
- User accounts
- Saved data
- Refresh button or auto-refresh
- Any other outside services

## Data model
None

## Pages and endpoints
| Path | Purpose | Who uses it |
|---|---|---|
| `/` | Single static weather board page (`index.html`) | Lumen & Pine staff |
| `/health` | Template health endpoint, unchanged | Platform and CI |

## External services
| Host | Endpoint URL | What the app reads | Slow or down behaviour |
|---|---|---|---|
| data.weather.gov.hk | `GET https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=en` | `temperature.data[]` (station name and value), `humidity.data[]` (Hong Kong humidity value), and the observation time (`temperature.recordTime`, falling back to `updateTime`) | The request times out after 8 seconds. The page then shows "Weather data is unavailable right now. Please try again later." and no readings. |

The call is made once per page load. The response may be cached in memory for the lifetime of the page and is not stored anywhere else. There are no API keys.

## Test plan
**Automated tests.** These must not use the network. Use a small Node-based or in-browser test file that runs against a fixture JSON, with `fetch` mocked.
- The parse function turns a sample rhrread fixture into a list of stations with temperatures, a humidity value and an observation time.
- The parse function throws or returns an error for missing or malformed data, such as an empty object, no temperature array or a non-numeric value.
- The render function with the fixture lists every station and shows humidity and time.
- The render function in the error case shows the error message and no readings.
- `fetch` is called exactly once, with the exact URL above.
- A static check confirms that `index.html` and the JS files reference no host other than data.weather.gov.hk.

**Manual UAT checklist (staging)**
- [ ] The POC banner is visible.
- [ ] The page lists the weather stations with temperatures in °C.
- [ ] The Hong Kong humidity percentage is shown.
- [ ] The observation time is shown and looks plausible.
- [ ] With the network blocked (browser dev tools offline mode), reloading shows the clear error message and no readings.
- [ ] The browser network tab shows one request, to data.weather.gov.hk only.
- [ ] There is no refresh button, and the page does not update itself.
- [ ] `/health` still responds.

## Risks and guardrails
- **API availability and CORS.** The API was checked and a browser can call it directly. If it is slow or down, the friendly error fallback applies.
- **Response shape changes.** Validate every field before rendering and treat anything unexpected as an error. Never render partial or guessed data.
- **XSS.** Insert station names with `textContent`, never `innerHTML`.
- **Template guardrails.** The app makes GET requests only, to data.weather.gov.hk only. It has no API keys, no authentication, no email or payments, no storage (no cookies, localStorage or IndexedDB), no analytics and no third-party fonts or CDNs. The banner, health endpoint, Dockerfile and CI files stay unchanged.
- **Timeout.** Use `AbortController` with an 8-second timeout so the page never hangs.
- **Time format.** The observation time is shown as returned, or formatted from the ISO string with its timezone offset kept (Hong Kong time).

## Builder instructions
1. Inspect the template. Note the banner, health endpoint, Dockerfile and CI files, and don't modify them.
2. Edit `index.html` and keep the banner markup as it is. Add the title "Lumen & Pine Weather Board", a short intro, a status element (`aria-live="polite"`) that first shows "Loading…", and an error element (`role="alert"`, hidden by default). Add a summary area for humidity and observation time, and a table or list of stations with temperatures.
3. Add `app.js`, loaded with `defer` and with no external scripts.
   - Define the `API_URL` constant as the exact endpoint above.
   - `parseWeather(json)` validates and returns `{stations: [{name, value}], humidity, observedAt}`. It throws on anything unusable: a missing arrays, a non-finite value or no stations.
   - `render(data)` fills the DOM using `textContent`.
   - `showError()` shows the friendly message and hides the data areas.
   - `load()` calls `fetch(API_URL)` once with `AbortController` (8-second timeout), checks `response.ok`, parses the JSON, then calls `parseWeather` and `render`. Any exception calls `showError()`. Call `load()` once on `DOMContentLoaded`.
   - Export the parse and render functions for tests, guarded so the browser still works (`if (typeof module !== 'undefined')`).
4. Edit `styles.css` (or the template's equivalent) to give a simple, readable, responsive layout in a candle-shop warm palette, with sufficient contrast.
5. Add `tests/fixture-rhrread.json`, a trimmed sample response, and `tests/weather.test.js`, which uses the Node built-in test runner with a mocked `fetch`, as described in the test plan. Include the check that no other hosts appear in the source files.
6. Don't add a refresh button, a timer, storage or any other outbound call.
7. Run the tests locally. Check that the template's Docker build still works and that `/health` still responds. Update the README with a one-line description of the page.
