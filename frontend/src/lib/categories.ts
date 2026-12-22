import type { EventCategory } from "./types";

export interface CategoryMeta {
  key: EventCategory;
  label: string;
  pluralLabel: string;
  shortTag: string;
  posterGradient: string;
  accentGlow: string;
  badgeClass: string;
  tagline: string;
}

export const CATEGORY_LIST: EventCategory[] = [
  "CONCERT",
  "COMEDY",
  "SPORTS",
  "MOVIE",
  "THEATRE",
  "TECH",
  "OTHER",
];

export const CATEGORY_META: Record<EventCategory, CategoryMeta> = {
  CONCERT: {
    key: "CONCERT",
    label: "Concert",
    pluralLabel: "Concerts & Music",
    shortTag: "Music",
    posterGradient: "from-rose-600 via-fuchsia-700 to-slate-950",
    accentGlow: "bg-pink-400/30",
    badgeClass: "bg-rose-500/20 text-rose-100 border-rose-300/30",
    tagline: "LIVE MUSIC",
  },
  COMEDY: {
    key: "COMEDY",
    label: "Comedy",
    pluralLabel: "Comedy Shows",
    shortTag: "Comedy",
    posterGradient: "from-amber-500 via-orange-600 to-slate-950",
    accentGlow: "bg-yellow-300/30",
    badgeClass: "bg-amber-500/20 text-amber-100 border-amber-300/30",
    tagline: "STAND-UP",
  },
  SPORTS: {
    key: "SPORTS",
    label: "Sports",
    pluralLabel: "Live Sports",
    shortTag: "Sports",
    posterGradient: "from-emerald-500 via-teal-700 to-slate-950",
    accentGlow: "bg-emerald-300/30",
    badgeClass: "bg-emerald-500/20 text-emerald-100 border-emerald-300/30",
    tagline: "MATCHDAY",
  },
  MOVIE: {
    key: "MOVIE",
    label: "Movie",
    pluralLabel: "Movies",
    shortTag: "Movies",
    posterGradient: "from-red-600 via-rose-800 to-slate-950",
    accentGlow: "bg-rose-400/30",
    badgeClass: "bg-red-500/20 text-red-100 border-red-300/30",
    tagline: "CINEMA",
  },
  THEATRE: {
    key: "THEATRE",
    label: "Theatre",
    pluralLabel: "Theatre & Arts",
    shortTag: "Theatre",
    posterGradient: "from-purple-600 via-violet-800 to-slate-950",
    accentGlow: "bg-purple-300/30",
    badgeClass: "bg-purple-500/20 text-purple-100 border-purple-300/30",
    tagline: "STAGE",
  },
  TECH: {
    key: "TECH",
    label: "Tech",
    pluralLabel: "Tech & Workshops",
    shortTag: "Tech",
    posterGradient: "from-sky-500 via-indigo-700 to-slate-950",
    accentGlow: "bg-cyan-300/30",
    badgeClass: "bg-sky-500/20 text-sky-100 border-sky-300/30",
    tagline: "SUMMIT",
  },
  OTHER: {
    key: "OTHER",
    label: "Event",
    pluralLabel: "More Events",
    shortTag: "Event",
    posterGradient: "from-slate-600 via-slate-800 to-slate-950",
    accentGlow: "bg-slate-300/25",
    badgeClass: "bg-slate-500/20 text-slate-100 border-slate-300/30",
    tagline: "LIVE EVENT",
  },
};

export function normalizeCategory(value?: string | null): EventCategory {
  if (!value) {
    return "OTHER";
  }
  const upper = value.toUpperCase();
  if (upper in CATEGORY_META) {
    return upper as EventCategory;
  }
  return "OTHER";
}

export function getCategoryMeta(value?: string | null): CategoryMeta {
  return CATEGORY_META[normalizeCategory(value)];
}

export function extractCity(venue: string): string {
  const parts = venue.split(",");
  if (parts.length > 1) {
    const last = parts[parts.length - 1].trim();
    if (last) {
      return last;
    }
  }
  return venue.trim();
}

export function getPosterMonogram(title: string): string {
  const cleaned = title.replace(/[^A-Za-z0-9\s]/g, "").trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return "BI";
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

const seededPosters = new Map<string, string>([
  ["the last orbit", "/images/events/orbit.svg"],
  ["arijit singh live in concert", "/images/concert-arena.webp"],
  ["coldplay: music of the spheres", "/images/events/coldplay.webp"],
  ["prateek kuhad — silhouettes tour", "/images/concert-indie.webp"],
  ["diljit dosanjh — dil-luminati", "/images/events/diljit.webp"],
  ["anuv jain — acoustic evenings", "/images/events/anuv.webp"],
  ["zakir khan — papa yaar live", "/images/comedy-standup.webp"],
  ["samay raina unfiltered", "/images/events/samay.webp"],
  ["abhishek upmanyu — toxic", "/images/events/upmanyu.webp"],
  ["kenny sebastian — professor of tomfoolery", "/images/events/kenny.webp"],
  ["anubhav singh bassi — kisi ko batana mat", "/images/events/bassi.webp"],
  ["rcb vs csk — t20 derby", "/images/sports-cricket.webp"],
  ["mumbai indians vs kkr", "/images/events/mumbai-kkr.webp"],
  ["sunrisers vs delhi capitals", "/images/events/sunrisers-delhi.webp"],
  ["pro kabaddi — bengaluru bulls home leg", "/images/events/kabaddi.webp"],
  ["mughal-e-azam: the musical", "/images/events/mughal.webp"],
  ["hamilton — touring showcase", "/images/events/hamilton.webp"],
  ["the phantom of the opera — gala", "/images/theatre-musical.webp"],
  ["mahabharata: an epic retelling", "/images/events/mahabharata.webp"],
  ["spring boot & microservices live", "/images/events/spring-boot.webp"],
  ["kafka & distributed systems summit", "/images/events/kafka.webp"],
  ["ai builders night & demo day", "/images/tech-summit.webp"],
  ["cloud native & kubernetes con", "/images/events/kubernetes.webp"],
]);

export function getEventPosterImage(title: string, category?: string | null): string {
  const lower = title.trim().toLowerCase();
  const poster = seededPosters.get(lower);
  if (poster) return poster;
  const normalized = normalizeCategory(category);

  if (normalized === "CONCERT") {
    if (lower.includes("prateek") || lower.includes("anuv") || lower.includes("acoustic")) {
      return "/images/concert-indie.webp";
    }
    return "/images/concert-arena.webp";
  }
  if (normalized === "COMEDY") {
    return "/images/comedy-standup.webp";
  }
  if (normalized === "SPORTS") {
    return "/images/sports-cricket.webp";
  }
  if (normalized === "THEATRE" || normalized === "MOVIE") {
    return "/images/theatre-musical.webp";
  }
  if (normalized === "TECH") {
    return "/images/tech-summit.webp";
  }
  return "/images/concert-arena.webp";
}
