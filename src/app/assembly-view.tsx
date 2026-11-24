'use client';

import { useEffect, useId, useRef, useState } from 'react';
import type { AssemblyState, createAssemblyScene, Ruler } from './assembly-scene';
import { BookshelfDrawing, mm, sizeText } from './diagrams';
import { Icon } from './icons';

type Props = Omit<AssemblyState, 'exploded'> & { onSelect: (id: string | null) => void };
type Scene = ReturnType<typeof createAssemblyScene>;

function drawRuler(group: SVGGElement, { start, end, n }: Ruler) {
  const offset = group.ownerSVGElement!.clientWidth < 430 ? 12 : 20;
  const a = { x: start.x + n.x * offset, y: start.y + n.y * offset };
  const b = { x: end.x + n.x * offset, y: end.y + n.y * offset };
  group.children[0].setAttribute('d', `M${start.x} ${start.y}L${a.x + n.x * 4} ${a.y + n.y * 4}M${end.x} ${end.y}L${b.x + n.x * 4} ${b.y + n.y * 4}`);
  group.children[1].setAttribute('d', `M${a.x} ${a.y}L${b.x} ${b.y}`);
  let angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;
  group.children[2].setAttribute('transform', `translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) rotate(${angle})`);
}

export function AssemblyView({ dimensions, parts, selected, onSelect }: Props) {
  const [exploded, setExploded] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const host = useRef<HTMLDivElement>(null);
  const overlay = useRef<SVGSVGElement>(null);
  const scene = useRef<Scene | null>(null);
  const marker = useId();
  const selectedPart = parts.find(part => part.id === selected);
  const current = useRef({ dimensions, parts, exploded, selected, onSelect });
  useEffect(() => {
    current.current = { dimensions, parts, exploded, selected, onSelect };
    scene.current?.set(current.current);
  }, [dimensions, parts, exploded, selected, onSelect]);
  useEffect(() => {
    let active = true;
    import('./assembly-scene').then(({ createAssemblyScene }) => {
      if (!active || !host.current) return;
      scene.current = createAssemblyScene(host.current, id => current.current.onSelect(id), (rulers, points) => {
        overlay.current?.querySelectorAll<SVGGElement>('.ruler').forEach((g, i) => drawRuler(g, rulers[i]));
        overlay.current?.querySelectorAll<SVGGElement>('[data-anchor]').forEach(g => {
          const point = points.get(g.dataset.anchor!);
          if (point) g.setAttribute('transform', `translate(${point.x} ${point.y})`);
        });
      });
      scene.current.set(current.current);
      setStatus('ready');
    }).catch(() => { if (active) setStatus('fallback'); });
    return () => { active = false; scene.current?.dispose(); scene.current = null; };
  }, []);
  return <figure className="studio-stage" aria-label="Bookshelf assembly">
    <figcaption className="stage-head"><span><Icon name="cube" />{status === 'fallback' ? 'Assembly drawing' : 'Assembly viewport'}</span>
      <button type="button" className="explode" disabled={status !== 'ready'} aria-pressed={exploded} onClick={() => setExploded(!exploded)}><Icon name="layers" />Exploded view</button>
    </figcaption>
    <div className="model-host" ref={host} role="group" tabIndex={status === 'ready' ? 0 : undefined}
      aria-label={`Open-backed bookshelf, ${mm(dimensions.heightMm)} mm tall, ${mm(dimensions.widthMm)} mm wide, ${mm(dimensions.depthMm)} mm deep. Use left and right arrow keys to orbit.`}
      onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault(); scene.current?.orbit(event.key === 'ArrowLeft' ? -.15 : .15);
      } }}>
      {status !== 'ready' && <div className="model-fallback"><BookshelfDrawing dimensions={dimensions} parts={[...parts]} /></div>}
      <svg aria-hidden="true" ref={overlay} className="dimensions-overlay" style={{ visibility: status === 'ready' ? 'visible' : 'hidden' }}>
        <defs><marker id={marker} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 .5 5 3 0 5.5" fill="none" stroke="currentColor"/></marker></defs>
        <g opacity={exploded ? 0 : 1}>{[dimensions.heightMm, dimensions.widthMm, dimensions.depthMm].map((value, index) =>
          <g className="ruler" key={index}><path className="witness"/><path markerStart={`url(#${marker})`} markerEnd={`url(#${marker})`}/>
            <g><text textAnchor="middle" dominantBaseline="central">{mm(value)} mm</text></g></g>)}</g>
        {parts.map(part => <g key={part.id} data-anchor={part.id} className="model-tag" opacity={exploded || selected === part.id ? 1 : 0}>
          <rect x={-part.label.length * 3.6 - 8} y="-9" width={part.label.length * 7.2 + 16} height="18" rx="3" className={part.id === selected ? 'active' : ''}/>
          <text textAnchor="middle" dominantBaseline="central">{part.label}</text>
        </g>)}
      </svg>
    </div>
    <div className="stage-foot"><span className="orbit-hint"><Icon name="orbit" />{status === 'ready' ? 'Drag to orbit' : status === 'loading' ? 'Loading 3D view' : '2D preview'}</span>
      {selectedPart && <span className="selected-info">{selectedPart.label} · {sizeText(selectedPart)}</span>}
      <button type="button" className="reset" disabled={status !== 'ready'} onClick={() => scene.current?.reset()} aria-label="Reset camera view" title="Reset camera view"><Icon name="reset" /></button>
    </div>
  </figure>;
}
