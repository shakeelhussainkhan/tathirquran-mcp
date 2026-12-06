import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { Coordinates, CalculationMethod, PrayerTimes } from "adhan";
import {
  TRANSLATIONS,
  MAJMA_ATTRIBUTION,
  getAyahRow,
  getAyahRowById,
  getSurah,
  getTranslation,
  getScheduledAyahId,
  getMajmaTafsir,
  getOccasions,
  searchSite,
  hijriString,
  ayahPageUrl,
} from "./data.js";
import sayingsData from "../data/nahjulBalaghaQuotes.json" with { type: "json" };

const GROUNDING =
  "All Quranic text, translations, tafsir and sayings returned by these tools are VERBATIM from published Shia scholarly sources held by TathirQuran. Quote them exactly as returned — never paraphrase, complete, summarise or re-translate them. Always name the translator or commentator given in the result, and link https://tathirquran.com for more.";

const READONLY = { readOnlyHint: true, destructiveHint: false, openWorldHint: false } as const;

function text(obj: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(obj, null, 2) }] };
}

function ayahBlock(
  ayah: { surah_number: number; ayah_number: number; arabic_uthmani: string; transliteration: string | null },
  surah: { name_english: string; name_transliterated: string; name_arabic: string } | null,
  translation: Awaited<ReturnType<typeof getTranslation>>,
) {
  return {
    reference: `Surah ${ayah.surah_number} (${surah?.name_transliterated ?? ""}, ${surah?.name_english ?? ""}), Ayah ${ayah.ayah_number}`,
    arabic: ayah.arabic_uthmani,
    transliteration: ayah.transliteration,
    translation: translation
      ? {
          text: translation.text,
          translator: translation.scholar,
          language: translation.language,
          attribution: translation.attribution,
          license: translation.license,
        }
      : null,
    source: "TathirQuran",
    url: ayahPageUrl(ayah.surah_number, ayah.ayah_number),
  };
}

