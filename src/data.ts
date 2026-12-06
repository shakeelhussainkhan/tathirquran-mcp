/**
 * Data layer for the TathirQuran MCP server.
 *
 * Everything is read from the same public sources the TathirQuran app and
 * website use: the project's Supabase REST API (anon key, read-only public
 * rows) and the website's own public search API. All religious text is
 * served VERBATIM from the database — never generated, paraphrased or
 * completed here.
 */

const SUPABASE_URL =
  process.env.SUPABASE_URL ?? "https://usabpihmtlogffdnbexj.supabase.co";
// Read at call time (not module load) so Cloudflare Workers bindings apply.
function anonKey(): string {
  return process.env.SUPABASE_ANON_KEY ?? "";
}
const SITE = "https://tathirquran.com";

export const TRANSLATIONS: Record<
  number,
  { scholar: string; language: string; note: string }
> = {
  1: { scholar: "M.H. Shakir", language: "en", note: "English" },
  2: { scholar: "Muhammad Sarwar", language: "en", note: "English" },
  3: { scholar: "Mahdi Ilahi Ghomshei", language: "fa", note: "Persian" },
  13: { scholar: "Syed Zeeshan Haider Jawadi", language: "ur", note: "Urdu" },
  14: { scholar: "Syed Abu Muhammad Naqvi", language: "ur", note: "Urdu" },
};

/** Majma' al-Bayan (Tabarsi) — the only tafsir served in v1 (CC BY-NC-SA 4.0). */
export const MAJMA_SCHOLAR = "الطبرسي — مجمع البيان";
export const MAJMA_ATTRIBUTION =
  "Majma' al-Bayan fi Tafsir al-Qur'an by Shaykh al-Tabarsi (Arabic), via OpenITI, CC BY-NC-SA 4.0";

async function rest<T>(path: string): Promise<T[]> {
  const key = anonKey();
  if (!key) throw new Error("SUPABASE_ANON_KEY is not configured");
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`Supabase REST ${res.status} for ${path}`);
  return (await res.json()) as T[];
}

export interface AyahRow {
  ayah_id: number;
  surah_number: number;
  ayah_number: number;
  arabic_uthmani: string;
  transliteration: string | null;
  juz_number: number | null;
}

export interface SurahRow {
  surah_number: number;
  name_arabic: string;
  name_english: string;
  name_transliterated: string;
}

export async function getAyahRow(
  surah: number,
  ayah: number,
): Promise<AyahRow | null> {
  const rows = await rest<AyahRow>(
    `ayahs?select=*&surah_number=eq.${surah}&ayah_number=eq.${ayah}&limit=1`,
  );
  return rows[0] ?? null;
}

export async function getAyahRowById(id: number): Promise<AyahRow | null> {
  const rows = await rest<AyahRow>(`ayahs?select=*&ayah_id=eq.${id}&limit=1`);
  return rows[0] ?? null;
}

export async function getSurah(number: number): Promise<SurahRow | null> {
  const rows = await rest<SurahRow>(
    `surahs?select=*&surah_number=eq.${number}&limit=1`,
  );
  return rows[0] ?? null;
}

export interface TranslationResult {
  text: string;
  scholar: string;
  language: string;
  attribution: string;
  license: string;
}

export async function getTranslation(
  ayahId: number,
  translationId: number,
): Promise<TranslationResult | null> {
  const rows = await rest<{ text: string }>(
    `ayah_translations?select=text&ayah_id=eq.${ayahId}&translation_id=eq.${translationId}&limit=1`,
  );
  if (!rows[0]) return null;
  const meta = await rest<{
    scholar_name: string;
    language_code: string;
    attribution_text: string | null;
    license_type: string | null;
  }>(
    `translations?select=scholar_name,language_code,attribution_text,license_type&translation_id=eq.${translationId}&limit=1`,
  );
  const m = meta[0];
  return {
    text: rows[0].text,
    scholar: m?.scholar_name ?? TRANSLATIONS[translationId]?.scholar ?? "Unknown",
    language: m?.language_code ?? TRANSLATIONS[translationId]?.language ?? "",
    attribution: m?.attribution_text ?? `Translation by ${m?.scholar_name ?? ""}`,
    license: m?.license_type ?? "",
  };
}

export async function getScheduledAyahId(
  dateISO: string,
): Promise<number | null> {
  const rows = await rest<{ ayah_id: number }>(
    `daily_schedule?select=ayah_id&schedule_date=eq.${dateISO}&limit=1`,
  );
  return rows[0]?.ayah_id ?? null;
}

export interface TafsirResult {
  text: string;
  scholar: string;
  language: string;
}

export async function getMajmaTafsir(
  ayahId: number,
): Promise<TafsirResult | null> {
  const scholar = encodeURIComponent(MAJMA_SCHOLAR);
  const rows = await rest<{ text: string; scholar: string; language_code: string }>(
    `tafsir?select=text,scholar,language_code&ayah_id=eq.${ayahId}&language_code=eq.ar&scholar=eq.${scholar}&limit=1`,
  );
  if (!rows[0]) return null;
  return {
    text: rows[0].text,
    scholar: "Shaykh al-Tabarsi — Majma' al-Bayan",
    language: rows[0].language_code,
  };
}

export interface OccasionRow {
  occasion: string;
  hijri_month: number;
  hijri_day: number;
  notes: string | null;
  priority: number;
}

export async function getOccasions(
  hijriMonth?: number,
): Promise<OccasionRow[]> {
  const filter = hijriMonth ? `&hijri_month=eq.${hijriMonth}` : "";
  return rest<OccasionRow>(
    `islamic_calendar_tags?select=occasion,hijri_month,hijri_day,notes,priority${filter}&order=hijri_month.asc,hijri_day.asc,priority.desc&limit=100`,
  );
}

export async function searchSite(
  query: string,
  page: number,
): Promise<unknown> {
  const res = await fetch(
    `${SITE}/api/search?q=${encodeURIComponent(query)}&page=${page}`,
  );
  if (!res.ok) throw new Error(`Site search failed (${res.status})`);
  return res.json();
}

export function hijriString(dateISO: string): string {
  try {
    const d = new Date(`${dateISO}T12:00:00Z`);
    return new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(d);
  } catch {
    return "";
  }
}

export function ayahPageUrl(surah: number, ayah: number): string {
  return `${SITE}/ayah/${surah}-${ayah}`;
}
