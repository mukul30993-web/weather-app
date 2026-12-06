import ipaddress
import os
import time
from datetime import datetime, timedelta, timezone

import requests
from dotenv import load_dotenv
from flask import Flask, Response, render_template, request

load_dotenv()

app = Flask(__name__)
app.config["TEMPLATES_AUTO_RELOAD"] = True
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0

API_KEY = os.getenv("OPENWEATHER_API_KEY")
CURRENT_URL = "https://api.openweathermap.org/data/2.5/weather"
FORECAST_URL = "https://api.openweathermap.org/data/2.5/forecast"
AIR_URL = "https://api.openweathermap.org/data/2.5/air_pollution"
TILE_URL = "https://tile.openweathermap.org/map/{layer}/{z}/{x}/{y}.png"
N8N_WEBHOOK_URL = "http://localhost:5678/webhook-test/weather"

session = requests.Session()
_geo_cache = {}


@app.context_processor
def inject_asset_version():
    static_dir = os.path.join(app.root_path, "static")
    mtimes = [
        int(os.path.getmtime(os.path.join(static_dir, name)))
        for name in ("style.css", "script.js")
        if os.path.exists(os.path.join(static_dir, name))
    ]
    return {"asset_v": max(mtimes, default=1)}


@app.after_request
def disable_stale_cache(response):
    if response.mimetype != "image/png":
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
    return response


def api_params(**params):
    if not API_KEY:
        raise RuntimeError("Weather service is not configured.")
    return {**params, "appid": API_KEY, "units": "metric"}


def local_time(timestamp, utc_offset, fmt="%I:%M %p"):
    city_timezone = timezone(timedelta(seconds=utc_offset))
    return datetime.fromtimestamp(timestamp, city_timezone).strftime(fmt).lstrip("0")


def format_hour_label(local_dt):
    if local_dt.minute:
        return local_dt.strftime("%I:%M %p").lstrip("0")
    return local_dt.strftime("%I %p").lstrip("0")


def wind_compass(degrees):
    if degrees is None:
        return ""
    directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"]
    return directions[round(degrees / 45) % 8]


def weather_from_data(data):
    utc_offset = data.get("timezone", 0)
    icon = data["weather"][0]["icon"]
    wind_ms = data["wind"]["speed"]
    wind_kmh = round(wind_ms * 3.6)
    return {
        "city": data["name"],
        "country": data["sys"].get("country", ""),
        "lat": data["coord"]["lat"],
        "lon": data["coord"]["lon"],
        "timezone_offset": utc_offset,
        "dt": data.get("dt"),
        "local_time_str": local_time(data.get("dt", int(time.time())), utc_offset),
        "sunrise_ts": data["sys"]["sunrise"],
        "sunset_ts": data["sys"]["sunset"],
        "is_night": icon.endswith("n"),
        "temp": round(data["main"]["temp"]),
        "feels_like": round(data["main"]["feels_like"]),
        "temp_min": round(data["main"]["temp_min"]),
        "temp_max": round(data["main"]["temp_max"]),
        "humidity": data["main"]["humidity"],
        "pressure": data["main"]["pressure"],
        "visibility": round(data.get("visibility", 0) / 1000, 1),
        "wind": wind_kmh,
        "wind_ms": round(wind_ms, 1),
        "wind_dir": wind_compass(data["wind"].get("deg")),
        "clouds": data["clouds"]["all"],
        "sunrise": local_time(data["sys"]["sunrise"], utc_offset),
        "sunset": local_time(data["sys"]["sunset"], utc_offset),
        "description": data["weather"][0]["description"].title(),
        "main": data["weather"][0]["main"],
        "icon": icon,
    }


def get_current_weather(city=None, lat=None, lon=None):
    location = {"q": city} if city else {"lat": lat, "lon": lon}
    response = session.get(CURRENT_URL, params=api_params(**location), timeout=10)
    response.raise_for_status()
    return weather_from_data(response.json())


