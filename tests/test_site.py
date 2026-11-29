import pathlib
from html.parser import HTMLParser

PUBLIC = pathlib.Path(__file__).resolve().parent.parent / "public"


class Collector(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts, self.links = [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script" and a.get("src"):
            self.scripts.append(a["src"])
        if tag in ("a", "link") and a.get("href"):
            self.links.append(a["href"])


def pages():
    return sorted(PUBLIC.rglob("*.html"))


def test_has_index():
    assert (PUBLIC / "index.html").exists()


def test_every_page_has_banner():
    for page in pages():
        c = Collector()
        c.feed(page.read_text())
        assert "/sf-banner.js" in c.scripts, f"{page.name} is missing the POC banner"
        assert "/sf-config.js" in c.scripts, f"{page.name} is missing sf-config.js"


def test_local_links_resolve():
    for page in pages():
        c = Collector()
        c.feed(page.read_text())
        for href in c.links:
            if href.startswith("/") and not href.startswith("//") and href not in ("/",):
                target = PUBLIC / href.lstrip("/").split("#")[0].split("?")[0]
                assert target.exists() or (target / "index.html").exists(), f"{page.name}: broken link {href}"


def test_index_key_content():
    html = (PUBLIC / "index.html").read_text()
    assert "Lumen &amp; Pine Weather Board" in html
    assert 'aria-live="polite"' in html
    assert "Loading" in html
    assert 'role="alert"' in html
    assert "Weather data is unavailable right now. Please try again later." in html
    assert 'id="humidity"' in html
    assert 'id="observed-at"' in html
    assert 'id="station-rows"' in html
    assert 'src="/app.js"' in html
    assert "defer" in html


def test_app_js_key_content():
    js = (PUBLIC / "app.js").read_text()
    assert (
        "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=en" in js
    ), "app.js must call the exact approved rhrread endpoint"
    assert "AbortController" in js
    assert "8000" in js, "timeout must be 8 seconds"
    assert "innerHTML" not in js, "use textContent, never innerHTML"
    assert "localStorage" not in js and "document.cookie" not in js
    assert "parseWeather" in js and "render" in js


def test_no_refresh_or_storage():
    html = (PUBLIC / "index.html").read_text()
    js = (PUBLIC / "app.js").read_text()
    for src_name, src in (("index.html", html), ("app.js", js)):
        assert "setInterval" not in src, f"{src_name} must not auto-refresh"
        assert "localStorage" not in src and "sessionStorage" not in src, f"{src_name} must not use storage"
    assert "<form" not in html.lower(), "the page has no forms"
    assert "button" not in html.lower(), "no refresh button"
