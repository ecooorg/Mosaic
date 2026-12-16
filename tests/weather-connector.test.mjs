import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchWeatherEvidence, timezoneOffsetSeconds } from '../server/weatherConnector.ts';

test('weather connector resolves the local timezone offset across standard and daylight time', () => {
  assert.equal(timezoneOffsetSeconds('Europe/Zurich', Date.parse('2026-01-15T12:00:00Z')), 3600);
  assert.equal(timezoneOffsetSeconds('Europe/Zurich', Date.parse('2026-07-15T12:00:00Z')), 7200);
  assert.equal(timezoneOffsetSeconds('Invalid/Zone', Date.now()), 0);
});

test('weather connector starts Open-Meteo and MET Norway concurrently after geocoding', async () => {
  let started = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.includes('geocoding-api.open-meteo.com')) {
      return { ok: true, status: 200, json: async () => ({ results: [{ name: 'Concurrency Fixture', country_code: 'CH', latitude: 46.8, longitude: 9.5, timezone: 'Europe/Zurich' }] }) };
    }
    started++;
    await gate;
    if (target.includes('api.open-meteo.com')) {
      return { ok: true, status: 200, json: async () => ({
        utc_offset_seconds: 3600,
        current: { time: '2026-01-15T13:00', temperature_2m: 2, apparent_temperature: 1, wind_speed_10m: 4, precipitation: 0, weather_code: 1 },
        daily: { time: ['2026-01-15'], temperature_2m_min: [-1], temperature_2m_max: [4], precipitation_sum: [0], precipitation_probability_max: [0], weather_code: [1] },
      }) };
    }
    return { ok: true, status: 200, json: async () => ({
      properties: { timeseries: [{ time: '2026-01-15T12:00:00Z', data: { instant: { details: { air_temperature: 2, wind_speed: 1 } } } }] },
    }) };
  };
  const pending = fetchWeatherEvidence({ place: 'Concurrency Fixture ' + Date.now(), country: 'CH', units: 'metric', fetchImpl, now: Date.now(), timeoutMs: 1000 });
  await new Promise((resolve) => setTimeout(resolve, 10));
  const startedBeforeRelease = started;
  release();
  const result = await pending;
  assert.equal(startedBeforeRelease, 2, 'both forecast providers must be in flight before either returns');
  assert.deepEqual(result?.providers.sort(), ['met-no', 'open-meteo']);
});