def get_hourly_and_forecast(lat, lon, utc_offset=0):
    response = session.get(FORECAST_URL, params=api_params(lat=lat, lon=lon), timeout=10)
    response.raise_for_status()
    data = response.json()
    city_tz = timezone(timedelta(seconds=utc_offset))

    hourly = [
        {
            "time": format_hour_label(datetime.fromtimestamp(item["dt"], city_tz)),
            "temp": round(item["main"]["temp"]),
            "icon": item["weather"][0]["icon"],
            "desc": item["weather"][0]["description"].title(),
            "rain_chance": round(item.get("pop", 0) * 100),
            "wind": round(item["wind"]["speed"] * 3.6),
        }
        for item in data["list"][:10]
    ]

    daily_buckets = {}
    for item in data["list"]:
        local_dt = datetime.fromtimestamp(item["dt"], city_tz)
        date_key = local_dt.strftime("%Y-%m-%d")
        bucket = daily_buckets.setdefault(
            date_key,
            {
                "day": local_dt.strftime("%a"),
                "date": local_dt.strftime("%d %b"),
                "temps_min": [],
                "temps_max": [],
                "pops": [],
                "entries": [],
            },
        )
        bucket["temps_min"].append(item["main"]["temp_min"])
        bucket["temps_max"].append(item["main"]["temp_max"])
        bucket["pops"].append(item.get("pop", 0))
        bucket["entries"].append((abs(local_dt.hour - 12), item))

    forecast = []
    for bucket in list(daily_buckets.values())[:5]:
        rep_item = min(bucket["entries"], key=lambda pair: pair[0])[1]
        temp_min = round(min(bucket["temps_min"]))
        temp_max = round(max(bucket["temps_max"]))
        forecast.append(
            {
                "day": bucket["day"],
                "date": bucket["date"],
                "temp": round(rep_item["main"]["temp"]),
                "temp_min": temp_min,
                "temp_max": temp_max,
                "rain_chance": round(max(bucket["pops"]) * 100),
                "icon": rep_item["weather"][0]["icon"],
                "desc": rep_item["weather"][0]["description"].title(),
            }
        )
    return hourly, forecast


AQI_LEVELS = {
    1: ("Good", "good", "Clean air for outdoor activity"),
    2: ("Fair", "fair", "Acceptable air quality"),
    3: ("Moderate", "moderate", "Sensitive groups take care"),
    4: ("Poor", "poor", "Reduce prolonged outdoor effort"),
    5: ("Very Poor", "very-poor", "Avoid strenuous outdoor activity"),
}


def get_air_quality(lat, lon):
    try:
        response = session.get(AIR_URL, params={"lat": lat, "lon": lon, "appid": API_KEY}, timeout=10)
        response.raise_for_status()
        entry = response.json()["list"][0]
        index = entry["main"]["aqi"]
        label, slug, advice = AQI_LEVELS.get(index, ("Unknown", "unknown", ""))
        components = entry.get("components", {})
        return {
            "index": index,
            "label": label,
            "slug": slug,
            "advice": advice,
            "pm2_5": round(components.get("pm2_5", 0), 1),
        }
    except requests.RequestException:
        return None


def send_to_n8n(weather_data):
    """Fire-and-forget notification to n8n. Never let this break the page."""
    try:
        requests.post(
            N8N_WEBHOOK_URL,
            json={
                "city": weather_data["city"],
                "country": weather_data["country"],
                "temperature": weather_data["temp"],
                "feels_like": weather_data["feels_like"],
                "humidity": weather_data["humidity"],
                "description": weather_data["description"],
            },
            timeout=5,
        )
    except requests.exceptions.RequestException:
        app.logger.warning("n8n webhook failed; continuing without it", exc_info=True)


def page_context(weather=None, error=None):
    hourly, forecast, aqi = [], [], None
    week_min, week_max = 0, 1
    if weather:
        hourly, forecast = get_hourly_and_forecast(
            weather["lat"], weather["lon"], weather["timezone_offset"]
        )
        if hourly:
            today_temps = [weather["temp"], *(slot["temp"] for slot in hourly[:6])]
            weather["temp_min"] = min(weather["temp_min"], *today_temps)
            weather["temp_max"] = max(weather["temp_max"], *today_temps)
        aqi = get_air_quality(weather["lat"], weather["lon"])
        if forecast:
            week_min = min(day["temp_min"] for day in forecast)
            week_max = max(day["temp_max"] for day in forecast)
    return {
        "weather": weather,
        "hourly": hourly,
        "forecast": forecast,
        "aqi": aqi,
        "week_min": week_min,
        "week_max": week_max,
        "error": error,
    }


def is_public_ip(addr):
    if not addr:
        return False
    try:
        ip_obj = ipaddress.ip_address(addr.split("%")[0])
        return not (ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_reserved or ip_obj.is_link_local)
    except ValueError:
        return False


