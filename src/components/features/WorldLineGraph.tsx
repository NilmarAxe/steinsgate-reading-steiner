"use client";

// =============================================================================
// src/components/features/WorldLineGraph.tsx
// World Line Graph — D3 Force-Directed Divergence Map
// Reusable graph component showing branching world lines as an
// interactive force-directed network with live divergence updates.
// El Psy Kongroo.
// =============================================================================

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from "react";
import * as d3              from "d3";
import { motion }           from "framer-motion";
import { ZoomIn, ZoomOut, RotateCcw, Maximize2 } from "lucide-react";

import { getDivergenceColor, getDivergenceLabel } from "@/constants";
import { DIVERGENCE }                             from "@/constants";
import type { WorldLine, WorldLineState }          from "@/types";

// ---------------------------------------------------------------------------
// D3 node / link types
// ---------------------------------------------------------------------------

interface GraphNode extends d3.SimulationNodeDatum {
  id:              string;
  name:            string;
  divergenceValue: number;
  state:           WorldLineState;
  color:           string;
  dMailCount:      number;
  memberCount:     number;
  isCurrent:       boolean;
  radius:          number;
}

interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  id:     string;
  source: string | GraphNode;
  target: string | GraphNode;
  color:  string;
}

// ---------------------------------------------------------------------------
// Props / handle
// ---------------------------------------------------------------------------

export interface WorldLineGraphProps {
  /** World lines to render */
  worldLines:        WorldLine[];
  /** Currently active divergence value */
  currentDivergence: number;
  /** Height in px */
  height?:           number;
  /** Show node labels */
  showLabels?:       boolean;
  /** Show zoom controls */
  showControls?:     boolean;
  /** Callback when a node is clicked */
  onSelectWorldLine?:(wl: WorldLine) => void;
  /** Currently selected world line id */
  selectedId?:       string;
  /** Enable force simulation */
  animated?:         boolean;
  className?:        string;
}

export interface WorldLineGraphHandle {
  /** Zoom to fit all nodes */
  fitView: () => void;
  /** Center on a specific node */
  focusNode: (worldLineId: string) => void;
  /** Export SVG as data URL */
  exportSVG: () => string | null;
}

// ---------------------------------------------------------------------------
// Layout constants
// ---------------------------------------------------------------------------

