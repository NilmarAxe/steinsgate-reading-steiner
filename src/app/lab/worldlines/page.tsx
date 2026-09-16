"use client";

// =============================================================================
// src/app/worldlines/page.tsx
// World Lines — Divergence Map & Timeline Visualizer
// Interactive D3 tree of all world lines branching from the origin.
// El Psy Kongroo.
// =============================================================================

import { useEffect, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence }                  from "framer-motion";
import * as d3                                      from "d3";
import {
  GitBranch,
  Activity,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Info,
  Star,
  AlertTriangle,
  Circle,
} from "lucide-react";

import { DIVERGENCE, WORLD_LINE_PRESETS }            from "@/constants";
import { getDivergenceColor, getDivergenceLabel }    from "@/constants";
import type { WorldLine, WorldLineNode, WorldLineState } from "@/types";

// ---------------------------------------------------------------------------
// D3 tree node shape
// ---------------------------------------------------------------------------

interface TreeNode {
  id:              string;
  name:            string;
  divergenceValue: number;
  state:           WorldLineState;
  color:           string;
  description:     string | null;
  dMailCount:      number;
  memberCount:     number;
  children?:       TreeNode[];
  depth:           number;
  isCurrentLine:   boolean;
}

// ---------------------------------------------------------------------------
// State label config
// ---------------------------------------------------------------------------

