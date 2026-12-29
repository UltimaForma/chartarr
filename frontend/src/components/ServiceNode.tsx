import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { AlertCircle, AlertTriangle, CheckCircle2, Radio, WifiOff } from 'lucide-react';
import type { Lang, ServiceDefinition, ServiceRuntimeState } from '../../../shared/types';
import { getServiceRole } from '../i18n/translations';

export interface ServiceNodeData extends Record<string, unknown> {
  def: ServiceDefinition;
  runtime: ServiceRuntimeState;
  lang: Lang;
  isPulsing: boolean;
  isHighlighted: boolean;
  isDimmed: boolean;
  isSelected: boolean;
}

export const ServiceNode = memo(function ServiceNode({ data }: NodeProps) {
  const { def, runtime, lang, isPulsing, isHighlighted, isDimmed, isSelected } = data as ServiceNodeData;

  const hasError = runtime.errorCount > 0 || runtime.status === 'error' || runtime.status === 'offline';
  const hasWarning = !hasError && (runtime.warningCount > 0 || runtime.status === 'warning');
  const isActive = runtime.status === 'active' || isPulsing;

  let borderClass = 'border-slate-700/80 hover:border-slate-500';
  let glowStyle = '';
  if (hasError) {
    borderClass = 'border-rose-500/90';
    glowStyle = '0 0 0 2px rgba(244, 63, 94, 0.25), 0 10px 24px -8px rgba(244, 63, 94, 0.35)';
  } else if (hasWarning) {
    borderClass = 'border-amber-400/90';
    glowStyle = '0 0 0 2px rgba(251, 191, 36, 0.22)';
  } else if (isPulsing || isHighlighted) {
    borderClass = 'border-sky-400';
    glowStyle = '0 0 0 2px rgba(56, 189, 248, 0.3), 0 12px 24px -8px rgba(56, 189, 248, 0.35)';
  } else if (runtime.status === 'online') {
    borderClass = 'border-slate-700/90 hover:border-sky-500/60';
  }

  return (
    <div
      className={`relative w-[212px] rounded-xl bg-slate-900/95 backdrop-blur border px-3 py-2.5 transition-all duration-200 ${borderClass} ${
        isDimmed ? 'opacity-35' : 'opacity-100'
      } ${isSelected ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-slate-950' : ''}`}
      style={{ boxShadow: glowStyle || undefined }}
    >
      {/* Connection Handles (Left/Right/Top/Bottom for clean routing) */}
      <Handle type="target" position={Position.Left} className="!w-2 !h-2 !bg-slate-600 !border-slate-900" />
      <Handle type="source" position={Position.Right} className="!w-2 !h-2 !bg-slate-600 !border-slate-900" />
      <Handle type="target" id="top-in" position={Position.Top} className="!w-2 !h-2 !opacity-0" />
      <Handle type="source" id="bottom-out" position={Position.Bottom} className="!w-2 !h-2 !opacity-0" />
      <Handle type="target" id="bottom-in" position={Position.Bottom} className="!w-2 !h-2 !opacity-0" />

      {/* Diagnostic Issue Counter Badge */}
      {(runtime.errorCount > 0 || runtime.warningCount > 0) && (
        <div
          className={`absolute -top-2.5 -right-2 flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-semibold shadow-md ${
            runtime.errorCount > 0
              ? 'bg-rose-500 text-white'
              : 'bg-amber-400 text-slate-950'
          }`}
          title={lang === 'en' ? 'Click to inspect root cause & fix' : 'Klik om de oorzaak en oplossing te bekijken'}
        >
          {runtime.errorCount > 0 ? <AlertCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
          <span>{runtime.errorCount + runtime.warningCount}</span>
        </div>
      )}

      {/* Top Row: Name + Live Badge */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            {isActive && (
              <span
                className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
                style={{ backgroundColor: def.accentColor }}
              />
            )}
            <span
              className="relative inline-flex rounded-full h-2.5 w-2.5"
              style={{
                backgroundColor:
                  runtime.status === 'offline'
                    ? '#f43f5e'
                    : runtime.status === 'unconfigured'
                      ? '#475569'
                      : def.accentColor,
              }}
            />
          </span>
          <span className="font-semibold text-[13px] text-slate-100 truncate">{def.name}</span>
        </div>

        <span
          className={`text-[11px] font-mono px-1.5 py-0.5 rounded-md truncate max-w-[96px] ${
            hasError
              ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
              : hasWarning
                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                : isActive
                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                  : 'bg-slate-800 text-slate-300'
          }`}
        >
          {runtime.badgeText}
        </span>
      </div>

      {/* Role */}
      <div className="text-[11px] text-slate-400 truncate mt-1">{getServiceRole(def.id, def.role, lang)}</div>

      {/* Footer: Subtext & Connection Status */}
      <div className="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t border-slate-800/90 text-[11px] text-slate-500">
        <span className="truncate">{runtime.subText || def.connectionLabel}</span>
        <span className="shrink-0 flex items-center gap-1">
          {runtime.status === 'offline' ? (
            <WifiOff className="w-3 h-3 text-rose-400" />
          ) : isActive ? (
            <Radio className="w-3 h-3 text-sky-400" />
          ) : runtime.status === 'online' ? (
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
          ) : null}
          {typeof runtime.latencyMs === 'number' && (
            <span className="font-mono text-[10px] text-slate-500">{runtime.latencyMs}ms</span>
          )}
        </span>
      </div>
    </div>
  );
});
