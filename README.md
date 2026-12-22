# 🌦️ Weather Dashboard Pro

A modern, responsive weather dashboard built with **Python Flask** that provides real-time weather information, air quality updates, hourly forecasts, and a five-day weather forecast.

The application offers a clean user interface with interactive charts, location-based weather updates, and light/dark themes.

## ✨ Features

- 🌍 **City Search** – Search weather information for any city.
- 📍 **GPS Location** – Automatically detect weather using browser location.
- 🌡️ **Current Weather** – View temperature, humidity, wind speed, and weather conditions.
- 📊 **Hourly Forecast** – Interactive hourly temperature charts.
- 📅 **5-Day Forecast** – View upcoming weather conditions and temperature ranges.
- 🌫️ **Air Quality Index** – Monitor AQI and PM2.5 information.
- 🌅 **Daylight Information** – Visual daylight and sunlight tracking.
- 🌓 **Dark & Light Mode** – Switch between themes.
- 🌡️ **Temperature Toggle** – Switch between Celsius and Fahrenheit.
- 🕒 **Local Time** – Display the local time of searched cities.
- 📱 **Responsive Design** – Optimized for desktop, tablet, and mobile devices.
- 🔐 **Environment Variables** – Keep API credentials outside the source code.

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| Python | Backend programming |
| Flask | Web framework |
| HTML5 | Page structure |
| CSS3 | Styling and responsive design |
| JavaScript | Interactive functionality |
| Chart.js | Weather visualization |
| OpenWeather API | Weather information |

## 📸 Screenshots

Add your project screenshots here.

```text
screenshots/
├── dashboard.png
├── forecast.png
└── dark-mode.png
```

## 🚀 Installation & Setup

Follow these steps to run the project locally.

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Open the Project Folder

```bash
cd Weather-Dashboard
```

### 3. Create a Virtual Environment

```bash
python -m venv .venv
```

### 4. Activate Virtual Environment

**Windows:**

```bash
.venv\Scripts\activate
```

### 5. Install Dependencies

```bash
pip install -r requirements.txt
```

### 6. Configure Environment Variables

Create a `.env` file in the project root directory.

```env
OPENWEATHER_API_KEY=your_openweather_api_key
```

Get your API key from [OpenWeather](https://openweathermap.org/api).

### 7. Run the Application

```bash
python app.py
```

Open your browser and visit:

```text
http://127.0.0.1:5000
```

## 📁 Project Structure

```text
Weather-Dashboard/
│
├── app.py
├── templates/
│   └── index.html
│
├── static/
│   ├── css/
│   ├── js/
│   └── images/
│
├── requirements.txt
├── .env.example
├── .gitignore
└── README.md
```

*The structure above is illustrative; adjust it to match your actual project files.*

## 🔑 API Configuration

This project uses the OpenWeather API to retrieve weather information.

1. Create an account on OpenWeather.
2. Generate an API key.
3. Add the key to your `.env` file.
4. Restart the Flask application.

**Important:** Never upload your `.env` file or expose your API key on GitHub.

## 🔮 Future Improvements

- Weather notifications and alerts.
- More detailed weather analytics.
- Additional weather visualizations.
- Improved mobile experience.
- Weather history tracking.

## 👨‍💻 Author

**Mukul**

- GitHub: [@mukul30993-web](https://github.com/mukul30993-web)
- LinkedIn: [Mukul](https://www.linkedin.com/in/mukul-1947192b2/)

---

⭐ If you like this project, consider giving it a star!
