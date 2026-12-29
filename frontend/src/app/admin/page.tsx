"use client";

import { AttendanceMeter, useAttendance } from "@/components/Attendance";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ApiError, eventsApi } from "@/lib/api";
import { CATEGORY_LIST, CATEGORY_META, getCategoryMeta } from "@/lib/categories";
import { formatEventDate, formatPrice } from "@/lib/format";
import type { EventCategory, EventResponse } from "@/lib/types";

const PricingPanel = dynamic(() => import("@/components/PricingPanel"));

export default function AdminPage() {
  const { user, token, loading: authLoading } = useAuth();

  const attendance = useAttendance(user?.role === "ADMIN" ? token : null);
  const [events, setEvents] = useState<EventResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pricingId, setPricingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [venue, setVenue] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [totalSeats, setTotalSeats] = useState("100");
  const [price, setPrice] = useState("499");
  const [category, setCategory] = useState<EventCategory>("CONCERT");

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const data = await eventsApi.list();
      setEvents(data);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof ApiError ? err.message : "Failed to load events",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || user?.role !== "ADMIN") {
      return;
    }
    let active = true;

    async function fetchInitial() {
      try {
        const data = await eventsApi.list();
        if (active) {
          setEvents(data);
        }
      } catch (err) {
        if (active) {
          setFeedback({
            type: "error",
            text: err instanceof ApiError ? err.message : "Failed to load events",
          });
        }
      }
    }

    fetchInitial();
    return () => {
      active = false;
    };
  }, [authLoading, user]);

  async function handleCreateEvent(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      return;
    }
    setSubmitting(true);
    setFeedback(null);

    const fields = new FormData(e.currentTarget as HTMLFormElement);
    const value = (name: string) => String(fields.get(name) ?? "").trim();
    const normalizedDate = eventDate.length === 16 ? `${eventDate}:00` : eventDate;
    try {
      const created = await eventsApi.create(
        {
          title: title.trim(),
          description: description.trim() || undefined,
          venue: venue.trim(),
          eventDate: normalizedDate,
          totalSeats: Number(totalSeats),
          price: Number(price),
          category,
          screening: category === "MOVIE" ? {
            releaseKey: value("releaseKey"), language: value("language"),
            projection: value("projection"), auditorium: value("auditorium"),
            starring: value("starring") || undefined, trailer: value("trailer") || undefined,
          } : undefined,
        },
        token
      );
      setEvents((prev) => [created, ...prev]);
      setTitle("");
      setDescription("");
      setVenue("");
      setEventDate("");
      setTotalSeats("100");
      setPrice("499");
      setCategory("CONCERT");
      setFeedback({ type: "success", text: `Created event "${created.title}".` });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not create event",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(eventId: number, eventTitle: string) {
    if (!token) {
      return;
    }
    setDeletingId(eventId);
    setFeedback(null);
    try {
      await eventsApi.delete(eventId, token);
      setEvents((prev) => prev.filter((item) => item.id !== eventId));
      setFeedback({ type: "success", text: `Deleted event "${eventTitle}".` });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof ApiError ? err.message : "Could not delete event",
      });
    } finally {
      setDeletingId(null);
    }
  }

  if (authLoading) {
    return (
      <div className="h-64 animate-pulse rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
    );
  }

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">Admin sign in required</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Log in with an administrator account to create or remove events.
        </p>
        <Link
          href="/login?next=/admin"
          className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Log in
        </Link>
      </div>
    );
  }

  if (user.role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-amber-200 bg-amber-50 p-8 text-center dark:border-amber-900/60 dark:bg-amber-950/40">
        <h1 className="text-xl font-bold text-amber-900 dark:text-amber-200">Admin access only</h1>
        <p className="mt-2 text-sm text-amber-800 dark:text-amber-300">
          Your account ({user.email}) has the {user.role} role and cannot manage events.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          Back to events
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Admin Event Management
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Manage events and track attendance. Counts refresh every 15 seconds.
        </p>
        <Link href="/admin/analytics" className="mt-3 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500">
          View sales analytics →
        </Link>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-5 py-3.5 text-sm ${
            feedback.type === "success"
              ? "border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200"
              : "border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <form
          onSubmit={handleCreateEvent}
          className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Create event</h2>

          <div>
            <label htmlFor="title" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Title
            </label>
            <input
              id="title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Spring Boot Live"
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700"
            />
          </div>

          <div>
            <label htmlFor="category" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Category
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as EventCategory)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900"
            >
              {CATEGORY_LIST.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_META[cat].pluralLabel}
                </option>
              ))}
            </select>
          </div>

          {category === "MOVIE" && <fieldset className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
            <legend className="mb-2 font-semibold">Movie screening</legend>
            <p className="text-sm sm:col-span-2">Create one event per showtime. Reuse the title and release key for the same film. Enter the venue as Cinema, City.</p>
            {Object.entries({releaseKey: "Release key", language: "Language", projection: "Format", auditorium: "Screen", starring: "Cast (optional)", trailer: "YouTube trailer URL (optional)"}).map(([name,label]) =>
              <label key={name} className="text-sm">{label}
                <input name={name} className="catalog-field block w-full" required={!["starring","trailer"].includes(name)}
                  type={name === "trailer" ? "url" : "text"} pattern={name === "releaseKey" ? "[a-z0-9\\-]{1,80}" : undefined}
                  placeholder={name === "releaseKey" ? "last-orbit-2026" : undefined} />
              </label>)}
          </fieldset>}
          <div>
            <label htmlFor="venue" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Venue
            </label>
            <input
              id="venue"
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder={category === "MOVIE" ? "Lumen Cinemas, Bengaluru" : "Bengaluru Tech Hub"}
              pattern={category === "MOVIE" ? ".+,[^,]*[^,\\s][^,]*" : undefined}
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700"
            />
          </div>

          <div>
            <label htmlFor="eventDate" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Date &amp; time
            </label>
            <input
              id="eventDate"
              type="datetime-local"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="totalSeats" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Total seats
              </label>
              <input
                id="totalSeats"
                type="number"
                min={1}
                required
                value={totalSeats}
                onChange={(e) => setTotalSeats(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700"
              />
            </div>

            <div>
              <label htmlFor="price" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Price (INR)
              </label>
              <input
                id="price"
                type="number"
                min={0}
                step="0.01"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700"
              />
            </div>
          </div>

          <div>
            <label htmlFor="description" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Description (optional)
            </label>
            <textarea
              id="description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hands-on backend workshop..."
              className="w-full rounded-xl border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:opacity-60"
          >
            {submitting ? "Creating..." : "Publish event"}
          </button>
        </form>

        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Published Events ({events.length})
            </h2>
            <button
              type="button"
              onClick={loadEvents}
              disabled={loading}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {loading ? "Loading..." : "Refresh"}
            </button>
          </div>

          {events.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No events yet. Use the form to publish your first event.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {events.map((event) => (
                <div
                  key={event.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/events/${event.id}`}
                        className="font-semibold text-slate-900 hover:text-rose-600 dark:text-white dark:hover:text-rose-400"
                      >
                        {event.title}
                      </Link>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {getCategoryMeta(event.category).label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {event.venue} &middot; {formatEventDate(event.eventDate)}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {event.availableSeats}/{event.totalSeats} seats left &middot;{" "}
                      {formatPrice(event.price)}
                    </p>
                    <AttendanceMeter eventId={event.id} data={attendance} />
                    <Link className="mt-2 inline-block text-sm font-semibold text-indigo-600 dark:text-indigo-300"
                      href={`/entry?event=${event.id}`}>Check in guests →</Link>
                    <button type="button" className="ml-4 mt-2 text-sm font-semibold text-indigo-600 dark:text-indigo-300"
                      aria-expanded={pricingId === event.id}
                      onClick={() => setPricingId(pricingId === event.id ? null : event.id)}>
                      {pricingId === event.id ? "Close pricing" : "Manage pricing"}
                    </button>
                    {pricingId === event.id && <PricingPanel id={event.id} token={token}
                      onSaved={price => setEvents(list => list.map(item => item.id === event.id ? {...item, price} : item))} />}
                  </div>
                  <button
                    type="button"
                    disabled={deletingId === event.id}
                    onClick={() => handleDelete(event.id, event.title)}
                    className="shrink-0 rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/50"
                  >
                    {deletingId === event.id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
