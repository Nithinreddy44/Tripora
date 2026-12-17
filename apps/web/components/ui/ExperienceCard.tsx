import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";

interface ExperienceCardProps {
  title: string;
  location: string;
  description: string;
  imageUrl: string;
  href: string;
  duration?: string;
}

export function ExperienceCard({
  title,
  location,
  description,
  imageUrl,
  href,
  duration,
}: ExperienceCardProps) {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#F5F3EC]/12 bg-[#0c1e1a] transition-colors hover:border-[#E9B86A]/45">
      <Link href={href} className="relative aspect-[16/10] w-full overflow-hidden bg-[#071411] block">
        <Image
          src={imageUrl}
          alt={`${title} in ${location}`}
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#071411]/90 via-transparent to-transparent"
        />
        <div className="tripora-hero-overlay absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E9B86A]">
            {location}
          </span>
          {duration && (
            <span className="text-[11px] text-[#F5F3EC]/85">{duration}</span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-5 gap-3">
        <div>
          <h3 className="font-semibold text-base text-[#F5F3EC] group-hover:text-[#E9B86A] transition-colors">
            {title}
          </h3>
          <p className="mt-1.5 text-xs text-[#A8B8B0] leading-relaxed line-clamp-2">
            {description}
          </p>
        </div>

        <Link
          href={href}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#E9B86A] hover:underline pt-1"
        >
          <span>View guide</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