def detect_location_by_ip(remote_addr=None):
    cache_key = remote_addr if is_public_ip(remote_addr) else "local"
    now = time.time()
    cached = _geo_cache.get(cache_key)
    if cached and now < cached["expires"]:
        return cached["coords"]

    target_ip = remote_addr if is_public_ip(remote_addr) else ""
    providers = [
        (f"https://ipwho.is/{target_ip}", lambda d: d.get("success") and (d.get("latitude"), d.get("longitude"))),
        (f"http://ip-api.com/json/{target_ip}?fields=status,lat,lon", lambda d: d.get("status") == "success" and (d.get("lat"), d.get("lon"))),
    ]

    for url, extractor in providers:
        try:
            resp = session.get(url, timeout=3)
            resp.raise_for_status()
            coords = extractor(resp.json())
            if coords and coords[0] is not None and coords[1] is not None:
                lat_lon = (float(coords[0]), float(coords[1]))
                _geo_cache[cache_key] = {"coords": lat_lon, "expires": now + 300}
                return lat_lon
        except (requests.RequestException, ValueError):
            continue
        except Exception:
            app.logger.warning("IP location lookup failed", exc_info=True)
            continue
    return None


@app.route("/", methods=["GET", "POST"])
def home():
    city = ""
    if request.method == "POST":
        city = request.form.get("city", "").strip()
    elif request.args.get("city"):
        city = request.args.get("city", "").strip()

    if city:
        try:
            weather_data = get_current_weather(city=city)
            context = page_context(weather_data)
            send_to_n8n(weather_data)
            return render_template("index.html", **context)

        except requests.exceptions.HTTPError:
            return render_template("index.html", **page_context(error="City not found. Try another search."))

        except requests.exceptions.ConnectionError:
            return render_template("index.html", **page_context(error="No internet connection."))

        except requests.exceptions.Timeout:
            return render_template("index.html", **page_context(error="The weather request timed out. Please try again."))

        except RuntimeError as error:
            return render_template("index.html", **page_context(error=str(error)))

        except Exception:
            app.logger.exception("Weather request failed")
            return render_template("index.html", **page_context(error="Something went wrong. Please try again."))

    # Automatically detect user location on initial load (works on LAN HTTP as well as HTTPS)
    coords = detect_location_by_ip(request.headers.get("X-Forwarded-For", request.remote_addr))
    if coords and API_KEY:
        try:
            weather_data = get_current_weather(lat=coords[0], lon=coords[1])
            return render_template("index.html", **page_context(weather_data))
        except Exception:
            app.logger.warning("Auto-detected location weather lookup failed", exc_info=True)

    return render_template("index.html", **page_context())


@app.route("/auto-location")
def auto_location():
    _geo_cache.clear()
    coords = detect_location_by_ip(request.headers.get("X-Forwarded-For", request.remote_addr))
    if not coords:
        return render_template("index.html", **page_context(error="Unable to detect your location automatically. Please search or click on the map."))
    try:
        weather_data = get_current_weather(lat=coords[0], lon=coords[1])
        return render_template("index.html", **page_context(weather_data))
    except Exception:
        app.logger.exception("Auto-location weather request failed")
        return render_template("index.html", **page_context(error="Unable to fetch weather for your detected location."))


@app.route("/location")
def location():
    lat, lon = request.args.get("lat"), request.args.get("lon")
    if not lat or not lon:
        return render_template("index.html", **page_context(error="Location coordinates are missing.")), 400
    try:
        weather_data = get_current_weather(lat=lat, lon=lon)
        return render_template("index.html", **page_context(weather_data))
    except Exception:
        app.logger.exception("Location weather request failed")
        return render_template("index.html", **page_context(error="Unable to fetch weather for your location."))


@app.route("/tile/<layer>/<int:z>/<int:x>/<int:y>.png")
def weather_tile(layer, z, x, y):
    allowed_layers = {"clouds_new", "precipitation_new", "temp_new", "wind_new"}
    if layer not in allowed_layers or not API_KEY:
        return Response(status=204)
    try:
        resp = session.get(
            TILE_URL.format(layer=layer, z=z, x=x, y=y),
            params={"appid": API_KEY},
            timeout=5,
        )
        resp.raise_for_status()
        return Response(resp.content, mimetype="image/png")
    except requests.RequestException:
        return Response(status=204)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
