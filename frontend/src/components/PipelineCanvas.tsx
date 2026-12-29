import { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
} from '@xyflow/react';
import { X } from 'lucide-react';
import type {
  ActivePacket,
  AppSnapshot,
  Lang,
  MediaTrace,
  ServiceId,
} from '../../../shared/types';
import { AnimatedEdge, type AnimatedEdgeData } from './AnimatedEdge';
import { ServiceNode, type ServiceNodeData } from './ServiceNode';

interface PipelineCanvasProps {
  lang: Lang;
  snapshot: AppSnapshot;
  packets: ActivePacket[];
  pulseNodes: Record<string, number>;
  selectedServiceId: ServiceId | null;
  selectedTrace: MediaTrace | null;
  onSelectService: (id: ServiceId | null) => void;
  onClearTrace: () => void;
}

const nodeTypes = { serviceNode: ServiceNode };
const edgeTypes = { animatedEdge: AnimatedEdge };

export function PipelineCanvas({
  lang,
  snapshot,
  packets,
  pulseNodes,
  selectedServiceId,
  selectedTrace,
  onSelectService,
  onClearTrace,
}: PipelineCanvasProps) {
  const traceNodeSet = useMemo(() => {
    if (!selectedTrace) return null;
    const set = new Set<ServiceId>();
    for (const s of selectedTrace.steps) {
      set.add(s.service);
      if (s.targetService) set.add(s.targetService);
    }
    return set;
  }, [selectedTrace]);

  const traceEdgeSet = useMemo(() => {
    if (!selectedTrace) return null;
    const set = new Set<string>();
    for (const s of selectedTrace.steps) {
      if (s.edgeId) set.add(s.edgeId);
    }
    return set;
  }, [selectedTrace]);

  const nodes: Node<ServiceNodeData>[] = useMemo(() => {
    return snapshot.definitions.map((def) => {
      const runtime = snapshot.runtime[def.id];
      const isHighlighted = traceNodeSet ? traceNodeSet.has(def.id) : false;
      const isDimmed = traceNodeSet ? !traceNodeSet.has(def.id) : false;
      return {
        id: def.id,
        type: 'serviceNode',
        position: def.position,
        data: {
          def,
          runtime,
          lang,
          isPulsing: Boolean(pulseNodes[def.id]),
          isHighlighted,
          isDimmed,
          isSelected: selectedServiceId === def.id,
        },
      };
    });
  }, [snapshot.definitions, snapshot.runtime, lang, pulseNodes, traceNodeSet, selectedServiceId]);

  const edges: Edge<AnimatedEdgeData>[] = useMemo(() => {
    return snapshot.edges.map((e) => {
      const edgePackets = packets.filter((p) => p.edgeId === e.id);
      const isHighlighted = traceEdgeSet ? traceEdgeSet.has(e.id) : false;
      const isDimmed = traceEdgeSet ? !traceEdgeSet.has(e.id) : false;
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        type: 'animatedEdge',
        animated: false,
        data: {
          packets: edgePackets,
          isHighlighted,
          isDimmed,
          edgeType: e.edgeType,
        },
      };
    });
  }, [snapshot.edges, packets, traceEdgeSet]);

  return (
    <div className="relative w-full h-full bg-slate-950">
      {/* Stage Legend Bar */}
      <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 backdrop-blur text-[11px] text-slate-300 pointer-events-auto">
          <span className="font-medium text-sky-400">{lang === 'en' ? '1. Requests' : '1. Aanvraag'}</span>
          <span className="text-slate-600">→</span>
          <span className="font-medium text-amber-400">{lang === 'en' ? '2. *arr Core' : '2. *arr Beheer'}</span>
          <span className="text-slate-600">→</span>
          <span className="font-medium text-orange-400">{lang === 'en' ? '3. Search & Download' : '3. Zoeken & Download'}</span>
          <span className="text-slate-600">→</span>
          <span className="font-medium text-violet-400">{lang === 'en' ? '4. Post-Process' : '4. Nabewerking'}</span>
          <span className="text-slate-600">→</span>
          <span className="font-medium text-emerald-400">{lang === 'en' ? '5. Playback & Lifecycle' : '5. Kijken & Lifecycle'}</span>
        </div>

        {selectedTrace && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/40 backdrop-blur text-xs text-sky-200 pointer-events-auto">
            <span>
              Trace filter: <strong className="text-white">{selectedTrace.mediaTitle}</strong> ({selectedTrace.progress}%)
            </span>
            <button
              onClick={onClearTrace}
              className="p-0.5 rounded hover:bg-sky-500/30 transition"
              title={lang === 'en' ? 'Clear trace filter' : 'Wis trace filter'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        fitViewOptions={{ padding: 0.14 }}
        minZoom={0.45}
        maxZoom={1.5}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => onSelectService(node.id as ServiceId)}
        onPaneClick={() => onSelectService(null)}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#1e293b" />
        <Controls position="bottom-left" showInteractive={false} />
        <MiniMap
          position="bottom-right"
          nodeColor={(node) => {
            const d = node.data as ServiceNodeData | undefined;
            if (!d) return '#334155';
            if (d.runtime.errorCount > 0 || d.runtime.status === 'offline') return '#f43f5e';
            if (d.runtime.warningCount > 0) return '#fbbf24';
            return d.def.accentColor;
          }}
          maskColor="rgba(2, 6, 23, 0.7)"
        />
      </ReactFlow>
    </div>
  );
}