const NODE_RADIUS_BASE    = 8;
const NODE_RADIUS_CURRENT = 14;
const NODE_RADIUS_CANON   = 10;
const LABEL_OFFSET_Y      = 22;
const FORCE_STRENGTH      = -120;
const FORCE_LINK_DISTANCE = 100;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export const WorldLineGraph = forwardRef<WorldLineGraphHandle, WorldLineGraphProps>(
  function WorldLineGraph(
    {
      worldLines,
      currentDivergence,
      height        = 480,
      showLabels    = true,
      showControls  = true,
      onSelectWorldLine,
      selectedId,
      animated      = true,
      className     = "",
    },
    ref
  ) {
    const svgRef      = useRef<SVGSVGElement>(null);
    const simRef      = useRef<d3.Simulation<GraphNode, GraphLink> | null>(null);
    const zoomRef     = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
    const nodeMapRef  = useRef<Map<string, GraphNode>>(new Map());

    const [tooltip, setTooltip] = useState<{
      x: number; y: number;
      wl: WorldLine;
    } | null>(null);

    // -----------------------------------------------------------------------
    // Build graph data from world lines
    // -----------------------------------------------------------------------

    const buildGraph = useCallback((): {
      nodes: GraphNode[];
      links: GraphLink[];
    } => {
      const nodes: GraphNode[] = worldLines.map((wl) => ({
        id:              wl.id,
        name:            wl.name,
        divergenceValue: wl.divergenceValue,
        state:           wl.state,
        color:           getDivergenceColor(wl.divergenceValue),
        dMailCount:      wl.dMailCount,
        memberCount:     wl.memberCount,
        isCurrent:       Math.abs(wl.divergenceValue - currentDivergence) < 0.000001,
        radius:          Math.abs(wl.divergenceValue - currentDivergence) < 0.000001
          ? NODE_RADIUS_CURRENT
          : wl.state === "STEINS_GATE"
            ? NODE_RADIUS_CANON
            : NODE_RADIUS_BASE,
      }));

      const links: GraphLink[] = worldLines
        .filter((wl) => wl.parentWorldLineId)
        .map((wl) => ({
          id:     `${wl.parentWorldLineId}-${wl.id}`,
          source: wl.parentWorldLineId!,
          target: wl.id,
          color:  getDivergenceColor(wl.divergenceValue),
        }));

      return { nodes, links };
    }, [worldLines, currentDivergence]);

    // -----------------------------------------------------------------------
    // D3 render
    // -----------------------------------------------------------------------

    useEffect(() => {
      if (!svgRef.current || worldLines.length === 0) return;

      const svg    = d3.select(svgRef.current);
      const width  = svgRef.current.clientWidth || 700;

      svg.selectAll("*").remove();

      // Defs
      const defs = svg.append("defs");

      // Glow filter
      const glow = defs.append("filter").attr("id", "wl-glow");
      glow.append("feGaussianBlur").attr("stdDeviation", "4").attr("result", "blur");
      glow.append("feComposite").attr("in", "SourceGraphic").attr("in2", "blur").attr("operator", "over");

      // Arrow marker
      defs.append("marker")
        .attr("id", "arrow")
        .attr("viewBox", "0 -4 8 8")
        .attr("refX", 14)
        .attr("refY", 0)
        .attr("markerWidth",  6)
        .attr("markerHeight", 6)
        .attr("orient", "auto")
        .append("path")
        .attr("d", "M0,-4L8,0L0,4")
        .attr("fill", "#333");

      // Container (zoomable)
      const g = svg.append("g").attr("class", "graph-container");

      // Zoom
      const zoom = d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.2, 3])
        .on("zoom", (event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
          g.attr("transform", String(event.transform));
        });

      svg.call(zoom);
      zoomRef.current = zoom;

      const { nodes, links } = buildGraph();
      nodeMapRef.current = new Map(nodes.map((n) => [n.id, n]));

      // Force simulation
      const sim = d3.forceSimulation<GraphNode, GraphLink>(nodes)
        .force("link", d3.forceLink<GraphNode, GraphLink>(links)
          .id((d) => d.id)
          .distance(FORCE_LINK_DISTANCE)
          .strength(0.4)
        )
        .force("charge", d3.forceManyBody().strength(FORCE_STRENGTH))
        .force("center", d3.forceCenter(width / 2, height / 2))
        .force("collision", d3.forceCollide<GraphNode>().radius((d) => d.radius + 12))
        .force("x", d3.forceX(width / 2).strength(0.05))
        .force("y", d3.forceY(height / 2).strength(0.05));

      simRef.current = sim;
      if (!animated) sim.stop();

      // Links
      const linkSel = g.append("g").attr("class", "links")
        .selectAll<SVGLineElement, GraphLink>("line")
        .data(links)
        .enter()
        .append("line")
        .attr("stroke",       (d) => `${d.color}55`)
        .attr("stroke-width", 1.5)
        .attr("stroke-dasharray", (_, i) => i % 3 === 0 ? "none" : "4,4")
        .attr("marker-end", "url(#arrow)");

      // Node groups
      const nodeSel = g.append("g").attr("class", "nodes")
        .selectAll<SVGGElement, GraphNode>("g")
        .data(nodes)
        .enter()
        .append("g")
        .attr("class", "node-group")
        .style("cursor", "pointer")
        .call(
          d3.drag<SVGGElement, GraphNode>()
            .on("start", (event, d) => {
              if (!event.active) sim.alphaTarget(0.3).restart();
              d.fx = d.x;
              d.fy = d.y;
            })
            .on("drag", (event, d) => {
              d.fx = event.x;
              d.fy = event.y;
            })
            .on("end", (event, d) => {
              if (!event.active) sim.alphaTarget(0);
              d.fx = null;
              d.fy = null;
            })
        )
        .on("click", (_event, d) => {
          const wl = worldLines.find((w) => w.id === d.id);
          if (wl) onSelectWorldLine?.(wl);
        })
        .on("mouseenter", (event, d) => {
          const wl = worldLines.find((w) => w.id === d.id);
          if (!wl) return;
          const rect = svgRef.current!.getBoundingClientRect();
          setTooltip({
            x:  event.clientX - rect.left + 12,
            y:  event.clientY - rect.top  - 8,
            wl,
          });
        })
        .on("mouseleave", () => setTooltip(null));

      // Outer pulse ring (current / steins;gate)
      nodeSel
        .filter((d) => d.isCurrent || d.state === "STEINS_GATE")
        .append("circle")
        .attr("r", (d) => d.radius + 8)
        .attr("fill", "none")
        .attr("stroke", (d) => d.color)
        .attr("stroke-width", 0.5)
        .attr("opacity", 0.35)
        .attr("class", "pulse-ring");

      // Main circle
      nodeSel
        .append("circle")
        .attr("r", (d) => d.radius)
        .attr("fill", (d) => `${d.color}18`)
        .attr("stroke", (d) =>
          d.id === selectedId ? d.color : `${d.color}bb`
        )
        .attr("stroke-width", (d) =>
          d.isCurrent || d.id === selectedId ? 2.5 : 1
        )
        .style("filter", (d) =>
          d.isCurrent || d.state === "STEINS_GATE" ? "url(#wl-glow)" : "none"
        );

      // State icon text
      nodeSel
        .append("text")
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .attr("font-size", (d) => `${d.radius * 0.9}px`)
        .attr("fill", (d) => d.color)
        .attr("pointer-events", "none")
        .text((d) => {
          if (d.state === "STEINS_GATE") return "✦";
          if (d.isCurrent)               return "◆";
          if (d.state === "COLLAPSED")   return "✕";
          return "";
        });

      // Divergence value label
      if (showLabels) {
        nodeSel
          .append("text")
          .attr("text-anchor", "middle")
          .attr("dy", (d) => -(d.radius + 6))
          .attr("font-family", "VT323, monospace")
          .attr("font-size", "10px")
          .attr("fill", (d) => d.color)
          .attr("opacity", 0.8)
          .attr("pointer-events", "none")
          .text((d) => d.divergenceValue.toFixed(4));

        // Name label
        nodeSel
          .append("text")
          .attr("text-anchor", "middle")
          .attr("dy", (d) => d.radius + LABEL_OFFSET_Y)
          .attr("font-family", "VT323, monospace")
          .attr("font-size", "11px")
          .attr("fill", "#555")
          .attr("pointer-events", "none")
          .text((d) =>
            d.name.length > 16 ? d.name.slice(0, 14) + "…" : d.name
          );
      }

      // Simulation tick
      if (animated) {
        sim.on("tick", () => {
          linkSel
            .attr("x1", (d) => (d.source as GraphNode).x ?? 0)
            .attr("y1", (d) => (d.source as GraphNode).y ?? 0)
            .attr("x2", (d) => (d.target as GraphNode).x ?? 0)
            .attr("y2", (d) => (d.target as GraphNode).y ?? 0);

          nodeSel.attr("transform", (d) =>
            `translate(${d.x ?? 0},${d.y ?? 0})`
          );
        });
      } else {
        // Static layout — run ticks manually
        sim.tick(300);
        linkSel
          .attr("x1", (d) => (d.source as GraphNode).x ?? 0)
          .attr("y1", (d) => (d.source as GraphNode).y ?? 0)
          .attr("x2", (d) => (d.target as GraphNode).x ?? 0)
          .attr("y2", (d) => (d.target as GraphNode).y ?? 0);
        nodeSel.attr("transform", (d) =>
          `translate(${d.x ?? 0},${d.y ?? 0})`
        );
      }

      // Initial fit view
      setTimeout(() => fitViewInternal(svg, g, zoom, width, height), 200);

      return () => {
        sim.stop();
      };
    }, [worldLines, currentDivergence, selectedId, showLabels, animated, buildGraph, onSelectWorldLine, height]);

    // -----------------------------------------------------------------------
    // Zoom helpers
    // -----------------------------------------------------------------------

    const fitViewInternal = (
      svg:    d3.Selection<SVGSVGElement, unknown, null, undefined>,
      g:      d3.Selection<SVGGElement, unknown, null, undefined>,
      zoom:   d3.ZoomBehavior<SVGSVGElement, unknown>,
      width:  number,
      height: number
    ) => {
      const bounds = (g.node() as SVGGElement)?.getBBox();
      if (!bounds || bounds.width === 0) return;

      const scale   = 0.85 / Math.max(bounds.width / width, bounds.height / height);
      const tx      = (width  - scale * (bounds.x * 2 + bounds.width))  / 2;
      const ty      = (height - scale * (bounds.y * 2 + bounds.height)) / 2;

      svg.transition().duration(500).call(
        zoom.transform,
        d3.zoomIdentity.translate(tx, ty).scale(scale)
      );
    };

    const handleZoom = (dir: "in" | "out" | "reset") => {
      if (!svgRef.current || !zoomRef.current) return;
      const svg  = d3.select(svgRef.current);
      const zoom = zoomRef.current;
      if (dir === "reset") {
        const g = svg.select<SVGGElement>("g.graph-container");
        const w = svgRef.current.clientWidth;
        fitViewInternal(svg, g, zoom, w, height);
      } else {
        svg.transition().duration(250).call(
          zoom.scaleBy,
          dir === "in" ? 1.4 : 0.72
        );
      }
    };

    // -----------------------------------------------------------------------
    // Imperative handle
    // -----------------------------------------------------------------------

    useImperativeHandle(ref, () => ({
      fitView() {
        if (!svgRef.current || !zoomRef.current) return;
        const svg  = d3.select(svgRef.current);
        const g    = svg.select<SVGGElement>("g.graph-container");
        const zoom = zoomRef.current;
        const w    = svgRef.current.clientWidth;
        fitViewInternal(svg, g, zoom, w, height);
      },
      focusNode(worldLineId: string) {
        const node = nodeMapRef.current.get(worldLineId);
        if (!node || !svgRef.current || !zoomRef.current) return;
        const svg  = d3.select(svgRef.current);
        const zoom = zoomRef.current;
        const w    = svgRef.current.clientWidth;
        svg.transition().duration(600).call(
          zoom.transform,
          d3.zoomIdentity
            .translate(w / 2 - (node.x ?? 0), height / 2 - (node.y ?? 0))
            .scale(1.5)
        );
      },
      exportSVG() {
        if (!svgRef.current) return null;
        const serializer = new XMLSerializer();
        return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
          serializer.serializeToString(svgRef.current)
        )}`;
      },
    }), [height]);

    // -----------------------------------------------------------------------
    // Render
    // -----------------------------------------------------------------------

    return (
      <div className={`relative select-none ${className}`} style={{ height }}>

        {/* SVG */}
        <svg
          ref={svgRef}
          className="w-full h-full"
          style={{ background: "transparent" }}
        />

        {/* Tooltip */}
        {tooltip && (
          <div
            className="absolute z-20 pointer-events-none"
            style={{ left: tooltip.x, top: tooltip.y }}
          >
            <motion.div
              className="border border-neon-800/50 bg-lab-900/95 px-3 py-2 space-y-1 min-w-[160px]"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.1 }}
            >
              <p
                className="font-mono text-xs font-medium truncate"
                style={{ color: getDivergenceColor(tooltip.wl.divergenceValue) }}
              >
                {tooltip.wl.name}
              </p>
              <p
                className="font-diverge text-sm tabular-nums"
                style={{ color: getDivergenceColor(tooltip.wl.divergenceValue) }}
              >
                {tooltip.wl.divergenceValue.toFixed(6)}%
              </p>
              <p className="font-mono text-[10px] text-crt-600">
                {tooltip.wl.dMailCount} D-Mails · {tooltip.wl.memberCount} members
              </p>
              <p
                className="font-pixel text-[8px] tracking-widest"
                style={{ color: getDivergenceColor(tooltip.wl.divergenceValue) }}
              >
                {getDivergenceLabel(tooltip.wl.divergenceValue).replace(/_/g, " ")}
              </p>
            </motion.div>
          </div>
        )}

        {/* Zoom controls */}
        {showControls && (
          <div className="absolute top-3 right-3 flex flex-col gap-1">
            {[
              { icon: <ZoomIn    className="w-3.5 h-3.5" />, dir: "in"    as const },
              { icon: <ZoomOut   className="w-3.5 h-3.5" />, dir: "out"   as const },
              { icon: <RotateCcw className="w-3.5 h-3.5" />, dir: "reset" as const },
            ].map(({ icon, dir }) => (
              <button
                key={dir}
                type="button"
                onClick={() => handleZoom(dir)}
                className="w-7 h-7 border border-neon-900/50 bg-lab-900/80
                  text-crt-500 hover:text-neon-500 hover:border-neon-800/60
                  flex items-center justify-center transition-all duration-150"
              >
                {icon}
              </button>
            ))}
          </div>
        )}

        {/* Legend */}
        <div className="absolute bottom-3 left-3 flex flex-wrap gap-3">
          {[
            { icon: "◆", label: "Current",     color: "#00ff00" },
            { icon: "✦", label: "Steins;Gate", color: "#ffcc00" },
            { icon: "●", label: "Active",       color: "#00ff00" },
            { icon: "✕", label: "Collapsed",   color: "#333333" },
          ].map((item) => (
            <div key={item.label} className="flex items-center gap-1">
              <span className="text-[10px]" style={{ color: item.color }}>
                {item.icon}
              </span>
              <span className="font-mono text-[9px] text-crt-600">{item.label}</span>
            </div>
          ))}
        </div>

        {/* Empty state */}
        {worldLines.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center">
            <p className="font-mono text-sm text-crt-600">
              No world lines to display.
            </p>
          </div>
        )}
      </div>
    );
  }
);

WorldLineGraph.displayName = "WorldLineGraph";
export default WorldLineGraph;