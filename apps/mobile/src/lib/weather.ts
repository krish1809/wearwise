import type { components } from "@wearwise/api-client";

type Weather = components["schemas"]["WeatherOut"];

/** Where the weather came from, in a few words. */
export function weatherSource({ source }: Weather): string {
  if (source === "forecast") return "Forecast";
  return source === "manual" ? "Your setting" : "By season";
}

/** The day's weather in a few words, as the website says it. */
export function weatherLine(weather: Weather): string {
  if (weather.feels_like === null) return "No forecast: going by the season";
  const temperature = `Feels like ${Math.round(weather.feels_like)}°`;
  const rain =
    weather.rain_chance === null
      ? ""
      : `, ${weather.rain_chance}% chance of rain`;
  return `${temperature}${rain}`;
}
