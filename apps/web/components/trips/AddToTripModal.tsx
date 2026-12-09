"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CheckCircle2, LogIn } from "lucide-react";
import type { AttractionSummary, TripDetail } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Modal } from "@/components/ui/Modal";

interface AddToTripModalProps {
  open: boolean;
  onClose: () => void;
  attraction: AttractionSummary | null;
  destinationSlug?: string | null;
}

export function AddToTripModal({
  open,
  onClose,
  attraction,
  destinationSlug,
}: AddToTripModalProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedTripId, setSelectedTripId] = useState("");
  const [dayNumber, setDayNumber] = useState(1);
  const [timeOfDay, setTimeOfDay] = useState<"morning" | "afternoon" | "evening">("afternoon");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: trips = [], isLoading } = useQuery({
    queryKey: ["my-itineraries-picker"],
    queryFn: () => api.get<TripDetail[]>("/itineraries"),
    enabled: Boolean(open && user),
  });

  if (!attraction) return null;

  const activeTrip = trips.find((t) => t.id === selectedTripId) || trips[0];
  const resolvedDestSlug = destinationSlug || attraction.destination_slug || "";

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip) return;
    setSaving(true);
    setErrorMsg(null);
    setMessage(null);
    try {
      await api.post(`/itineraries/${activeTrip.id}/stops`, {
        attraction_id: attraction.id,
        day_number: dayNumber,
        time_of_day: timeOfDay,
      });
      setMessage(`Added "${attraction.name}" to ${activeTrip.title} (Day ${dayNumber}).`);
      queryClient.invalidateQueries({ queryKey: ["my-itineraries-picker"] });
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not add attraction to trip.");
    } finally {
      setSaving(false);
    }
  };

  const nextPath = `/attractions/${attraction.slug}`;

  return (
    <Modal open={open} onClose={onClose} title="Add to Itinerary">
      {!user ? (
        <div className="space-y-4 text-sm text-[#A8B8B0]">
          <p>
            Sign in to add <strong className="text-[#F5F3EC]">{attraction.name}</strong> directly
            to a saved itinerary or generate a new route.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className="inline-flex items-center gap-2 rounded-full bg-[#E9B86A] px-5 py-2 text-xs font-semibold text-[#071411]"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In to Continue
            </Link>
            <Link
              href={resolvedDestSlug ? `/plan-trip?destination=${resolvedDestSlug}` : "/plan-trip"}
              className="rounded-full border border-[#F5F3EC]/20 px-5 py-2 text-xs font-medium text-[#F5F3EC]"
            >
              Open Trip Planner
            </Link>
          </div>
        </div>
      ) : isLoading ? (
        <p className="text-sm text-[#A8B8B0]">Loading your itineraries...</p>
      ) : trips.length === 0 ? (
        <div className="space-y-4 text-sm text-[#A8B8B0]">
          <p>
            You have no trips yet. Create a grounded itinerary first, then customize stops anytime.
          </p>
          <Link
            href={resolvedDestSlug ? `/plan-trip?destination=${resolvedDestSlug}` : "/plan-trip"}
            onClick={onClose}
            className="inline-flex items-center gap-2 rounded-full bg-[#E9B86A] px-5 py-2 text-xs font-semibold text-[#071411]"
          >
            <CalendarPlus className="h-4 w-4" aria-hidden="true" />
            Plan New Trip
          </Link>
        </div>
      ) : (
        <form onSubmit={handleAdd} className="space-y-4 text-sm">
          <div>
            <p className="text-xs text-[#A8B8B0]">Selected attraction</p>
            <p className="font-semibold text-[#F5F3EC]">{attraction.name}</p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="trip-select" className="block text-xs text-[#A8B8B0]">
              Choose Itinerary
            </label>
            <select
              id="trip-select"
              value={activeTrip?.id || ""}
              onChange={(e) => {
                setSelectedTripId(e.target.value);
                setDayNumber(1);
              }}
              className="w-full rounded-lg border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.duration_days}d · {t.destination_name})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="trip-day-select" className="block text-xs text-[#A8B8B0]">
                Day
              </label>
              <select
                id="trip-day-select"
                value={dayNumber}
                onChange={(e) => setDayNumber(Number(e.target.value))}
                className="w-full rounded-lg border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
              >
                {Array.from({ length: activeTrip?.duration_days || 1 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    Day {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="trip-slot-select" className="block text-xs text-[#A8B8B0]">
                Time of Day
              </label>
              <select
                id="trip-slot-select"
                value={timeOfDay}
                onChange={(e) =>
                  setTimeOfDay(e.target.value as "morning" | "afternoon" | "evening")
                }
                className="w-full rounded-lg border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
              </select>
            </div>
          </div>

          {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}
          {message && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-950/40 p-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{message}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Link
              href={`/plan-trip?tripId=${activeTrip?.id}`}
              onClick={onClose}
              className="text-xs text-[#E9B86A] hover:underline"
            >
              Open Full Editor →
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-[#E9B86A] px-5 py-2 text-xs font-semibold text-[#071411] disabled:opacity-50"
            >
              {saving ? "Adding..." : "Add Stop"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
