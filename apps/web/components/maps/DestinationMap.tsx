"use client";

import React, { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { Crosshair, Loader2 } from "lucide-react";

export interface MapMarkerItem {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  category?: string;
  subtitle?: string;
  imageUrl?: string | null;
  slug?: string;
}

export interface MapBounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

interface DestinationMapProps {
  centerLat: number;
  centerLon: number;
  zoom?: number;
  markers: MapMarkerItem[];
  selectedMarkerId?: string | null;
  onSelectMarker?: (marker: MapMarkerItem) => void;
  routeCoordinates?: Array<[number, number]>;
  heightClass?: string;
  onMapClickCoordinates?: (lat: number, lon: number) => void;
  enableClustering?: boolean;
  showGeolocationControl?: boolean;
  onUserLocation?: (lat: number, lon: number) => void;
  onBoundsChange?: (bounds: MapBounds) => void;
}

const ENV_STYLE_URL = process.env.NEXT_PUBLIC_MAPLIBRE_STYLE_URL || "";

const OSM_RASTER_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: [
        "https://a.tile.openstreetmap.org/{z}/{x}/{y}.png",
        "https://b.tile.openstreetmap.org/{z}/{x}/{y}.png",
        "https://c.tile.openstreetmap.org/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap contributors",
    },
  },
  layers: [
    {
      id: "osm-tiles",
      type: "raster",
      source: "osm",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const PRIMARY_STYLE: string | maplibregl.StyleSpecification =
  ENV_STYLE_URL &&
  !ENV_STYLE_URL.includes("openfreemap.org") &&
  !ENV_STYLE_URL.includes("cartocdn.com")
    ? ENV_STYLE_URL
    : OSM_RASTER_STYLE;

export function DestinationMap({
  centerLat,
  centerLon,
  zoom = 11,
  markers,
  selectedMarkerId,
  onSelectMarker,
  routeCoordinates,
  heightClass = "h-[420px]",
  onMapClickCoordinates,
  enableClustering = true,
  showGeolocationControl = false,
  onUserLocation,
  onBoundsChange,
}: DestinationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerInstances = useRef<maplibregl.Marker[]>([]);
  const userLocationMarkerRef = useRef<maplibregl.Marker | null>(null);
  const initialViewRef = useRef({ centerLon, centerLat, zoom });
  const clickHandlerRef = useRef(onMapClickCoordinates);
  clickHandlerRef.current = onMapClickCoordinates;
  const selectHandlerRef = useRef(onSelectMarker);
  selectHandlerRef.current = onSelectMarker;
  const boundsHandlerRef = useRef(onBoundsChange);
  boundsHandlerRef.current = onBoundsChange;

  const [mapError, setMapError] = useState<string | null>(null);
  const [geoStatus, setGeoStatus] = useState<"idle" | "locating" | "denied" | "active">("idle");
  const fallbackAppliedRef = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const { centerLon: initLon, centerLat: initLat, zoom: initZoom } = initialViewRef.current;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: el,
        style: PRIMARY_STYLE,
        center: [initLon, initLat],
        zoom: initZoom,
        minZoom: 2,
        renderWorldCopies: false,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      map.on("load", () => {
        map.resize();
      });
      requestAnimationFrame(() => map.resize());
      map.on("error", () => {
        if (!fallbackAppliedRef.current) {
          fallbackAppliedRef.current = true;
          try {
            map.setStyle(OSM_RASTER_STYLE);
            return;
          } catch {
            // Fall through to error banner
          }
        }
        setMapError("Map tiles unavailable offline; interactive coordinate pins remain active.");
      });
      map.on("click", (e) => {
        clickHandlerRef.current?.(
          Number(e.lngLat.lat.toFixed(6)),
          Number(e.lngLat.lng.toFixed(6))
        );
      });
      map.on("moveend", () => {
        const b = map.getBounds();
        boundsHandlerRef.current?.({
          minLat: Number(b.getSouth().toFixed(5)),
          maxLat: Number(b.getNorth().toFixed(5)),
          minLon: Number(b.getWest().toFixed(5)),
          maxLon: Number(b.getEast().toFixed(5)),
        });
      });
      mapRef.current = map;
    } catch {
      setMapError("Interactive WebGL map could not initialize in this browser.");
      return;
    }

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            map.resize();
          })
        : null;
    ro?.observe(el);

    return () => {
      ro?.disconnect();
      markerInstances.current.forEach((m) => m.remove());
      markerInstances.current = [];
      userLocationMarkerRef.current?.remove();
      userLocationMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.flyTo({ center: [centerLon, centerLat], zoom, duration: reduced ? 0 : 750 });
  }, [centerLat, centerLon, zoom]);

  // Synchronize GeoJSON clustered layer (for large sets) + accessible interactive DOM pins
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markerInstances.current.forEach((m) => m.remove());
    markerInstances.current = [];

    const useClusterOverlay = enableClustering && markers.length > 8;

    const syncClusterSource = () => {
      const sourceId = "tripora-attractions-cluster";
      const clusterLayerId = "tripora-clusters";
      const clusterCountId = "tripora-cluster-count";
      const unclusteredId = "tripora-unclustered-point";

      if (!useClusterOverlay) {
        if (map.getLayer(clusterCountId)) map.removeLayer(clusterCountId);
        if (map.getLayer(clusterLayerId)) map.removeLayer(clusterLayerId);
        if (map.getLayer(unclusteredId)) map.removeLayer(unclusteredId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
        return;
      }

      const fc: GeoJSON.FeatureCollection<GeoJSON.Point> = {
        type: "FeatureCollection",
        features: markers.map((item) => ({
          type: "Feature",
          properties: {
            id: item.id,
            name: item.name,
            category: item.category || "",
            subtitle: item.subtitle || "",
          },
          geometry: {
            type: "Point",
            coordinates: [item.longitude, item.latitude],
          },
        })),
      };

      if (map.getSource(sourceId)) {
        (map.getSource(sourceId) as maplibregl.GeoJSONSource).setData(fc);
        return;
      }

      map.addSource(sourceId, {
        type: "geojson",
        data: fc,
        cluster: true,
        clusterMaxZoom: 13,
        clusterRadius: 44,
      });

      map.addLayer({
        id: clusterLayerId,
        type: "circle",
        source: sourceId,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#102B26",
          "circle-stroke-color": "#E9B86A",
          "circle-stroke-width": 2,
          "circle-radius": ["step", ["get", "point_count"], 18, 10, 22, 30, 26],
        },
      });

      map.addLayer({
        id: clusterCountId,
        type: "symbol",
        source: sourceId,
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-size": 12,
        },
        paint: {
          "text-color": "#E9B86A",
        },
      });

      map.addLayer({
        id: unclusteredId,
        type: "circle",
        source: sourceId,
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": "#E9B86A",
          "circle-radius": 6,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#071411",
        },
      });

      map.on("click", clusterLayerId, async (e) => {
        const features = map.queryRenderedFeatures(e.point, { layers: [clusterLayerId] });
        const clusterId = features[0]?.properties?.cluster_id;
        const src = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
        if (!src || clusterId === undefined) return;
        try {
          const nextZoom = await src.getClusterExpansionZoom(Number(clusterId));
          const coords = (features[0].geometry as GeoJSON.Point).coordinates as [number, number];
          map.easeTo({ center: coords, zoom: nextZoom });
        } catch {
          // Ignore transient expansion errors
        }
      });

      map.on("click", unclusteredId, (e) => {
        const props = e.features?.[0]?.properties;
        if (!props?.id) return;
        const found = markers.find((m) => m.id === props.id);
        if (found) selectHandlerRef.current?.(found);
      });
    };

    if (map.isStyleLoaded()) syncClusterSource();
    else map.once("load", syncClusterSource);

    // Accessible DOM markers (always show for <= 8 items or for the active selected item)
    const domMarkers = useClusterOverlay
      ? markers.filter((m) => m.id === selectedMarkerId)
      : markers;

    domMarkers.forEach((item) => {
      const isSelected = selectedMarkerId === item.id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "group relative flex flex-col items-center cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E9B86A] transition-transform duration-150 hover:scale-110";
      btn.setAttribute("aria-label", `${item.name}${item.category ? ` (${item.category})` : ""}`);

      if (isSelected) {
        const pulse = document.createElement("span");
        pulse.className =
          "absolute bottom-1 h-5 w-5 rounded-full bg-[#E9B86A]/45 animate-ping pointer-events-none";
        btn.appendChild(pulse);
      }

      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("viewBox", "0 0 32 42");
      svg.setAttribute("width", isSelected ? "36" : "30");
      svg.setAttribute("height", isSelected ? "46" : "38");
      svg.setAttribute("aria-hidden", "true");

      // Soft ground shadow beneath pin tip
      const shadow = document.createElementNS(svgNS, "ellipse");
      shadow.setAttribute("cx", "16");
      shadow.setAttribute("cy", "40");
      shadow.setAttribute("rx", "6.5");
      shadow.setAttribute("ry", "2");
      shadow.setAttribute("fill", "rgba(7, 20, 17, 0.28)");

      // Clean teardrop pin matching reference silhouette
      const pinPath = document.createElementNS(svgNS, "path");
      pinPath.setAttribute(
        "d",
        "M16 1C8.268 1 2 7.268 2 15c0 9.6 14 23 14 23s14-13.4 14-23C30 7.268 23.732 1 16 1z"
      );
      pinPath.setAttribute("fill", isSelected ? "#E9B86A" : "#1B2422");
      pinPath.setAttribute("stroke", isSelected ? "#071411" : "#FFFFFF");
      pinPath.setAttribute("stroke-width", "1.75");

      // Large clean circular cutout center
      const innerDot = document.createElementNS(svgNS, "circle");
      innerDot.setAttribute("cx", "16");
      innerDot.setAttribute("cy", "14.5");
      innerDot.setAttribute("r", "6");
      innerDot.setAttribute("fill", isSelected ? "#071411" : "#FFFFFF");

      svg.appendChild(shadow);
      svg.appendChild(pinPath);
      svg.appendChild(innerDot);
      btn.appendChild(svg);

      const popupNode = document.createElement("div");
      popupNode.style.cssText =
        "color:#102B26;font-family:Inter,sans-serif;padding:6px 8px;min-width:140px;";
      const headerRow = document.createElement("div");
      headerRow.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;";
      const strong = document.createElement("strong");
      strong.style.cssText = "font-size:13px;font-weight:700;color:#071411;";
      strong.textContent = item.name;
      headerRow.appendChild(strong);
      if (item.category) {
        const badge = document.createElement("span");
        badge.style.cssText =
          "font-size:10px;font-weight:600;padding:2px 6px;border-radius:999px;background:#F5F3EC;color:#1D7162;text-transform:capitalize;";
        badge.textContent = item.category;
        headerRow.appendChild(badge);
      }
      popupNode.appendChild(headerRow);
      if (item.subtitle) {
        const p = document.createElement("p");
        p.style.cssText = "font-size:11px;margin:4px 0 0;color:#475569;";
        p.textContent = item.subtitle;
        popupNode.appendChild(p);
      }

      const popup = new maplibregl.Popup({ offset: 38, focusAfterOpen: false }).setDOMContent(popupNode);

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        selectHandlerRef.current?.(item);
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: "bottom" })
        .setLngLat([item.longitude, item.latitude])
        .setPopup(popup)
        .addTo(map);
      if (isSelected) {
        marker.togglePopup();
      }
      markerInstances.current.push(marker);
    });
  }, [markers, selectedMarkerId, enableClustering]);

  // Route polyline layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const syncRoute = () => {
      const sourceId = "tripora-route-line";
      const layerId = "tripora-route-layer";
      if (!routeCoordinates || routeCoordinates.length < 2) {
        if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
        return;
      }

      const data: GeoJSON.Feature<GeoJSON.LineString> = {
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: routeCoordinates,
        },
      };
      if (map.getSource(sourceId)) {
        (map.getSource(sourceId) as maplibregl.GeoJSONSource).setData(data);
      } else {
        map.addSource(sourceId, { type: "geojson", data });
        map.addLayer({
          id: layerId,
          type: "line",
          source: sourceId,
          paint: {
            "line-color": "#E9B86A",
            "line-width": 4,
            "line-opacity": 0.9,
          },
        });
      }
    };

    if (map.isStyleLoaded()) syncRoute();
    else map.once("load", syncRoute);
  }, [routeCoordinates]);

  const handleLocateMe = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoStatus("denied");
      return;
    }
    setGeoStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setGeoStatus("active");
        const map = mapRef.current;
        if (map) {
          userLocationMarkerRef.current?.remove();
          const pin = document.createElement("div");
          pin.className = "h-4 w-4 rounded-full border-2 border-white bg-sky-500 shadow-lg";
          pin.setAttribute("aria-label", "Your selected current location");
          userLocationMarkerRef.current = new maplibregl.Marker({ element: pin })
            .setLngLat([lon, lat])
            .addTo(map);
          map.flyTo({ center: [lon, lat], zoom: 11, duration: 750 });
        }
        onUserLocation?.(lat, lon);
      },
      () => {
        setGeoStatus("denied");
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  return (
    <div className="relative w-full overflow-hidden rounded-3xl border border-[#F5F3EC]/15 bg-[#0b1f1a] shadow-[0_14px_36px_rgba(7,20,17,0.22)]">
      <div
        ref={containerRef}
        className={`w-full ${heightClass}`}
        role="region"
        aria-label="Interactive travel map"
      />
      {/* Floating Glass Status & Geolocation Pill (Roam-style) */}
      <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2">
        {markers.length > 0 && (
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#071411]/80 px-3.5 py-1.5 text-[11px] font-semibold text-[#F5F3EC] shadow-lg backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-[#E9B86A]" aria-hidden="true" />
            <span>
              {markers.length} {markers.length === 1 ? "Pin" : "Places"}
            </span>
          </div>
        )}
        {showGeolocationControl && (
          <button
            type="button"
            onClick={handleLocateMe}
            title="Optionally center map on your device location to calculate distances"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#071411]/80 px-3.5 py-1.5 text-[11px] font-semibold text-[#F5F3EC] shadow-lg backdrop-blur-md hover:border-[#E9B86A] transition-colors"
          >
            {geoStatus === "locating" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E9B86A]" aria-hidden="true" />
            ) : (
              <Crosshair className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
            )}
            {geoStatus === "locating" ? "Locating..." : "Near Me"}
          </button>
        )}
      </div>
      {geoStatus === "denied" && (
        <span className="absolute left-3 top-14 z-10 max-w-[220px] rounded-xl bg-[#071411]/90 px-3 py-1.5 text-[10px] text-[#A8B8B0] border border-white/15 backdrop-blur-md">
          Location permission declined — select any destination manually.
        </span>
      )}
      {mapError && (
        <div className="absolute bottom-3 left-3 right-3 rounded-xl border border-white/15 bg-[#071411]/90 px-3 py-2 text-[11px] text-[#A8B8B0] backdrop-blur-md">
          {mapError}
        </div>
      )}
    </div>
  );
}
