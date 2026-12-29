// Data sintética exclusiva de QA. Nunca representa una cuenta ni datos personales.
const date = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return { iso: `${y}-${m}-${day}`, weekday: (d.getDay() + 6) % 7 };
};
const yesterday = date(-1);
const today = date(0);

const series = (id, title, status, kind, premiere, weekday, days) => ({
  id, title, kind, category: "QA", premiere, premiereNote: null, continuing: false,
  airDay: weekday, studio: "Estudio de prueba", platform: "Crunchyroll",
  director: "QA", notes: "Obra sintética para pruebas locales.", hype: 100,
  status, days, block: "tarde", totalEpisodes: 12, startEpisode: 1,
  themes: [], parts: [], anilistId: null, malId: null, streamUrl: null,
  cover: null, delays: [], isNew: true, discardReason: null, custom: true,
});

export const state = {
  version: 1,
  series: [
    series("qa-pending", "QA Serie Pendiente", "plan", "finalizado", yesterday.iso, yesterday.weekday, [yesterday.weekday]),
    series("qa-today", "QA Serie del Día", "plan", "finalizado", today.iso, today.weekday, [today.weekday]),
    series("qa-bank", "QA Serie en banca", "banca", "simulcast", today.iso, today.weekday, []),
  ],
  films: [{
    id: "qa-ova", title: "QA OVA", type: "ova", studio: "Estudio de prueba",
    director: "QA", notes: "Obra sintética para pruebas locales.", platform: "Cines",
    cover: null, releaseDate: today.iso, url: null, watched: false, date: null,
  }],
  watched: {},
  settings: { weekdayTotal: 4, finishedPerDay: 1, weekendPerBlock: 4, liveActionPerDay: 1 },
  lastSeasonCheck: "QA",
  ratings: {},
  notificationSettings: { enabled: false, beforeMinutes: 30, afterMinutes: 15, dailyHour: 20, dailyMinute: 0, quietStart: 23, quietEnd: 7 },
  catchUp: null,
  personalPreferences: {},
};