const STATE_CONFIG: Record<WorldLineState, { label: string; icon: React.ReactNode; color: string }> = {
  ACTIVE:      { label: "Active",      icon: <Circle      className="w-3 h-3" />, color: "#00ff00" },
  DIVERGED:    { label: "Diverged",    icon: <GitBranch   className="w-3 h-3" />, color: "#3b82f6" },
  COLLAPSED:   { label: "Collapsed",   icon: <AlertTriangle className="w-3 h-3" />, color: "#555555" },
  CONVERGENT:  { label: "Convergent",  icon: <Activity    className="w-3 h-3" />, color: "#ffcc00" },
  STEINS_GATE: { label: "Steins;Gate", icon: <Star        className="w-3 h-3" />, color: "#ffcc00" },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function WorldLinesPage() {
  const svgRef                        = useRef<SVGSVGElement>(null);
  const [worldLines, setWorldLines]   = useState<WorldLine[]>([]);
  const [selected, setSelected]       = useState<WorldLine | null>(null);
  const [currentDiv, setCurrentDiv]   = useState(DIVERGENCE.INITIAL);
  const [loading, setLoading]         = useState(true);
  const [view, setView]               = useState<"graph" | "list">("graph");
  const zoomRef                       = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);

  // -------------------------------------------------------------------------
  // Fetch world lines
  // -------------------------------------------------------------------------

  const fetchWorldLines = useCallback(async () => {
    try {
      const [wlRes, divRes] = await Promise.all([
        fetch("/api/worldlines?pageSize=100"),
        fetch("/api/divergence"),
      ]);

      const [wlData, divData] = await Promise.all([
        wlRes.ok  ? wlRes.json()  : null,
        divRes.ok ? divRes.json() : null,
      ]) as [
        { data: { data: WorldLine[] } } | null,
        { data: { value: number } }    | null,
      ];

      if (wlData) setWorldLines(wlData.data.data);
      if (divData) setCurrentDiv(divData.data.value);
    } catch (err) {
      console.error("[WorldLines] Fetch error:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void fetchWorldLines(); }, [fetchWorldLines]);

  // -------------------------------------------------------------------------
  // Build D3 tree
  // -------------------------------------------------------------------------

  useEffect(() => {
    if (view !== "graph" || !svgRef.current || worldLines.length === 0) return;

    const svg    = d3.select(svgRef.current);
    const width  = svgRef.current.clientWidth  || 800;
    const height = svgRef.current.clientHeight || 500;

    svg.selectAll("*").remove();

    // Build hierarchy from flat world line list
    const root = buildHierarchy(worldLines, currentDiv);
    if (!root) return;

    const hierarchy = d3.hierarchy<TreeNode>(root);
    const treeLayout = d3.tree<TreeNode>()
      .size([height - 80, width - 200])
      .separation((a, b) => (a.parent === b.parent ? 1.2 : 2));

    treeLayout(hierarchy);

    // Container group (zoomable)
    const g = svg
      .append("g")
      .attr("transform", "translate(80, 40)");

    // Zoom behavior
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 2.5])
      .on("zoom", (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        g.attr("transform", String(event.transform));
      });

    svg.call(zoom);
    zoomRef.current = zoom;

    // Links
    g.selectAll<SVGPathElement, d3.HierarchyLink<TreeNode>>(".link")
      .data(hierarchy.links())
      .enter()
      .append("path")
      .attr("class", "link")
      .attr("fill", "none")
      .attr("stroke", (d) => `${d.target.data.color}44`)
      .attr("stroke-width", 1.5)
      .attr("stroke-dasharray", (d) =>
        d.target.data.state === "COLLAPSED" ? "4,4" : "none"
      )
      .attr("d", d3.linkHorizontal<
        d3.HierarchyLink<TreeNode>,
        d3.HierarchyPointNode<TreeNode>
      >()
        .x((n) => (n as d3.HierarchyPointNode<TreeNode>).y)
        .y((n) => (n as d3.HierarchyPointNode<TreeNode>).x)
      );

    // Node groups
    const nodes = g
      .selectAll<SVGGElement, d3.HierarchyPointNode<TreeNode>>(".node")
      .data(hierarchy.descendants())
      .enter()
      .append("g")
      .attr("class", "node")
      .attr("transform", (d) => `translate(${d.y},${d.x})`)
      .style("cursor", "pointer")
      .on("click", (_event, d) => {
        setSelected(worldLines.find((w) => w.id === d.data.id) ?? null);
      });

    // Outer glow ring (active / steins;gate only)
    nodes
      .filter((d) => d.data.state === "ACTIVE" || d.data.state === "STEINS_GATE")
      .append("circle")
      .attr("r", 12)
      .attr("fill", "none")
      .attr("stroke", (d) => d.data.color)
      .attr("stroke-width", 0.5)
      .attr("opacity", 0.4)
      .attr("class", "glow-ring");

    // Node circle
    nodes
      .append("circle")
      .attr("r", (d) => d.data.isCurrentLine ? 8 : 6)
      .attr("fill", (d) => `${d.data.color}22`)
      .attr("stroke", (d) => d.data.color)
      .attr("stroke-width", (d) => d.data.isCurrentLine ? 2 : 1)
      .style("filter", (d) =>
        d.data.isCurrentLine ? `drop-shadow(0 0 6px ${d.data.color})` : "none"
      );

    // Divergence value label
    nodes
      .append("text")
      .attr("dy", -14)
      .attr("text-anchor", "middle")
      .attr("fill", (d) => d.data.color)
      .attr("font-family", "VT323, monospace")
      .attr("font-size", "11px")
      .attr("opacity", 0.85)
      .text((d) => d.data.divergenceValue.toFixed(4));

    // World line name
    nodes
      .append("text")
      .attr("dy", 22)
      .attr("text-anchor", "middle")
      .attr("fill", "#555555")
      .attr("font-family", "VT323, monospace")
      .attr("font-size", "10px")
      .text((d) =>
        d.data.name.length > 18 ? d.data.name.slice(0, 16) + "…" : d.data.name
      );

    // Current line indicator
    nodes
      .filter((d) => d.data.isCurrentLine)
      .append("text")
      .attr("dy", 34)
      .attr("text-anchor", "middle")
      .attr("fill", "#00ff00")
      .attr("font-family", "VT323, monospace")
      .attr("font-size", "9px")
      .text("◄ YOU ARE HERE");

  }, [worldLines, currentDiv, view]);

  // -------------------------------------------------------------------------
  // Zoom controls
  // -------------------------------------------------------------------------

  const handleZoom = (direction: "in" | "out" | "reset") => {
    if (!svgRef.current || !zoomRef.current) return;
    const svg  = d3.select(svgRef.current);
    const zoom = zoomRef.current;

    if (direction === "reset") {
      svg.transition().duration(400).call(zoom.transform, d3.zoomIdentity);
    } else {
      svg.transition().duration(300).call(
        direction === "in" ? zoom.scaleBy : zoom.scaleBy,
        direction === "in" ? 1.3 : 0.77
      );
    }
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const currentColor = getDivergenceColor(currentDiv);
  const currentLabel = getDivergenceLabel(currentDiv);

  return (
    <div className="max-w-7xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-crt-600 tracking-widest mb-1">
            TEMPORAL DIVERGENCE MAP
          </p>
          <h1 className="font-pixel text-lg text-neon-500 text-glow-green">
            WORLD LINES
          </h1>
        </div>

        {/* Divergence display */}
        <div
          className="flex items-center gap-4 px-4 py-3 border"
          style={{ borderColor: `${currentColor}44` }}
        >
          <div>
            <p className="font-mono text-[10px] text-crt-600 tracking-widest">
              DIVERGENCE
            </p>
            <p
              className="font-diverge text-xl tabular-nums tracking-wider"
              style={{ color: currentColor, textShadow: `0 0 10px ${currentColor}88` }}
            >
              {currentDiv.toFixed(6)}%
            </p>
          </div>
          <div className="text-right">
            <p
              className="font-pixel text-[9px] tracking-widest"
              style={{ color: currentColor }}
            >
              {currentLabel.replace(/_/g, " ")}
            </p>
            <p className="font-mono text-[10px] text-crt-600 mt-0.5">
              {worldLines.length} world line{worldLines.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
      </div>

      {/* View toggle */}
      <div className="flex border-b border-neon-900/50">
        {(["graph", "list"] as const).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={`
              px-6 py-2.5 font-pixel text-[9px] tracking-widest transition-all duration-200
              flex items-center gap-2
              ${view === v
                ? "text-neon-500 border-b-2 border-neon-500 -mb-px"
                : "text-crt-600 hover:text-crt-400"
              }
            `}
          >
            {v === "graph" ? <GitBranch className="w-3 h-3" /> : <Activity className="w-3 h-3" />}
            {v.toUpperCase()} VIEW
          </button>
        ))}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Graph view                                                          */}
      {/* ------------------------------------------------------------------ */}
      <AnimatePresence mode="wait">
        {view === "graph" && (
          <motion.div
            key="graph"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{    opacity: 0 }}
            className="relative"
          >
            {/* Zoom controls */}
            <div className="absolute top-3 right-3 z-10 flex flex-col gap-1">
              {[
                { icon: <ZoomIn   className="w-4 h-4" />, action: "in"    as const },
                { icon: <ZoomOut  className="w-4 h-4" />, action: "out"   as const },
                { icon: <RotateCcw className="w-4 h-4" />, action: "reset" as const },
              ].map(({ icon, action }) => (
                <button
                  key={action}
                  onClick={() => handleZoom(action)}
                  className="w-8 h-8 border border-neon-900/50 bg-lab-900/80 text-crt-500
                    hover:text-neon-500 hover:border-neon-700/50 flex items-center justify-center
                    transition-all duration-150"
                >
                  {icon}
                </button>
              ))}
            </div>

            {/* SVG canvas */}
            <div className="border border-neon-900/30 bg-lab-900/30">
              {loading ? (
                <div className="h-[500px] flex items-center justify-center">
                  <p className="font-mono text-sm text-crt-600 animate-pulse">
                    Mapping world lines...
                  </p>
                </div>
              ) : (
                <svg
                  ref={svgRef}
                  className="w-full"
                  style={{ height: "500px" }}
                />
              )}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap gap-4 mt-3">
              {Object.entries(STATE_CONFIG).map(([state, cfg]) => (
                <div key={state} className="flex items-center gap-1.5">
                  <span style={{ color: cfg.color }}>{cfg.icon}</span>
                  <span className="font-mono text-[10px] text-crt-600">{cfg.label}</span>
                </div>
              ))}
              <div className="flex items-center gap-1.5 ml-auto">
                <span className="font-mono text-[10px] text-crt-700">
                  Click a node to inspect
                </span>
              </div>
            </div>
          </motion.div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* List view                                                         */}
        {/* ---------------------------------------------------------------- */}
        {view === "list" && (
          <motion.div
            key="list"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{    opacity: 0 }}
            className="space-y-2"
          >
            {loading ? (
              <div className="space-y-2 animate-pulse">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-20 bg-neon-950/20 border border-neon-900/20" />
                ))}
              </div>
            ) : worldLines.length === 0 ? (
              <div className="flex flex-col items-center py-16 gap-3">
                <GitBranch className="w-10 h-10 text-neon-900" />
                <p className="font-mono text-sm text-crt-600">
                  No world lines detected in this timeline.
                </p>
              </div>
            ) : (
              worldLines
                .sort((a, b) => a.divergenceValue - b.divergenceValue)
                .map((wl) => (
                  <WorldLineCard
                    key={wl.id}
                    worldLine={wl}
                    isCurrent={Math.abs(wl.divergenceValue - currentDiv) < 0.000001}
                    onClick={() => setSelected(wl)}
                    isSelected={selected?.id === wl.id}
                  />
                ))
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------------ */}
      {/* Selected world line detail panel                                    */}
      {/* ------------------------------------------------------------------ */}
      <AnimatePresence>
        {selected && (
          <motion.div
            key={selected.id}
            className="border p-5 space-y-4"
            style={{ borderColor: `${selected.color}44`, background: `${selected.color}05` }}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y:  0 }}
            exit={{    opacity: 0, y: 10 }}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span style={{ color: selected.color }}>
                    {STATE_CONFIG[selected.state].icon}
                  </span>
                  <span
                    className="font-pixel text-[9px] tracking-widest"
                    style={{ color: selected.color }}
                  >
                    {STATE_CONFIG[selected.state].label.toUpperCase()}
                  </span>
                </div>
                <h2
                  className="font-pixel text-sm"
                  style={{ color: selected.color }}
                >
                  {selected.name}
                </h2>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="font-mono text-xs text-crt-600 hover:text-crt-400 transition-colors"
              >
                [CLOSE]
              </button>
            </div>

            {selected.description && (
              <p className="font-mono text-sm text-crt-400 leading-relaxed">
                {selected.description}
              </p>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t"
              style={{ borderColor: `${selected.color}22` }}>
              <DetailItem
                label="DIVERGENCE"
                value={`${selected.divergenceValue.toFixed(6)}%`}
                color={selected.color}
              />
              <DetailItem
                label="D-MAILS"
                value={String(selected.dMailCount)}
              />
              <DetailItem
                label="MEMBERS"
                value={String(selected.memberCount)}
              />
              <DetailItem
                label="CREATED"
                value={new Date(selected.createdAt).toLocaleDateString("en-US")}
              />
            </div>

            {selected.collapsedAt && (
              <p className="font-mono text-xs text-crt-600">
                Collapsed at:{" "}
                {new Date(selected.collapsedAt).toLocaleString("en-US")}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ------------------------------------------------------------------ */}
      {/* Attractor field info                                               */}
      {/* ------------------------------------------------------------------ */}
      <motion.div
        className="grid grid-cols-1 sm:grid-cols-3 gap-3"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
      >
        {[
          {
            label:  "ALPHA ATTRACTOR FIELD",
            range:  "0.000000 — 0.999999%",
            desc:   "SERN completes time travel. Mayuri's fate is sealed.",
            color:  "#00ff00",
          },
          {
            label:  "STEINS;GATE",
            range:  "1.048596%",
            desc:   "The one true world line. Everyone survives.",
            color:  "#ffcc00",
          },
          {
            label:  "BETA ATTRACTOR FIELD",
            range:  "1.000001 — 9.999999%",
            desc:   "SERN dominance. Dystopian future.",
            color:  "#c8102e",
          },
        ].map((field) => (
          <div
            key={field.label}
            className="p-4 border"
            style={{ borderColor: `${field.color}33`, background: `${field.color}05` }}
          >
            <p className="font-pixel text-[9px] tracking-widest mb-1" style={{ color: field.color }}>
              {field.label}
            </p>
            <p className="font-diverge text-sm mb-2" style={{ color: field.color }}>
              {field.range}
            </p>
            <p className="font-mono text-xs text-crt-600 leading-relaxed">
              {field.desc}
            </p>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function WorldLineCard({
  worldLine,
  isCurrent,
  onClick,
  isSelected,
}: {
  worldLine:  WorldLine;
  isCurrent:  boolean;
  onClick:    () => void;
  isSelected: boolean;
}) {
  const cfg = STATE_CONFIG[worldLine.state];

  return (
    <motion.button
      layout
      onClick={onClick}
      className="w-full flex items-center gap-4 p-4 border text-left transition-all duration-200"
      style={{
        borderColor: isSelected
          ? worldLine.color
          : isCurrent
            ? `${worldLine.color}44`
            : "#1a1a1a",
        background: isSelected ? `${worldLine.color}08` : "transparent",
        boxShadow:  isSelected ? `0 0 12px ${worldLine.color}22` : "none",
      }}
      whileHover={{ borderColor: `${worldLine.color}66` }}
    >
      {/* State icon */}
      <span style={{ color: cfg.color }} className="shrink-0">
        {cfg.icon}
      </span>

      {/* Divergence value */}
      <span
        className="font-diverge text-lg tabular-nums shrink-0 w-28"
        style={{ color: worldLine.color }}
      >
        {worldLine.divergenceValue.toFixed(6)}%
      </span>

      {/* Name + description */}
      <div className="flex-1 min-w-0">
        <p className="font-mono text-sm truncate" style={{ color: worldLine.color }}>
          {worldLine.name}
          {isCurrent && (
            <span className="ml-2 text-[10px] text-neon-600">◄ CURRENT</span>
          )}
        </p>
        {worldLine.description && (
          <p className="font-mono text-xs text-crt-600 truncate mt-0.5">
            {worldLine.description}
          </p>
        )}
      </div>

      {/* Stats */}
      <div className="text-right shrink-0 hidden sm:block">
        <p className="font-mono text-[10px] text-crt-600">
          {worldLine.dMailCount} D-Mails
        </p>
        <p className="font-mono text-[10px] text-crt-600">
          {worldLine.memberCount} member{worldLine.memberCount !== 1 ? "s" : ""}
        </p>
      </div>

      {/* State badge */}
      <span
        className="font-pixel text-[8px] tracking-widest shrink-0 px-2 py-1 border"
        style={{ color: cfg.color, borderColor: `${cfg.color}44` }}
      >
        {cfg.label.toUpperCase()}
      </span>
    </motion.button>
  );
}

function DetailItem({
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
      <p className="font-mono text-sm mt-0.5" style={{ color }}>{value}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hierarchy builder — converts flat WorldLine[] to TreeNode tree
// ---------------------------------------------------------------------------

function buildHierarchy(
  worldLines: WorldLine[],
  currentDiv: number
): TreeNode | null {
  if (worldLines.length === 0) return null;

  const map = new Map<string, TreeNode>();

  // First pass — create all nodes
  worldLines.forEach((wl) => {
    map.set(wl.id, {
      id:              wl.id,
      name:            wl.name,
      divergenceValue: wl.divergenceValue,
      state:           wl.state,
      color:           getDivergenceColor(wl.divergenceValue),
      description:     wl.description,
      dMailCount:      wl.dMailCount,
      memberCount:     wl.memberCount,
      depth:           0,
      isCurrentLine:   Math.abs(wl.divergenceValue - currentDiv) < 0.000001,
      children:        [],
    });
  });

  // Second pass — link parent → children
  let root: TreeNode | null = null;
  worldLines.forEach((wl) => {
    const node = map.get(wl.id)!;
    if (wl.parentWorldLineId) {
      const parent = map.get(wl.parentWorldLineId);
      if (parent) {
        parent.children = parent.children ?? [];
        parent.children.push(node);
      }
    } else {
      root = node;
    }
  });

  // Fallback: if no explicit root found, use lowest divergence
  if (!root) {
    const sorted = [...map.values()].sort(
      (a, b) => a.divergenceValue - b.divergenceValue
    );
    root = sorted[0] ?? null;
  }

  return root;
}