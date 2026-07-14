"use client";

// =============================================================================
// src/app/timeline/page.tsx
// Timeline Visualizer — Temporal Event Map
// D3-powered horizontal timeline of events across all world lines.
// Canon events, D-Mail transmissions and user-created divergence points.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence }                  from "framer-motion";
import * as d3                                      from "d3";
import {
  GitCommit,
  Star,
  Calendar,
  Filter,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Info,
  Lock,
}                                                   from "lucide-react";

import { DIVERGENCE, WORLD_LINE_PRESETS }            from "@/constants";
import { getDivergenceColor }                        from "@/constants";
import type { TimelineEvent, WorldLine }             from "@/types";

// ---------------------------------------------------------------------------
// Canon events — seeded from the anime
// ---------------------------------------------------------------------------

const CANON_EVENTS: (Omit<TimelineEvent, "worldLineId" | "createdAt"> & {
  divergence: number;
  worldLineName: string;
})[] = [
  {
    id:          "canon-1",
    title:       "IBN 5100 Discovered",
    description: "Okabe and Daru discover an IBN 5100 at the Akihabara Radio Kaikan building during the time travel conference.",
    eventDate:   "2010-07-28T10:00:00",
    isCanon:     true,
    divergence:  0.571024,
    worldLineName: "Alpha Attractor Field",
  },
  {
    id:          "canon-2",
    title:       "First D-Mail Sent",
    description: "Okabe accidentally sends the first D-Mail — a text to Daru about Kurisu's death — triggering a world line shift.",
    eventDate:   "2010-07-28T11:30:00",
    isCanon:     true,
    divergence:  0.571024,
    worldLineName: "Alpha Attractor Field",
  },
  {
    id:          "canon-3",
    title:       "Phone Microwave Completed",
    description: "The Future Gadget #8 (Phone Microwave) is completed and demonstrated to send D-Mails.",
    eventDate:   "2010-07-31T15:00:00",
    isCanon:     true,
    divergence:  0.571048,
    worldLineName: "Alpha Attractor Field",
  },
  {
    id:          "canon-4",
    title:       "Divergence Meter Acquired",
    description: "Suzuha reveals the Divergence Meter, showing the current world line value.",
    eventDate:   "2010-08-03T09:00:00",
    isCanon:     true,
    divergence:  0.523307,
    worldLineName: "Alpha Attractor Field",
  },
  {
    id:          "canon-5",
    title:       "SERN Discovers the Lab",
    description: "SERN operatives locate the Future Gadget Lab. Time is running out.",
    eventDate:   "2010-08-13T22:00:00",
    isCanon:     true,
    divergence:  0.456914,
    worldLineName: "Alpha Attractor Field",
  },
  {
    id:          "canon-6",
    title:       "D-Mails Begin to be Recalled",
    description: "Okabe starts undoing D-Mails one by one to restore the original timeline and save Mayuri.",
    eventDate:   "2010-08-20T14:00:00",
    isCanon:     true,
    divergence:  0.571048,
    worldLineName: "Alpha → Transitional",
  },
  {
    id:          "canon-7",
    title:       "Operation Skuld Initiated",
    description: "Okabe devises Operation Skuld to reach the Steins;Gate world line without triggering SERN.",
    eventDate:   "2010-08-21T10:00:00",
    isCanon:     true,
    divergence:  1.048596,
    worldLineName: "Steins;Gate",
  },
  {
    id:          "canon-8",
    title:       "Steins;Gate Achieved",
    description: "The one true world line is reached. Everyone survives. El Psy Kongroo.",
    eventDate:   "2010-08-21T19:30:00",
    isCanon:     true,
    divergence:  1.048596,
    worldLineName: "Steins;Gate",
  },
];

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface DisplayEvent {
  id:            string;
  title:         string;
  description:   string;
  eventDate:     Date;
  isCanon:       boolean;
  divergence:    number;
  worldLineName: string;
  color:         string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function TimelinePage() {
  const svgRef                          = useRef<SVGSVGElement>(null);
  const [worldLines, setWorldLines]     = useState<WorldLine[]>([]);
  const [userEvents, setUserEvents]     = useState<TimelineEvent[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<DisplayEvent | null>(null);
  const [filterCanon, setFilterCanon]   = useState(true);
  const [filterUser, setFilterUser]     = useState(true);
  const [filterWL, setFilterWL]         = useState<string | "all">("all");
  const [currentDiv, setCurrentDiv]     = useState(DIVERGENCE.INITIAL);
  const [loading, setLoading]           = useState(true);
  const zoomRef                         = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);

  // -------------------------------------------------------------------------
  // Fetch data
  // -------------------------------------------------------------------------

  const fetchData = useCallback(async () => {
    try {
      const [wlRes, evRes, divRes] = await Promise.all([
        fetch("/api/worldlines?pageSize=50"),
        fetch("/api/timeline/events?pageSize=100"),
        fetch("/api/divergence"),
      ]);

      const [wlData, evData, divData] = await Promise.all([
        wlRes.ok  ? wlRes.json()  : null,
        evRes.ok  ? evRes.json()  : null,
        divRes.ok ? divRes.json() : null,
      ]) as [
        { data: { data: WorldLine[] } } | null,
        { data: { data: TimelineEvent[] } } | null,
        { data: { value: number } } | null,
      ];

      if (wlData)  setWorldLines(wlData.data.data);
      if (evData)  setUserEvents(evData.data.data);
      if (divData) setCurrentDiv(divData.data.value);
    } catch (err) {
      console.error("[Timeline] Fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void fetchData(); }, [fetchData]);

  // -------------------------------------------------------------------------
  // Build display events
  // -------------------------------------------------------------------------

  const allEvents: DisplayEvent[] = [
    ...(filterCanon ? CANON_EVENTS.map((e) => ({
      ...e,
      eventDate: new Date(e.eventDate),
      color:     getDivergenceColor(e.divergence),
    })) : []),
    ...(filterUser ? userEvents
      .filter((e) => filterWL === "all" || e.worldLineId === filterWL)
      .map((e) => {
        const wl = worldLines.find((w) => w.id === e.worldLineId);
        return {
          id:            e.id,
          title:         e.title,
          description:   e.description,
          eventDate:     new Date(e.eventDate),
          isCanon:       e.isCanon,
          divergence:    wl?.divergenceValue ?? currentDiv,
          worldLineName: wl?.name ?? "Unknown",
          color:         getDivergenceColor(wl?.divergenceValue ?? currentDiv),
        };
      }) : []),
  ].sort((a, b) => a.eventDate.getTime() - b.eventDate.getTime());

  // -------------------------------------------------------------------------
  // D3 timeline
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (!svgRef.current || allEvents.length === 0) return;

    const svg    = d3.select(svgRef.current);
    const width  = svgRef.current.clientWidth  || 900;
    const height = svgRef.current.clientHeight || 320;
    const margin = { top: 60, right: 40, bottom: 60, left: 40 };

    svg.selectAll("*").remove();

    // Time scale
    const extent = d3.extent(allEvents, (d) => d.eventDate) as [Date, Date];
    const padding = 7 * 24 * 60 * 60 * 1000; // 1 week padding
    const xScale = d3.scaleTime()
      .domain([
        new Date(extent[0].getTime() - padding),
        new Date(extent[1].getTime() + padding),
      ])
      .range([margin.left, width - margin.right]);

    // Zoom
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.5, 8])
      .translateExtent([[0, 0], [width, height]])
      .on("zoom", (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        g.attr("transform", String(event.transform));
        xAxisG.call(
          d3.axisBottom(event.transform.rescaleX(xScale))
            .ticks(8)
            .tickFormat((d) =>
              d3.timeFormat("%b %d")(d as Date)
            )
        );
        // Style axis
        xAxisG.selectAll("line, path").attr("stroke", "#333");
        xAxisG.selectAll("text").attr("fill", "#555").attr("font-family", "VT323, monospace");
      });

    svg.call(zoom);
    zoomRef.current = zoom;

    // Defs — glow filter
    const defs = svg.append("defs");
    const filter = defs.append("filter").attr("id", "neon-glow");
    filter.append("feGaussianBlur").attr("stdDeviation", "3").attr("result", "blur");
    filter.append("feComposite").attr("in", "SourceGraphic").attr("in2", "blur").attr("operator", "over");

    const g = svg.append("g");

    // Center line
    g.append("line")
      .attr("x1", margin.left)
      .attr("x2", width - margin.right)
      .attr("y1", height / 2)
      .attr("y2", height / 2)
      .attr("stroke", "#1a1a1a")
      .attr("stroke-width", 2);

    // Glowing center line
    g.append("line")
      .attr("x1", margin.left)
      .attr("x2", width - margin.right)
      .attr("y1", height / 2)
      .attr("y2", height / 2)
      .attr("stroke", "#00ff0022")
      .attr("stroke-width", 1)
      .attr("filter", "url(#neon-glow)");

    // Events
    allEvents.forEach((event, i) => {
      const x      = xScale(event.eventDate);
      const above  = i % 2 === 0;
      const stemY1 = height / 2;
      const stemY2 = above ? height / 2 - 60 : height / 2 + 60;
      const labelY = above ? height / 2 - 72 : height / 2 + 78;

      const group = g.append("g")
        .attr("class", "event-group")
        .style("cursor", "pointer")
        .on("click", () => setSelectedEvent(event));

      // Stem
      group.append("line")
        .attr("x1", x).attr("y1", stemY1)
        .attr("x2", x).attr("y2", stemY2)
        .attr("stroke", `${event.color}55`)
        .attr("stroke-width", 1)
        .attr("stroke-dasharray", event.isCanon ? "none" : "3,3");

      // Dot
      group.append("circle")
        .attr("cx", x).attr("cy", height / 2)
        .attr("r", event.isCanon ? 6 : 4)
        .attr("fill", `${event.color}22`)
        .attr("stroke", event.color)
        .attr("stroke-width", event.isCanon ? 2 : 1)
        .style("filter", event.isCanon ? "url(#neon-glow)" : "none");

      // Canon star
      if (event.isCanon) {
        group.append("text")
          .attr("x", x).attr("y", height / 2)
          .attr("text-anchor", "middle")
          .attr("dominant-baseline", "central")
          .attr("fill", event.color)
          .attr("font-size", "8px")
          .text("★");
      }

      // Title label
      group.append("text")
        .attr("x", x)
        .attr("y", labelY)
        .attr("text-anchor", "middle")
        .attr("fill", event.color)
        .attr("font-family", "VT323, monospace")
        .attr("font-size", "11px")
        .attr("opacity", 0.9)
        .text(event.title.length > 20 ? event.title.slice(0, 18) + "…" : event.title);

      // Date label
      group.append("text")
        .attr("x", x)
        .attr("y", above ? labelY - 13 : labelY + 13)
        .attr("text-anchor", "middle")
        .attr("fill", "#444")
        .attr("font-family", "VT323, monospace")
        .attr("font-size", "9px")
        .text(d3.timeFormat("%Y-%m-%d")(event.eventDate));

      // Hover
      group.on("mouseenter", function () {
        d3.select(this).select("circle")
          .attr("r", event.isCanon ? 9 : 7)
          .attr("stroke-width", 2);
      }).on("mouseleave", function () {
        d3.select(this).select("circle")
          .attr("r", event.isCanon ? 6 : 4)
          .attr("stroke-width", event.isCanon ? 2 : 1);
      });
    });

    // X axis
    const xAxisG = svg.append("g")
      .attr("transform", `translate(0, ${height - margin.bottom})`)
      .call(
        d3.axisBottom(xScale)
          .ticks(8)
          .tickFormat((d) => d3.timeFormat("%b %d")(d as Date))
      );

    xAxisG.selectAll("line, path").attr("stroke", "#222");
    xAxisG.selectAll("text")
      .attr("fill", "#444")
      .attr("font-family", "VT323, monospace")
      .attr("font-size", "11px");

  }, [allEvents]);

  // -------------------------------------------------------------------------
  // Zoom controls
  // -------------------------------------------------------------------------

  const handleZoom = (dir: "in" | "out" | "reset") => {
    if (!svgRef.current || !zoomRef.current) return;
    const svg  = d3.select(svgRef.current);
    const zoom = zoomRef.current;
    if (dir === "reset") {
      svg.transition().duration(400).call(zoom.transform, d3.zoomIdentity);
    } else {
      svg.transition().duration(250).call(zoom.scaleBy, dir === "in" ? 1.5 : 0.67);
    }
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const divColor = getDivergenceColor(currentDiv);

  return (
    <div className="max-w-7xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-crt-600 tracking-widest mb-1">
            TEMPORAL EVENT MAP
          </p>
          <h1 className="font-pixel text-lg text-neon-500 text-glow-green flex items-center gap-3">
            <GitCommit className="w-5 h-5" />
            TIMELINE VISUALIZER
          </h1>
        </div>

        <div
          className="flex items-center gap-3 px-4 py-2 border"
          style={{ borderColor: `${divColor}44` }}
        >
          <span className="font-mono text-[10px] text-crt-600 tracking-widest">DIV</span>
          <span
            className="font-diverge text-xl tabular-nums"
            style={{ color: divColor }}
          >
            {currentDiv.toFixed(6)}%
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-crt-600" />
          <span className="font-pixel text-[9px] text-crt-600 tracking-widest">FILTER</span>
        </div>

        {/* Canon toggle */}
        <FilterChip
          label="CANON EVENTS"
          icon={<Star className="w-3 h-3" />}
          active={filterCanon}
          color="#ffcc00"
          onClick={() => setFilterCanon((v) => !v)}
        />

        {/* User events toggle */}
        <FilterChip
          label="USER EVENTS"
          icon={<Calendar className="w-3 h-3" />}
          active={filterUser}
          color="#00ff00"
          onClick={() => setFilterUser((v) => !v)}
        />

        {/* World line filter */}
        <select
          value={filterWL}
          onChange={(e) => setFilterWL(e.target.value)}
          className="input-lab text-xs py-1 px-3"
          style={{ minWidth: "160px" }}
        >
          <option value="all">All World Lines</option>
          {worldLines.map((wl) => (
            <option key={wl.id} value={wl.id}>
              {wl.name} ({wl.divergenceValue.toFixed(4)}%)
            </option>
          ))}
        </select>

        <span className="font-mono text-xs text-crt-700 ml-auto">
          {allEvents.length} event{allEvents.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Timeline SVG */}
      <div className="relative border border-neon-900/30 bg-lab-900/30">

        {/* Zoom controls */}
        <div className="absolute top-3 right-3 z-10 flex gap-1">
          {[
            { icon: <ZoomIn    className="w-3.5 h-3.5" />, dir: "in"    as const },
            { icon: <ZoomOut   className="w-3.5 h-3.5" />, dir: "out"   as const },
            { icon: <RotateCcw className="w-3.5 h-3.5" />, dir: "reset" as const },
          ].map(({ icon, dir }) => (
            <button
              key={dir}
              onClick={() => handleZoom(dir)}
              className="w-7 h-7 border border-neon-900/50 bg-lab-900/80
                text-crt-500 hover:text-neon-500 hover:border-neon-800/50
                flex items-center justify-center transition-all"
            >
              {icon}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="h-80 flex items-center justify-center">
            <p className="font-mono text-sm text-crt-600 animate-pulse">
              Mapping temporal events...
            </p>
          </div>
        ) : allEvents.length === 0 ? (
          <div className="h-80 flex flex-col items-center justify-center gap-3">
            <GitCommit className="w-10 h-10 text-neon-900" />
            <p className="font-mono text-sm text-crt-600">
              No events found in this configuration.
            </p>
          </div>
        ) : (
          <svg
            ref={svgRef}
            className="w-full"
            style={{ height: "320px" }}
          />
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-5">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full border-2 border-amber-500 bg-amber-500/20 flex items-center justify-center">
            <span className="text-amber-500 text-[6px]">★</span>
          </div>
          <span className="font-mono text-[10px] text-crt-600">Canon event (anime)</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full border border-neon-600 bg-neon-600/10" />
          <span className="font-mono text-[10px] text-crt-600">User-created event</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-8 h-px border-t-2 border-dashed border-crt-600" />
          <span className="font-mono text-[10px] text-crt-600">Non-canon / alternate line</span>
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <span className="font-mono text-[10px] text-crt-700">Click event to inspect</span>
        </div>
      </div>

      {/* Selected event detail */}
      <AnimatePresence>
        {selectedEvent && (
          <motion.div
            key={selectedEvent.id}
            className="border p-5 space-y-3"
            style={{
              borderColor: `${selectedEvent.color}44`,
              background:  `${selectedEvent.color}06`,
            }}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{    opacity: 0, y: 8 }}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {selectedEvent.isCanon
                    ? <Star className="w-3.5 h-3.5 text-amber-500" />
                    : <GitCommit className="w-3.5 h-3.5 text-neon-600" />
                  }
                  <span
                    className="font-pixel text-[9px] tracking-widest"
                    style={{ color: selectedEvent.color }}
                  >
                    {selectedEvent.isCanon ? "CANON EVENT" : "USER EVENT"}
                  </span>
                  {selectedEvent.isCanon && (
                    <span className="flex items-center gap-1 font-mono text-[9px] text-crt-600">
                      <Lock className="w-2.5 h-2.5" /> READ-ONLY
                    </span>
                  )}
                </div>
                <h2
                  className="font-pixel text-sm"
                  style={{ color: selectedEvent.color }}
                >
                  {selectedEvent.title}
                </h2>
              </div>
              <button
                onClick={() => setSelectedEvent(null)}
                className="font-mono text-xs text-crt-600 hover:text-crt-400 transition-colors shrink-0"
              >
                [CLOSE]
              </button>
            </div>

            <p className="font-mono text-sm text-crt-400 leading-relaxed">
              {selectedEvent.description}
            </p>

            <div
              className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t"
              style={{ borderColor: `${selectedEvent.color}22` }}
            >
              <EventMeta
                label="DATE"
                value={selectedEvent.eventDate.toLocaleDateString("en-US", {
                  year:  "numeric",
                  month: "long",
                  day:   "numeric",
                })}
              />
              <EventMeta
                label="TIME"
                value={selectedEvent.eventDate.toLocaleTimeString("en-US", {
                  hour:   "2-digit",
                  minute: "2-digit",
                  hour12: false,
                })}
              />
              <EventMeta
                label="WORLD LINE"
                value={selectedEvent.worldLineName}
                color={selectedEvent.color}
              />
              <EventMeta
                label="DIVERGENCE"
                value={`${selectedEvent.divergence.toFixed(6)}%`}
                color={selectedEvent.color}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Canon events quick list */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Info className="w-3.5 h-3.5 text-crt-600" />
          <p className="font-pixel text-[9px] text-crt-600 tracking-widest">
            CANON TIMELINE — ALPHA ATTRACTOR FIELD
          </p>
        </div>
        <div className="space-y-1">
          {CANON_EVENTS.map((event, i) => {
            const color = getDivergenceColor(event.divergence);
            return (
              <motion.button
                key={event.id}
                onClick={() => setSelectedEvent({
                  ...event,
                  eventDate: new Date(event.eventDate),
                  color,
                })}
                className="w-full flex items-center gap-3 px-3 py-2 text-left
                  border border-transparent hover:border-neon-900/30
                  hover:bg-neon-950/10 transition-all duration-150 group"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <span className="font-mono text-[10px] text-crt-700 w-4 shrink-0">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <Star className="w-3 h-3 text-amber-700 shrink-0" />
                <span className="font-mono text-xs text-crt-500 group-hover:text-neon-500 transition-colors flex-1 truncate">
                  {event.title}
                </span>
                <span className="font-mono text-[10px] text-crt-700 shrink-0">
                  {new Date(event.eventDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                </span>
                <span
                  className="font-diverge text-xs shrink-0 w-20 text-right tabular-nums"
                  style={{ color }}
                >
                  {event.divergence.toFixed(4)}%
                </span>
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function FilterChip({
  label,
  icon,
  active,
  color,
  onClick,
}: {
  label:   string;
  icon:    React.ReactNode;
  active:  boolean;
  color:   string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 px-3 py-1.5 border font-mono text-[10px]
        tracking-widest transition-all duration-200"
      style={{
        borderColor: active ? `${color}66` : "#1a1a1a",
        color:       active ? color : "#555",
        background:  active ? `${color}0a` : "transparent",
        boxShadow:   active ? `0 0 8px ${color}22` : "none",
      }}
    >
      {icon}
      {label}
    </button>
  );
}

function EventMeta({
  label,
  value,
  color = "#555555",
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div>
      <p className="font-mono text-[9px] text-crt-700 tracking-widest">{label}</p>
      <p className="font-mono text-xs mt-0.5" style={{ color }}>{value}</p>
    </div>
  );
}