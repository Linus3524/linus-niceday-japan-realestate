// Open-Meteo 的 WMO 天氣代碼 → 日文描述＋對應圖示（全站同一份）。
// 圖示用 lucide 線條圖示，與網站其他圖示同風格；晴天類在夜間換成月亮。
// kind 決定 hover 微動畫（見 index.css「右側時鐘的天氣圖示」）。
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudMoon,
  CloudMoonRain,
  CloudRain,
  CloudRainWind,
  CloudSnow,
  CloudSun,
  CloudSunRain,
  Moon,
  MoonStar,
  Snowflake,
  Sun,
  type LucideIcon,
} from "lucide-react";

export type WeatherKind =
  | "sun" | "moon" | "partly" | "cloud" | "fog"
  | "drizzle" | "rain" | "storm-rain" | "shower" | "hail"
  | "snow" | "heavy-snow" | "thunder";

interface WeatherEntry {
  desc: string;
  day: LucideIcon;
  night?: LucideIcon;
  kind: WeatherKind;
}

// 一個代碼一列，方便對照 Open-Meteo 文件（https://open-meteo.com/en/docs 的 WMO Weather interpretation codes）
export const WEATHER_CODES: Record<number, WeatherEntry> = {
  0: { desc: "快晴", day: Sun, night: MoonStar, kind: "sun" },
  1: { desc: "晴れ", day: Sun, night: Moon, kind: "sun" },
  2: { desc: "晴れ時々曇り", day: CloudSun, night: CloudMoon, kind: "partly" },
  3: { desc: "曇り", day: Cloud, kind: "cloud" },
  45: { desc: "霧", day: CloudFog, kind: "fog" },
  48: { desc: "霧氷", day: CloudFog, kind: "fog" },
  51: { desc: "霧雨", day: CloudDrizzle, kind: "drizzle" },
  53: { desc: "霧雨", day: CloudDrizzle, kind: "drizzle" },
  55: { desc: "霧雨", day: CloudDrizzle, kind: "drizzle" },
  56: { desc: "着氷性の霧雨", day: CloudDrizzle, kind: "drizzle" },
  57: { desc: "着氷性の霧雨", day: CloudDrizzle, kind: "drizzle" },
  61: { desc: "小雨", day: CloudDrizzle, kind: "drizzle" },
  63: { desc: "雨", day: CloudRain, kind: "rain" },
  65: { desc: "大雨", day: CloudRainWind, kind: "storm-rain" },
  66: { desc: "着氷性の雨", day: CloudHail, kind: "hail" },
  67: { desc: "着氷性の雨", day: CloudHail, kind: "hail" },
  71: { desc: "小雪", day: CloudSnow, kind: "snow" },
  73: { desc: "雪", day: CloudSnow, kind: "snow" },
  75: { desc: "大雪", day: Snowflake, kind: "heavy-snow" },
  77: { desc: "霧雪", day: CloudSnow, kind: "snow" },
  80: { desc: "にわか雨", day: CloudSunRain, night: CloudMoonRain, kind: "shower" },
  81: { desc: "にわか雨", day: CloudSunRain, night: CloudMoonRain, kind: "shower" },
  82: { desc: "激しいにわか雨", day: CloudRainWind, kind: "storm-rain" },
  85: { desc: "にわか雪", day: CloudSnow, kind: "snow" },
  86: { desc: "にわか雪", day: CloudSnow, kind: "snow" },
  95: { desc: "雷雨", day: CloudLightning, kind: "thunder" },
  96: { desc: "雷雨(雹)", day: CloudLightning, kind: "thunder" },
  99: { desc: "激しい雷雨", day: CloudLightning, kind: "thunder" },
};

export function describeWeather(code: number, isDay = true) {
  const entry = WEATHER_CODES[code];
  if (!entry) return { desc: "—", Icon: Cloud, kind: "cloud" as WeatherKind };
  return { desc: entry.desc, Icon: (!isDay && entry.night) || entry.day, kind: entry.kind };
}
