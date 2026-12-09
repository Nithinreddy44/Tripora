"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Coffee,
  Copy,
  GripVertical,
  Map as MapIcon,
  MessageCircle,
  Plus,
  Printer,
  Redo2,
  RefreshCw,
  Save,
  Share2,
  ShieldOff,
  Sparkles,
  Trash2,
  Undo2,
  Wallet,
} from "lucide-react";
import type { AttractionSummary, DestinationDetail, TripDetail, TripExpense } from "@tripora/shared-types";
import { formatDurationMinutes } from "@tripora/shared-utils";
import { buildWhatsAppShareUrl } from "@/components/trips/TripShareActions";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { DestinationMap } from "@/components/maps/DestinationMap";
import { Modal } from "@/components/ui/Modal";
import { TripCollaboratorsCard } from "@/components/trips/TripCollaboratorsCard";

interface TripEditorClientProps {
  tripId: string;
}

export function TripEditorClient({ tripId }: TripEditorClientProps) {
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const { formatMoney } = useLocale();

  const {
    data: serverTrip,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["trip-detail", tripId],
    queryFn: () => api.get<TripDetail>(`/trips/${tripId}`),
    enabled: Boolean(user),
  });

  const [draft, setDraft] = useState<TripDetail | null>(null);
  const [pastDrafts, setPastDrafts] = useState<TripDetail[]>([]);
  const [futureDrafts, setFutureDrafts] = useState<TripDetail[]>([]);
  const [dragStopIdx, setDragStopIdx] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [mapScope, setMapScope] = useState<"day" | "all">("day");
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Modals / Drawers
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState("");
  const [customDuration, setCustomDuration] = useState(60);
  const [customSlot, setCustomSlot] = useState<"morning" | "afternoon" | "evening">("afternoon");
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareExpiryHours, setShareExpiryHours] = useState<string>("168");

  // Expenses
  const [expCategory, setExpCategory] = useState("food");
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");

  useEffect(() => {
    if (serverTrip && !dirty) {
      setDraft(serverTrip);
    }
  }, [serverTrip, dirty]);

  // Warn on accidental unload with unsaved edits
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const { data: destDetail } = useQuery({
    queryKey: ["trip-dest-attrs", draft?.destination_slug],
    queryFn: () => api.get<DestinationDetail>(`/destinations/${draft!.destination_slug}`),
    enabled: Boolean(draft?.destination_slug),
  });

  const { data: expenses = [], refetch: refetchExpenses } = useQuery({
    queryKey: ["trip-expenses", tripId],
    queryFn: () => api.get<TripExpense[]>(`/trips/${tripId}/expenses`),
    enabled: Boolean(user && draft),
  });

  const updateDraft = (next: TripDetail) => {
    if (draft) {
      setPastDrafts((prev) => [...prev.slice(-19), draft]);
      setFutureDrafts([]);
    }
    setDraft(next);
    setDirty(true);
    setErrMsg(null);
  };

  const handleUndo = () => {
    if (!draft || pastDrafts.length === 0) return;
    const prev = pastDrafts[pastDrafts.length - 1];
    setPastDrafts((s) => s.slice(0, -1));
    setFutureDrafts((s) => [draft, ...s]);
    setDraft(prev);
    setDirty(true);
  };

  const handleRedo = () => {
    if (!draft || futureDrafts.length === 0) return;
    const [next, ...rest] = futureDrafts;
    setPastDrafts((s) => [...s.slice(-19), draft]);
    setFutureDrafts(rest);
    setDraft(next);
    setDirty(true);
  };

  const reorderStopsDrag = (fromIdx: number, toIdx: number) => {
    if (!draft || !activeDay || fromIdx === toIdx) return;
    const nextDays = draft.days.map((d, idx) => {
      if (idx !== activeDayIdx) return d;
      const stops = [...d.stops];
      const [moved] = stops.splice(fromIdx, 1);
      stops.splice(toIdx, 0, moved);
      return {
        ...d,
        stops: stops.map((s, i) => ({ ...s, order_index: i })),
      };
    });
    updateDraft({ ...draft, days: nextDays });
  };

  const activeDay = draft?.days[activeDayIdx] ?? draft?.days[0] ?? null;

  const moveStop = (stopIdx: number, dir: -1 | 1) => {
    if (!draft || !activeDay) return;
    const target = stopIdx + dir;
    if (target < 0 || target >= activeDay.stops.length) return;
    const nextDays = draft.days.map((d, idx) => {
      if (idx !== activeDayIdx) return d;
      const stops = [...d.stops];
      const [moved] = stops.splice(stopIdx, 1);
      stops.splice(target, 0, moved);
      return {
        ...d,
        stops: stops.map((s, i) => ({ ...s, order_index: i })),
      };
    });
    updateDraft({ ...draft, days: nextDays });
  };

  const updateStopField = (
    stopIdx: number,
    patch: Partial<{
      duration_minutes: number;
      notes: string;
      transport_mode: string;
      time_of_day: "morning" | "afternoon" | "evening";
    }>
  ) => {
    if (!draft) return;
    const nextDays = draft.days.map((d, idx) =>
      idx === activeDayIdx
        ? {
            ...d,
            stops: d.stops.map((s, i) => (i === stopIdx ? { ...s, ...patch } : s)),
          }
        : d
    );
    updateDraft({ ...draft, days: nextDays });
  };

  const removeStopLocal = (stopIdx: number) => {
    if (!draft) return;
    const nextDays = draft.days.map((d, idx) =>
      idx === activeDayIdx
        ? {
            ...d,
            stops: d.stops.filter((_, i) => i !== stopIdx).map((s, i) => ({ ...s, order_index: i })),
          }
        : d
    );
    updateDraft({ ...draft, days: nextDays });
  };

  const moveStopToOtherDay = async (stopId: string, targetDayId: string) => {
    if (!draft) return;
    const prevSnapshot = draft;
    setBusy(true);
    setErrMsg(null);
    try {
      const updated = await api.patch<TripDetail>(`/itinerary-stops/${stopId}`, {
        day_id: targetDayId,
      });
      setDraft(updated);
      setDirty(false);
      setNotice("Moved activity to selected day.");
    } catch (err: unknown) {
      setDraft(prevSnapshot);
      setErrMsg(err instanceof Error ? err.message : "Could not move activity.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAll = async () => {
    if (!draft) return;
    setBusy(true);
    setErrMsg(null);
    setNotice(null);
    try {
      const saved = await api.patch<TripDetail>(`/trips/${draft.id}`, {
        title: draft.title,
        status: draft.status,
        notes: draft.notes,
        days: draft.days.map((d) => ({
          day_number: d.day_number,
          date: d.date,
          title: d.title,
          summary: d.summary,
          stops: d.stops.map((s, idx) => ({
            attraction_id: s.attraction_id,
            title: s.title,
            custom_activity_name: s.custom_activity_name,
            stop_type: s.stop_type || "attraction",
            time_of_day: s.time_of_day,
            start_time: s.start_time,
            end_time: s.end_time,
            duration_minutes: Number(s.duration_minutes) || 60,
            travel_minutes_from_prev: s.travel_minutes_from_prev,
            travel_distance_km: s.travel_distance_km,
            transport_mode: s.transport_mode,
            route_status: s.route_status || "unavailable",
            estimated_cost_usd: s.estimated_cost_usd,
            notes: s.notes,
            latitude: s.latitude,
            longitude: s.longitude,
            order_index: idx,
          })),
        })),
      });
      setDraft(saved);
      setDirty(false);
      setNotice("Changes saved.");
      queryClient.invalidateQueries({ queryKey: ["trip-detail", tripId] });
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Failed to save changes.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddDay = async (duplicateFromDayId?: string) => {
    if (!draft) return;
    setBusy(true);
    setErrMsg(null);
    try {
      await api.post(`/trips/${draft.id}/days`, {
        duplicate_from_day_id: duplicateFromDayId,
      });
      setDirty(false);
      await refetch();
      setNotice(duplicateFromDayId ? "Duplicated day cleanly." : "Added new day to itinerary.");
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Failed to add day.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDay = async (dayId: string) => {
    if (!draft || draft.days.length <= 1) return;
    setBusy(true);
    setErrMsg(null);
    try {
      await api.delete(`/itinerary-days/${dayId}`);
      setDirty(false);
      setActiveDayIdx(0);
      await refetch();
      setNotice("Day removed.");
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Could not delete day.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerate = async (dayNumber?: number) => {
    if (!draft) return;
    setBusy(true);
    setErrMsg(null);
    try {
      const regenerated = await api.post<TripDetail>(`/trips/${draft.id}/regenerate`, {
        day_number: dayNumber,
        pace: draft.pace,
      });
      setDraft(regenerated);
      setDirty(false);
      setNotice(dayNumber ? `Regenerated Day ${dayNumber}.` : "Regenerated complete itinerary.");
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Regeneration failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleAddStopItem = async (opts: {
    attraction?: AttractionSummary;
    stopType: "attraction" | "custom" | "rest";
  }) => {
    if (!activeDay) return;
    setBusy(true);
    setErrMsg(null);
    try {
      await api.post(`/itinerary-days/${activeDay.id}/stops`, {
        attraction_id: opts.attraction?.id ?? null,
        title: opts.attraction?.name || customTitle.trim() || (opts.stopType === "rest" ? "Rest & Coffee Break" : "Custom Activity"),
        stop_type: opts.stopType,
        time_of_day: customSlot,
        duration_minutes: opts.attraction?.recommended_duration_minutes ?? customDuration,
      });
      setDirty(false);
      setCustomTitle("");
      setAddModalOpen(false);
      await refetch();
      setNotice("Added stop to day.");
    } catch (err: unknown) {
      setErrMsg(err instanceof Error ? err.message : "Failed to add stop.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateShare = async () => {
    if (!draft) return;
    setErrMsg(null);
    try {
      const hours = shareExpiryHours ? Number(shareExpiryHours) : undefined;
      const res = await api.post<{ share_token: string }>(`/trips/${draft.id}/share`, {
        expires_in_hours: hours,
      });
      const url = `${window.location.origin}/trips/shared/${res.share_token}`;
      setShareUrl(url);
      setDraft({ ...draft, is_public: true });
      navigator.clipboard?.writeText(url).catch(() => {});
      setNotice("Secure share link generated and copied.");
    } catch {
      setErrMsg("Could not generate share link.");
    }
  };

  const handleRevokeShare = async () => {
    if (!draft) return;
    try {
      await api.delete(`/trips/${draft.id}/share`);
      setShareUrl(null);
      setDraft({ ...draft, is_public: false, share_token: null });
      setNotice("Share link revoked — trip is private again.");
    } catch {
      setErrMsg("Could not revoke share link.");
    }
  };

  const handleExportPrint = async () => {
    if (!draft) return;
    try {
      const res = await api.post<{ printable_html: string }>(`/trips/${draft.id}/export`);
      const popup = window.open("", "_blank", "noopener,noreferrer");
      if (popup) {
        popup.document.write(res.printable_html);
        popup.document.close();
        popup.focus();
      } else {
        window.print();
      }
    } catch {
      window.print();
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !expTitle.trim() || !expAmount) return;
    try {
      await api.post(`/trips/${draft.id}/expenses`, {
        category: expCategory,
        title: expTitle.trim(),
        amount_usd: Number(expAmount),
        original_currency: draft.currency_code || "USD",
        itinerary_day_id: activeDay?.id ?? null,
        expense_type: "user_entered",
      });
      setExpTitle("");
      setExpAmount("");
      await refetchExpenses();
    } catch {
      setErrMsg("Failed to add expense.");
    }
  };

  const mapMarkers = useMemo(() => {
    if (!draft) return [];
    const targetDays = mapScope === "day" && activeDay ? [activeDay] : draft.days;
    return targetDays.flatMap((d) =>
      d.stops
        .filter((s) => s.latitude != null && s.longitude != null)
        .map((s, idx) => ({
          id: s.id,
          name: `D${d.day_number}.${idx + 1} ${s.title}`,
          latitude: s.latitude!,
          longitude: s.longitude!,
          subtitle: `${s.start_time || s.time_of_day} · ${formatDurationMinutes(s.duration_minutes)}`,
        }))
    );
  }, [draft, activeDay, mapScope]);

  const routeCoordinates = useMemo<[number, number][]>(() => {
    return mapMarkers.map((m) => [m.longitude, m.latitude]);
  }, [mapMarkers]);

  if (authLoading || isLoading) {
    return <div className="p-12 text-center text-[#A8B8B0]">Loading itinerary editor...</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#F5F3EC]">Sign in to edit your itinerary</h1>
        <Link
          href={`/login?next=/trips/${tripId}`}
          className="inline-block rounded-full bg-[#E9B86A] px-6 py-2.5 text-sm font-semibold text-[#071411]"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (error || !draft) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#F5F3EC]">Itinerary unavailable</h1>
        <p className="text-sm text-[#A8B8B0]">
          This trip was deleted or belongs to another traveler account.
        </p>
        <Link
          href="/dashboard/trips"
          className="inline-block rounded-full bg-[#E9B86A] px-6 py-2.5 text-sm font-semibold text-[#071411]"
        >
          Go to My Trips
        </Link>
      </div>
    );
  }

  const userExpenseTotal = expenses.reduce((sum, e) => sum + Number(e.amount_usd || 0), 0);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-6 pb-24 lg:pb-10">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#F5F3EC]/12 pb-6">
        <div className="space-y-1 flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#E9B86A]">
            <Link href="/dashboard/trips" className="hover:underline">
              My Trips
            </Link>
            <span>/</span>
            <span>{draft.destination_name}</span>
            {dirty && (
              <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                Unsaved changes
              </span>
            )}
          </div>
          <input
            type="text"
            aria-label="Trip title"
            value={draft.title}
            onChange={(e) => updateDraft({ ...draft, title: e.target.value })}
            className="w-full max-w-2xl bg-transparent font-heading text-2xl sm:text-3xl font-bold text-[#F5F3EC] focus:outline-none focus:border-b focus:border-[#E9B86A]"
          />
          <p className="text-xs text-[#A8B8B0]">
            {draft.duration_days} days · {draft.travelers_count} travelers · {draft.pace} pace ·{" "}
            {draft.timezone || "Local time"}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={pastDrafts.length === 0}
            onClick={handleUndo}
            aria-label="Undo edit"
            title="Undo"
            className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/20 px-2.5 py-2 text-xs text-[#F5F3EC] hover:border-[#E9B86A] disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Undo
          </button>
          <button
            type="button"
            disabled={futureDrafts.length === 0}
            onClick={handleRedo}
            aria-label="Redo edit"
            title="Redo"
            className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/20 px-2.5 py-2 text-xs text-[#F5F3EC] hover:border-[#E9B86A] disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            Redo
          </button>
          <select
            aria-label="Trip status"
            value={draft.status}
            onChange={(e) =>
              updateDraft({ ...draft, status: e.target.value as TripDetail["status"] })
            }
            className="rounded-lg border border-[#F5F3EC]/20 bg-[#0b1c18] px-3 py-2 text-xs capitalize text-[#F5F3EC]"
          >
            {["planning", "upcoming", "ongoing", "completed", "archived"].map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSaveAll()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Changes
          </button>

          <button
            type="button"
            onClick={() => void handleExportPrint()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/20 px-3 py-2 text-xs text-[#F5F3EC] hover:border-[#E9B86A]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Export PDF
          </button>

          <button
            type="button"
            onClick={async () => {
              let token = draft.share_token;
              if (!token) {
                const res = await api.post<{ share_token: string }>(`/trips/${draft.id}/share`, {
                  expires_in_hours: 168,
                });
                token = res.share_token;
                setDraft({ ...draft, is_public: true, share_token: token });
              }
              const fullUrl = `${window.location.origin}/trips/shared/${token}`;
              window.open(
                buildWhatsAppShareUrl({
                  title: draft.title,
                  destinationName: draft.destination_name,
                  durationDays: draft.duration_days,
                  shareUrl: fullUrl,
                }),
                "_blank",
                "noopener,noreferrer"
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Share on WhatsApp
          </button>

          <Link
            href={`/assistant?destination=${draft.destination_slug}&tripId=${draft.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9B86A]/40 bg-[#102B26] px-3 py-2 text-xs font-medium text-[#E9B86A] hover:border-[#E9B86A]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Ask Tripora AI
          </Link>

          <Link
            href={`/stays?destination=${draft.destination_slug}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/20 px-3 py-2 text-xs text-[#F5F3EC] hover:border-[#E9B86A]"
          >
            Find Stays &amp; Transport
          </Link>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-300">
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-2.5 text-xs text-red-300">
          {errMsg}
        </div>
      )}

      {/* Honest Planning & Schedule Warnings */}
      {draft.warnings && draft.warnings.length > 0 && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-950/25 p-4 space-y-1">
          {draft.warnings.map((w) => (
            <p key={w} className="flex items-start gap-2 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300 mt-0.5" aria-hidden="true" />
              <span>{w}</span>
            </p>
          ))}
        </div>
      )}

      {/* 3-Column Desktop Layout */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: Day Navigation & Day Operations */}
        <aside className="lg:col-span-3 space-y-3 rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
              Itinerary Days
            </h2>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleAddDay()}
              className="inline-flex items-center gap-1 rounded-md border border-[#F5F3EC]/20 px-2.5 py-1 text-[11px] font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              Add Day
            </button>
          </div>

          <div className="flex lg:flex-col gap-2 overflow-x-auto pb-1 lg:pb-0">
            {draft.days.map((day, idx) => (
              <button
                key={day.id}
                type="button"
                onClick={() => setActiveDayIdx(idx)}
                className={`shrink-0 rounded-xl border p-3 text-left transition-colors ${
                  idx === activeDayIdx
                    ? "border-[#E9B86A] bg-[#102B26] text-[#F5F3EC]"
                    : "border-[#F5F3EC]/10 bg-[#071411]/60 text-[#A8B8B0] hover:text-[#F5F3EC]"
                }`}
              >
                <p className="text-xs font-semibold text-[#E9B86A]">
                  Day {day.day_number} {day.date ? `· ${day.date}` : ""}
                </p>
                <p className="truncate text-xs mt-0.5">{day.title}</p>
                <p className="text-[11px] text-[#A8B8B0] mt-0.5">{day.stops.length} stops</p>
              </button>
            ))}
          </div>

          {activeDay && (
            <div className="border-t border-[#F5F3EC]/10 pt-3 grid gap-2 text-xs">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddDay(activeDay.id)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5F3EC]/15 py-2 text-[#F5F3EC] hover:border-[#E9B86A]"
              >
                <Copy className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                Duplicate Day {activeDay.day_number}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRegenerate(activeDay.day_number)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5F3EC]/15 py-2 text-[#F5F3EC] hover:border-[#E9B86A]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                Regenerate Day {activeDay.day_number}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRegenerate()}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[#F5F3EC]/15 py-2 text-[#F5F3EC] hover:border-[#E9B86A]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Regenerate Full Trip
              </button>
              {draft.days.length > 1 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeleteDay(activeDay.id)}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-red-400/25 py-2 text-red-300 hover:bg-red-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete Day {activeDay.day_number}
                </button>
              )}
            </div>
          )}
        </aside>

        {/* Center: Daily Timeline & Stop Controls */}
        <section className="lg:col-span-5 space-y-4">
          {activeDay && (
            <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0c1e1a] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F5F3EC]/10 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#F5F3EC]">{activeDay.title}</h2>
                  {activeDay.summary && (
                    <p className="text-xs text-[#A8B8B0]">{activeDay.summary}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9B86A] px-3.5 py-2 text-xs font-semibold text-[#071411]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Stop / Break
                </button>
              </div>

              {activeDay.stops.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#A8B8B0]">
                  No activities scheduled on this day. Click &ldquo;Add Stop / Break&rdquo; above.
                </p>
              ) : (
                <ol className="space-y-3">
                  {activeDay.stops.map((stop, sIdx) => (
                    <li
                      key={stop.id}
                      draggable
                      onDragStart={() => setDragStopIdx(sIdx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragStopIdx !== null) {
                          reorderStopsDrag(dragStopIdx, sIdx);
                        }
                        setDragStopIdx(null);
                      }}
                      onClick={() => setSelectedStopId(stop.id)}
                      className={`rounded-xl border p-4 space-y-2.5 transition-colors ${
                        selectedStopId === stop.id
                          ? "border-[#E9B86A] bg-[#102B26]"
                          : "border-[#F5F3EC]/10 bg-[#071411]/75"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <GripVertical
                            className="h-4 w-4 text-[#A7B7B0]/60 mt-1 shrink-0 cursor-grab"
                            aria-hidden="true"
                          />
                          <div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#E9B86A]">
                            <span className="uppercase">{stop.time_of_day}</span>
                            {stop.start_time && (
                              <span>
                                · {stop.start_time}
                                {stop.end_time ? `–${stop.end_time}` : ""}
                              </span>
                            )}
                            {stop.stop_type === "rest" && (
                              <span className="inline-flex items-center gap-1 rounded bg-[#102B26] px-1.5 py-0.5 text-[10px]">
                                <Coffee className="h-3 w-3" aria-hidden="true" /> Rest
                              </span>
                            )}
                          </div>
                          <h3 className="font-semibold text-sm text-[#F5F3EC] mt-0.5">
                            {stop.title}
                          </h3>
                        </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={`Move ${stop.title} up`}
                            disabled={sIdx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveStop(sIdx, -1);
                            }}
                            className="rounded border border-[#F5F3EC]/15 p-1 text-[#A8B8B0] hover:text-[#F5F3EC] disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${stop.title} down`}
                            disabled={sIdx === activeDay.stops.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveStop(sIdx, 1);
                            }}
                            className="rounded border border-[#F5F3EC]/15 p-1 text-[#A8B8B0] hover:text-[#F5F3EC] disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${stop.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              removeStopLocal(sIdx);
                            }}
                            className="rounded border border-[#F5F3EC]/15 p-1 text-red-400 hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {stop.travel_distance_km != null && (
                        <p className="text-[11px] text-[#A8B8B0]">
                          Transit from previous stop: {stop.travel_distance_km} km ·{" "}
                          {stop.route_status === "live" && stop.travel_minutes_from_prev != null
                            ? `${stop.travel_minutes_from_prev} min (${stop.transport_mode || "route"})`
                            : "Live travel duration unavailable"}
                        </p>
                      )}

                      <div className="grid gap-2 sm:grid-cols-3 text-xs">
                        <label className="block">
                          <span className="text-[10px] text-[#A8B8B0]">Duration (min)</span>
                          <input
                            type="number"
                            min={10}
                            max={480}
                            value={stop.duration_minutes}
                            onChange={(e) =>
                              updateStopField(sIdx, { duration_minutes: Number(e.target.value) })
                            }
                            className="mt-0.5 w-full rounded border border-[#F5F3EC]/15 bg-[#0b1c18] px-2 py-1 text-xs text-[#F5F3EC]"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[10px] text-[#A8B8B0]">Mode</span>
                          <select
                            value={stop.transport_mode || "driving"}
                            onChange={(e) =>
                              updateStopField(sIdx, { transport_mode: e.target.value })
                            }
                            className="mt-0.5 w-full rounded border border-[#F5F3EC]/15 bg-[#0b1c18] px-2 py-1 text-xs text-[#F5F3EC]"
                          >
                            <option value="driving">Driving</option>
                            <option value="walking">Walking</option>
                            <option value="cycling">Cycling</option>
                            <option value="public_transport">Transit</option>
                            <option value="mixed">Mixed</option>
                          </select>
                        </label>
                        {draft.days.length > 1 && (
                          <label className="block">
                            <span className="text-[10px] text-[#A8B8B0]">Move to Day</span>
                            <select
                              value={activeDay.id}
                              onChange={(e) => void moveStopToOtherDay(stop.id, e.target.value)}
                              className="mt-0.5 w-full rounded border border-[#F5F3EC]/15 bg-[#0b1c18] px-2 py-1 text-xs text-[#F5F3EC]"
                            >
                              {draft.days.map((d) => (
                                <option key={d.id} value={d.id}>
                                  Day {d.day_number}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>

                      <input
                        type="text"
                        aria-label={`Notes for ${stop.title}`}
                        placeholder="Add personal timing or ticket notes..."
                        value={stop.notes || ""}
                        onChange={(e) => updateStopField(sIdx, { notes: e.target.value })}
                        className="w-full rounded border border-[#F5F3EC]/12 bg-[#0b1c18] px-2.5 py-1.5 text-xs text-[#A8B8B0] focus:text-[#F5F3EC]"
                      />
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </section>

        {/* Right: Map, Budget Estimator & Sharing */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Mobile Map Toggle */}
          <button
            type="button"
            onClick={() => setMobileMapOpen((v) => !v)}
            className="lg:hidden w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#E9B86A]/40 bg-[#102B26] py-2.5 text-xs font-semibold text-[#E9B86A]"
          >
            <MapIcon className="h-4 w-4" aria-hidden="true" />
            {mobileMapOpen ? "Hide Route Map" : "Show Route Map"}
          </button>

          <div className={`${mobileMapOpen ? "block" : "hidden lg:block"} space-y-2.5`}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#E9B86A]">
                Synchronized Map
              </span>
              <div className="inline-flex rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] p-0.5">
                <button
                  type="button"
                  onClick={() => setMapScope("day")}
                  className={`rounded px-2.5 py-1 text-[11px] ${
                    mapScope === "day" ? "bg-[#E9B86A] text-[#071411] font-semibold" : "text-[#A8B8B0]"
                  }`}
                >
                  Selected Day
                </button>
                <button
                  type="button"
                  onClick={() => setMapScope("all")}
                  className={`rounded px-2.5 py-1 text-[11px] ${
                    mapScope === "all" ? "bg-[#E9B86A] text-[#071411] font-semibold" : "text-[#A8B8B0]"
                  }`}
                >
                  All Days
                </button>
              </div>
            </div>

            <DestinationMap
              centerLat={mapMarkers[0]?.latitude ?? destDetail?.latitude ?? 9.2876}
              centerLon={mapMarkers[0]?.longitude ?? destDetail?.longitude ?? 79.3129}
              zoom={12}
              heightClass="h-[340px]"
              markers={mapMarkers}
              selectedMarkerId={selectedStopId}
              routeCoordinates={routeCoordinates}
              onSelectMarker={(m) => setSelectedStopId(m.id)}
            />
          </div>

          {/* Transparent Budget Breakdown & Expense Tracker */}
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 font-semibold text-sm text-[#F5F3EC]">
                <Wallet className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                Budget &amp; Expenses
              </h2>
              <span className="font-bold text-sm text-[#E9B86A]">
                Est. {formatMoney(Number(draft.estimated_total_usd || 0))}
              </span>
            </div>

            {draft.budget_breakdown?.categories && (
              <ul className="space-y-1.5 text-xs">
                {draft.budget_breakdown.categories.map((c) => (
                  <li key={c.category} className="flex items-center justify-between text-[#A8B8B0]">
                    <span className="capitalize">{c.category.replace(/_/g, " ")}</span>
                    <span>
                      {formatMoney(c.amount_usd)}{" "}
                      <span className="text-[10px] opacity-70">({c.expense_type})</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-[#F5F3EC]/10 pt-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <strong className="text-[#F5F3EC]">Logged Expenses</strong>
                <span className="text-[#E9B86A]">{formatMoney(userExpenseTotal)}</span>
              </div>
              {expenses.map((exp) => (
                <div
                  key={exp.id}
                  className="flex items-center justify-between rounded-lg bg-[#071411]/70 px-3 py-1.5 text-xs"
                >
                  <span className="truncate">
                    {exp.title} <span className="text-[#A8B8B0]">({exp.category})</span>
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span>{formatMoney(Number(exp.amount_usd))}</span>
                    <button
                      type="button"
                      aria-label={`Delete expense ${exp.title}`}
                      onClick={() => {
                        void api.delete(`/trip-expenses/${exp.id}`).then(() => refetchExpenses());
                      }}
                      className="text-red-400 hover:text-red-300"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}

              <form onSubmit={handleAddExpense} className="grid grid-cols-12 gap-1.5 text-xs pt-1">
                <select
                  aria-label="Expense category"
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="col-span-4 rounded border border-[#F5F3EC]/15 bg-[#071411] px-2 py-1.5 text-[#F5F3EC]"
                >
                  <option value="accommodation">Stay</option>
                  <option value="food">Food</option>
                  <option value="local_transportation">Transit</option>
                  <option value="activities">Activities</option>
                  <option value="shopping">Shopping</option>
                </select>
                <input
                  type="text"
                  placeholder="Item"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  className="col-span-4 rounded border border-[#F5F3EC]/15 bg-[#071411] px-2 py-1.5 text-[#F5F3EC]"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="$"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="col-span-2 rounded border border-[#F5F3EC]/15 bg-[#071411] px-2 py-1.5 text-[#F5F3EC]"
                />
                <button
                  type="submit"
                  className="col-span-2 rounded bg-[#E9B86A] font-semibold text-[#071411]"
                >
                  Add
                </button>
              </form>
            </div>
          </div>

          {/* Secure Sharing Card */}
          <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 font-semibold text-sm text-[#F5F3EC]">
                <Share2 className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                Privacy &amp; Sharing
              </h2>
              <span className="text-[11px] uppercase tracking-wider text-[#A8B8B0]">
                {draft.is_public ? "Shared Link Active" : "Private"}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="share-expiry" className="text-[#A8B8B0] shrink-0">
                Expires in:
              </label>
              <select
                id="share-expiry"
                value={shareExpiryHours}
                onChange={(e) => setShareExpiryHours(e.target.value)}
                className="flex-1 rounded border border-[#F5F3EC]/15 bg-[#071411] px-2.5 py-1.5 text-[#F5F3EC]"
              >
                <option value="24">24 hours</option>
                <option value="168">7 days</option>
                <option value="720">30 days</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleCreateShare()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9B86A] px-3.5 py-2 text-xs font-semibold text-[#071411]"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                Generate Share Link
              </button>
              {draft.is_public && (
                <button
                  type="button"
                  onClick={() => void handleRevokeShare()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/35 px-3 py-2 text-xs text-red-300 hover:bg-red-950/30"
                >
                  <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Revoke Link
                </button>
              )}
            </div>

            {shareUrl && (
              <div className="rounded-lg border border-[#E9B86A]/35 bg-[#071411] p-2.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-[#A8B8B0]">Read-only public URL:</p>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof navigator !== "undefined" && navigator.clipboard) {
                        void navigator.clipboard.writeText(`${window.location.origin}${shareUrl}`);
                      }
                      setNotice("Share link copied to clipboard.");
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E9B86A] hover:underline"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy Link
                  </button>
                </div>
                <a href={shareUrl} className="break-all text-[#E9B86A] hover:underline block">
                  {shareUrl}
                </a>
              </div>
            )}
          </div>

          <TripCollaboratorsCard tripId={tripId} />
        </aside>
      </div>

      {/* Add Attraction / Custom Activity / Rest Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={`Add Activity to Day ${activeDay?.day_number ?? 1}`}
      >
        <div className="space-y-4 text-sm text-[#F5F3EC]">
          <div className="space-y-2 rounded-xl border border-[#F5F3EC]/15 bg-[#071411] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
              Custom Activity or Rest Break
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                type="text"
                placeholder="Activity title..."
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] px-3 py-2 text-xs text-[#F5F3EC]"
              />
              <input
                type="number"
                min={10}
                max={480}
                value={customDuration}
                onChange={(e) => setCustomDuration(Number(e.target.value))}
                className="rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] px-3 py-2 text-xs text-[#F5F3EC]"
              />
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <select
                aria-label="Time of day"
                value={customSlot}
                onChange={(e) =>
                  setCustomSlot(e.target.value as "morning" | "afternoon" | "evening")
                }
                className="rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] px-3 py-1.5 text-xs text-[#F5F3EC]"
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddStopItem({ stopType: "custom" })}
                className="rounded-lg bg-[#E9B86A] px-4 py-1.5 text-xs font-semibold text-[#071411]"
              >
                Add Custom Activity
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAddStopItem({ stopType: "rest" })}
                className="rounded-lg border border-[#F5F3EC]/20 px-4 py-1.5 text-xs text-[#F5F3EC]"
              >
                Add Rest Break
              </button>
            </div>
          </div>

          {destDetail && destDetail.attractions.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E9B86A]">
                Verified Attractions in {destDetail.name}
              </p>
              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {destDetail.attractions.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#F5F3EC]/10 bg-[#071411] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-xs">{a.name}</p>
                      <p className="text-[11px] text-[#A8B8B0] capitalize">
                        {a.category} · {a.recommended_duration_minutes}m
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAddStopItem({ attraction: a, stopType: "attraction" })}
                      className="shrink-0 rounded-md bg-[#E9B86A] px-3 py-1 text-xs font-semibold text-[#071411]"
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