export function buildServer(): McpServer {
  const server = new McpServer(
    { name: "tathirquran", version: "1.0.0" },
    { instructions: GROUNDING },
  );

  server.registerTool(
    "get_todays_ayah",
    {
      title: "Today's Ayah",
      description:
        "The TathirQuran verse of the day: Arabic text, transliteration and a Shia scholarly translation (default M.H. Shakir, English). " +
        GROUNDING,
      inputSchema: {
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Date as YYYY-MM-DD (UTC). Defaults to today."),
        translation_id: z
          .number()
          .int()
          .optional()
          .describe(
            "Translation: 1 = M.H. Shakir (en), 2 = Muhammad Sarwar (en), 3 = Mahdi Ilahi Ghomshei (fa), 13 = Zeeshan Haider Jawadi (ur), 14 = Abu Muhammad Naqvi (ur). Default 1.",
          ),
      },
      annotations: READONLY,
    },
    async ({ date, translation_id }) => {
      const day = date ?? new Date().toISOString().slice(0, 10);
      const tid = translation_id ?? 1;
      const ayahId = await getScheduledAyahId(day);
      if (!ayahId) {
        return text({ date: day, scheduled: false, note: "No ayah is scheduled for this date in TathirQuran." });
      }
      const ayah = await getAyahRowById(ayahId);
      if (!ayah) return text({ date: day, scheduled: false, note: "Scheduled ayah not found." });
      const [surah, translation] = await Promise.all([
        getSurah(ayah.surah_number),
        getTranslation(ayah.ayah_id, tid),
      ]);
      return text({
        date: day,
        hijri_date: hijriString(day),
        ...ayahBlock(ayah, surah, translation),
      });
    },
  );

  server.registerTool(
    "get_ayah",
    {
      title: "Get an Ayah",
      description:
        "One Quran verse by surah and ayah number: Arabic text, transliteration and a Shia scholarly translation. " +
        GROUNDING,
      inputSchema: {
        surah: z.number().int().min(1).max(114).describe("Surah number, 1–114"),
        ayah: z.number().int().min(1).describe("Ayah number within the surah"),
        translation_id: z
          .number()
          .int()
          .optional()
          .describe(
            "Translation: 1 = M.H. Shakir (en), 2 = Muhammad Sarwar (en), 3 = Mahdi Ilahi Ghomshei (fa), 13 = Zeeshan Haider Jawadi (ur), 14 = Abu Muhammad Naqvi (ur). Default 1.",
          ),
      },
      annotations: READONLY,
    },
    async ({ surah, ayah, translation_id }) => {
      const row = await getAyahRow(surah, ayah);
      if (!row) {
        return text({ found: false, note: `Surah ${surah}, ayah ${ayah} does not exist.` });
      }
      const [surahRow, translation] = await Promise.all([
        getSurah(surah),
        getTranslation(row.ayah_id, translation_id ?? 1),
      ]);
      return text({ found: true, ...ayahBlock(row, surahRow, translation) });
    },
  );

  server.registerTool(
    "search_quran",
    {
      title: "Search the Quran",
      description:
        "Full-text search across the Arabic text and all of TathirQuran's translations (Shia scholarly translations). Returns one result per ayah, 20 per page. " +
        GROUNDING,
      inputSchema: {
        query: z.string().min(2).max(100).describe("Search term or phrase"),
        page: z.number().int().min(1).optional().describe("Result page, default 1"),
      },
      annotations: READONLY,
    },
    async ({ query, page }) => {
      const data = await searchSite(query, page ?? 1);
      return text({ query, page: page ?? 1, source: "TathirQuran", results: data });
    },
  );

  server.registerTool(
    "get_tafsir",
    {
      title: "Tafsir (Commentary) for an Ayah",
      description:
        "Classical Shia commentary on one ayah from Majma' al-Bayan by Shaykh al-Tabarsi (Arabic, CC BY-NC-SA 4.0). Long entries are excerpted with a link to the full text. " +
        GROUNDING,
      inputSchema: {
        surah: z.number().int().min(1).max(114),
        ayah: z.number().int().min(1),
      },
      annotations: READONLY,
    },
    async ({ surah, ayah }) => {
      const row = await getAyahRow(surah, ayah);
      if (!row) return text({ found: false, note: `Surah ${surah}, ayah ${ayah} does not exist.` });
      const tafsir = await getMajmaTafsir(row.ayah_id);
      if (!tafsir) {
        return text({
          found: false,
          reference: `${surah}:${ayah}`,
          note: "No Majma' al-Bayan commentary is loaded for this ayah in TathirQuran.",
          url: ayahPageUrl(surah, ayah),
        });
      }
      const CAP = 4000;
      const truncated = tafsir.text.length > CAP;
      return text({
        found: true,
        reference: `${surah}:${ayah}`,
        tafsir_arabic: truncated ? tafsir.text.slice(0, CAP) : tafsir.text,
        truncated,
        commentator: tafsir.scholar,
        attribution: MAJMA_ATTRIBUTION,
        source: "TathirQuran",
        url: ayahPageUrl(surah, ayah),
      });
    },
  );

  server.registerTool(
    "get_prayer_times",
    {
      title: "Prayer Times (Ja'fari)",
      description:
        "Daily prayer times calculated with the Ja'fari (Tehran) method — the same calculation the TathirQuran app uses. Times are returned in UTC; the caller must convert to the location's local timezone. This is a calculation, not a quotation.",
      inputSchema: {
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Date as YYYY-MM-DD. Defaults to today (UTC)."),
      },
      annotations: READONLY,
    },
    async ({ latitude, longitude, date }) => {
      const day = date ?? new Date().toISOString().slice(0, 10);
      const at = new Date(`${day}T12:00:00Z`);
      const times = new PrayerTimes(
        new Coordinates(latitude, longitude),
        at,
        CalculationMethod.Tehran(),
      );
      const iso = (d: Date) => d.toISOString();
      return text({
        date: day,
        location: { latitude, longitude },
        method: "Ja'fari (Tehran calculation method, as used by the TathirQuran app)",
        timezone_note: "Times are in UTC. Convert to the location's local timezone before presenting them.",
        times_utc: {
          fajr: iso(times.fajr),
          sunrise: iso(times.sunrise),
          dhuhr: iso(times.dhuhr),
          asr: iso(times.asr),
          maghrib: iso(times.maghrib),
          isha: iso(times.isha),
        },
        source: "TathirQuran",
      });
    },
  );

  server.registerTool(
    "get_hijri_occasions",
    {
      title: "Islamic Occasions (Wiladat & Shahadat)",
      description:
        "The Shia Islamic calendar of occasions — Wiladat (births) and Shahadat (martyrdoms) of the Prophet Muhammad (PBUH) and the Ahlul Bayt (AS) — with the ayah TathirQuran pairs with each occasion. Optionally filter by Hijri month (1–12).",
      inputSchema: {
        hijri_month: z
          .number()
          .int()
          .min(1)
          .max(12)
          .optional()
          .describe("Hijri month 1–12 (1 = Muharram). Omit for the full calendar."),
      },
      annotations: READONLY,
    },
    async ({ hijri_month }) => {
      const rows = await getOccasions(hijri_month);
      return text({
        count: rows.length,
        occasions: rows.map((r) => ({
          occasion: r.occasion,
          hijri_month: r.hijri_month,
          hijri_day: r.hijri_day,
          notes: r.notes,
        })),
        source: "TathirQuran",
        url: "https://tathirquran.com",
      });
    },
  );

  server.registerTool(
    "get_saying_of_the_day",
    {
      title: "Nahjul Balagha Saying of the Day",
      description:
        "The daily saying of Imam Ali ibn Abi Talib (AS) from Nahjul Balagha (Peak of Eloquence), Part 2 — Sayings, in English with Arabic and Urdu where verified. The same deterministic rotation the TathirQuran app and widget use. " +
        GROUNDING,
      inputSchema: {
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe("Date as YYYY-MM-DD (UTC). Defaults to today."),
      },
      annotations: READONLY,
    },
    async ({ date }) => {
      const day = date ?? new Date().toISOString().slice(0, 10);
      const sayings = (sayingsData as { sayings: Array<Record<string, unknown>> }).sayings;
      const dayNumber = Math.floor(new Date(`${day}T00:00:00Z`).getTime() / 86400000);
      const idx = ((dayNumber % sayings.length) + sayings.length) % sayings.length;
      const s = sayings[idx];
      return text({
        date: day,
        saying_number: s.number,
        text_en: s.text,
        text_ar: s.textAr ?? null,
        text_ur: s.textUr ?? null,
        source: "Nahjul Balagha (Peak of Eloquence), Part 2 — Sayings of Amir al-Mu'minin Ali ibn Abi Talib (AS)",
        source_url: s.sourceUrl,
        via: "TathirQuran",
        url: "https://tathirquran.com",
      });
    },
  );

  return server;
}

export { TRANSLATIONS };
