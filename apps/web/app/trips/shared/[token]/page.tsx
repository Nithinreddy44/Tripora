import type { TripDetail } from "@tripora/shared-types";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SharedTripActionsBar } from "@/components/trips/TripShareActions";
import { notFound } from "next/navigation";

const SERVER_API =
  process.env.INTERNAL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000/api/v1";

export default async function SharedTripPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const res = await fetch(`${SERVER_API}/shared-trips/${encodeURIComponent(token)}`, {
    cache: "no-store",
  });
  if (!res.ok) notFound();
  const trip: TripDetail = await res.json();

  return (
    <div className="flex min-h-screen flex-col bg-[#071411] text-[#F5F3EC]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-4xl px-4 py-12">
        <p className="text-xs uppercase tracking-widest text-[#E9B86A]">Shared Tripora Itinerary</p>
        <h1 className="mt-2 font-heading text-3xl font-bold">{trip.title}</h1>
        <p className="mt-1 text-sm text-[#A8B8B0]">
          {trip.destination_name}
          {trip.country_name ? `, ${trip.country_name}` : ""} · {trip.duration_days} days ·{" "}
          {trip.travelers_count} travelers · {trip.pace} pace
        </p>

        <SharedTripActionsBar
          token={token}
          tripTitle={trip.title}
          destinationName={trip.destination_name}
          durationDays={trip.duration_days}
        />

        <div className="mt-8 space-y-6">
          {trip.days.map((day) => (
            <section
              key={day.id}
              className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/70 p-6"
            >
              <h2 className="text-lg font-bold text-[#F5F3EC] mb-4">{day.title}</h2>
              <ul className="space-y-3">
                {day.stops.map((stop) => (
                  <li
                    key={stop.id}
                    className="rounded-2xl border border-[#F5F3EC]/10 bg-[#071411]/70 p-4"
                  >
                    <p className="text-xs uppercase text-[#E9B86A]">
                      {stop.time_of_day} {stop.start_time ? `· ${stop.start_time}` : ""} ·{" "}
                      {stop.duration_minutes} mins
                    </p>
                    <p className="font-semibold text-[#F5F3EC] mt-0.5">{stop.title}</p>
                    {stop.notes && <p className="text-xs text-[#A8B8B0] mt-1">{stop.notes}</p>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
