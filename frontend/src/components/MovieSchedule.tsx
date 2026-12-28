"use client";

import { Recommendations } from "./Recommendations";

import Image from "next/image";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { eventsApi } from "@/lib/api";
import { extractCity, getEventPosterImage } from "@/lib/categories";
import { cinemaGroups, movieSchedule } from "@/lib/cinema";
import { formatPrice } from "@/lib/format";
import type { EventResponse } from "@/lib/types";

const unique = (values: string[]) => Array.from(new Set(values));
const clock = new Intl.DateTimeFormat("en-IN", {hour: "numeric", minute: "2-digit"});
const date = new Intl.DateTimeFormat("en-IN", {weekday: "short", day: "numeric", month: "short"});

export function MovieSchedule() {
  const id = Number(useParams<{id:string}>().id);
  const browse = useSearchParams().get("browse") || "";
  const [now, setNow] = useState(Date.now);
  const [events, setEvents] = useState<EventResponse[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const data = await eventsApi.list();
        if (active) { setNow(Date.now()); setEvents(data); setError(false); }
      } catch {
        if (active) setError(true);
      } finally {
        pending = false;
      }
    }
    refresh();
    const timer = setInterval(refresh, 30000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  return <div className="space-y-5">
    <Link className="text-sm font-semibold text-rose-600 dark:text-rose-400" href={browse ? "/?" + browse : "/?category=MOVIE"}>← Back to shows</Link>
    {error && <p role="alert">Couldn’t refresh showtimes. <button className="underline" onClick={() => location.reload()}>Try again</button></p>}
    {events ? <Timetable now={now} key={id} events={events} id={id} browse={browse}/> : !error && <p>Loading cinemas…</p>}
    {events && <Recommendations similarTo={id} browse={browse} />}
  </div>;
}

function Timetable({events, id, browse, now}: {now: number; events: EventResponse[]; id: number; browse: string}) {
  const movie = events.find(event => event.id === id);
  const shows = movieSchedule(events, id, now);
  const cities = unique(shows.map(show => extractCity(show.venue)));
  const [chosenCity, pickCity] = useState(movie ? extractCity(movie.venue) : "");
  const city = cities.includes(chosenCity) ? chosenCity : cities[0];
  const local = shows.filter(show => extractCity(show.venue) === city);
  const days = unique(local.map(show => show.eventDate.slice(0,10)));
  const [chosenDay, pickDay] = useState(movie?.eventDate.slice(0,10) || "");
  const day = days.includes(chosenDay) ? chosenDay : days[0];
  const [language, pickLanguage] = useState("");
  const [format, pickFormat] = useState("");
  if (!movie?.screening) return <p>Movie unavailable.</p>;
  const {starring, trailer} = movie.screening;
  const cinemas = cinemaGroups(local, city, day, language, format);
  const languages = unique(local.map(show => show.screening!.language));
  const formats = unique(local.map(show => show.screening!.projection));
  function clear() { pickLanguage(""); pickFormat(""); }

  return <>
    <header className="relative isolate overflow-hidden rounded-3xl bg-slate-950 p-6 text-white sm:p-10">
      <Image unoptimized fill alt="" src={getEventPosterImage(movie.title, movie.category)} className="-z-20 object-cover object-center"/>
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-slate-950/85 to-slate-950/25"/>
      <div className="max-w-lg space-y-3">
        <p className="text-xs font-bold uppercase tracking-[.2em] text-rose-300">BookIt cinema</p>
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">{movie.title}</h1>
        <p className="text-sm leading-relaxed">{movie.description}</p>
        {starring && <p className="text-sm text-slate-200">Starring {starring}</p>}
        {trailer && <a className="inline-block rounded-full border px-4 py-2 text-sm" target="_blank" rel="noreferrer" href={trailer}>▶ Watch trailer</a>}
      </div>
    </header>
    {!shows.length ? <p>No upcoming screenings for this release.</p> : <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Choose a showtime</h2>
        <div className="flex flex-wrap gap-2">
          <select className="catalog-field" aria-label="City" value={city} onChange={e => {pickCity(e.target.value); clear();}}>
            {cities.map(value => <option key={value}>{value}</option>)}
          </select>
          <select className="catalog-field" aria-label="Language" value={language} onChange={e => pickLanguage(e.target.value)}>
            <option value="">All languages</option>
            {languages.map(value => <option key={value}>{value}</option>)}
          </select>
          <select className="catalog-field" aria-label="Format" value={format} onChange={e => pickFormat(e.target.value)}>
            <option value="">All formats</option>
            {formats.map(value => <option key={value}>{value}</option>)}
          </select>
        </div>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {days.map(value => <button key={value} aria-pressed={day === value} onClick={() => pickDay(value)}
          className="shrink-0 rounded-xl border border-slate-300 px-4 py-3 text-sm font-semibold aria-pressed:border-rose-600 aria-pressed:bg-rose-600 aria-pressed:text-white">
          {date.format(new Date(value + "T12:00:00"))}
        </button>)}
      </div>
      {!cinemas.size && <p>No matching shows. <button className="underline" onClick={clear}>Clear language and format</button></p>}
      {Array.from(cinemas, ([venue, row]) => <section key={venue} className="filter-panel grid gap-4 md:grid-cols-[30%_1fr]">
        <div>
          <h3 className="text-lg font-bold">{venue}</h3>
          <a className="text-sm underline" target="_blank" rel="noreferrer" href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(venue)}>Directions ↗</a>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {row.map(show => {
            const sold = show.availableSeats < 1;
            const low = show.availableSeats <= show.totalSeats / 4;
            const body = <>
              <strong className="block text-lg">{clock.format(new Date(show.eventDate))}</strong>
              <span className="block">{show.screening!.language} · {show.screening!.projection}</span>
              <span className="block">{show.screening!.auditorium} · From {formatPrice(show.price)}</span>
              <span className="mt-2 block font-semibold">{sold ? "Sold out · Join waitlist" : low ? show.availableSeats + " left" : "Available"}</span>
            </>;
            const style = "rounded-xl border p-3 text-center text-xs leading-5 ";
            return <Link key={show.id} href={{pathname: "/events/" + show.id, query: browse ? {browse} : {}}}
                className={style + "hover:shadow-md " + (low ? "border-amber-400 text-amber-800 dark:text-amber-300" : "border-emerald-500 text-emerald-800 dark:text-emerald-300")}>{body}</Link>;
          })}
        </div>
      </section>)}
    </>}
  </>;
}
