import { memo } from 'react';
import { BaseEdge, getBezierPath, type EdgeProps } from '@xyflow/react';
import type { ActivePacket } from '../../../shared/types';

export interface AnimatedEdgeData extends Record<string, unknown> {
  packets: ActivePacket[];
  isHighlighted: boolean;
  isDimmed: boolean;
  edgeType?: 'normal' | 'feedback' | 'cleanup';
}

export const AnimatedEdge = memo(function AnimatedEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps) {
  const edgeData = (data || {}) as AnimatedEdgeData;
  const packets = edgeData.packets || [];
  const isActive = packets.length > 0 || edgeData.isHighlighted;

  const [edgePath] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    curvature: edgeData.edgeType === 'feedback' || edgeData.edgeType === 'cleanup' ? 0.45 : 0.28,
  });

  const latestSeverity = packets[packets.length - 1]?.severity;
  let strokeColor = '#334155';
  if (isActive) {
    if (latestSeverity === 'error') strokeColor = '#f43f5e';
    else if (latestSeverity === 'warning') strokeColor = '#fbbf24';
    else if (latestSeverity === 'success') strokeColor = '#34d399';
    else strokeColor = '#38bdf8';
  } else if (edgeData.edgeType === 'cleanup') {
    strokeColor = '#3f2e3e';
  } else if (edgeData.edgeType === 'feedback') {
    strokeColor = '#283852';
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: strokeColor,
          strokeWidth: isActive ? 2.6 : 1.4,
          opacity: edgeData.isDimmed && !isActive ? 0.16 : isActive ? 1 : 0.65,
          strokeDasharray: edgeData.edgeType === 'feedback' || edgeData.edgeType === 'cleanup' ? '5 4' : undefined,
          transition: 'stroke 200ms ease, stroke-width 200ms ease, opacity 200ms ease',
        }}
      />
      {packets.map((pkt) => {
        const dotColor =
          pkt.severity === 'error'
            ? '#f43f5e'
            : pkt.severity === 'warning'
              ? '#fbbf24'
              : pkt.severity === 'success'
                ? '#34d399'
                : '#38bdf8';
        return (
          <g key={pkt.id}>
            <circle r="8" fill={dotColor} opacity="0.28">
              <animateMotion dur="1.3s" repeatCount="1" path={edgePath} fill="freeze" />
            </circle>
            <circle r="4" fill={dotColor}>
              <animateMotion dur="1.3s" repeatCount="1" path={edgePath} fill="freeze" />
            </circle>
          </g>
        );
      })}
    </>
  );
});
