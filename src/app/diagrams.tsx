import { useId } from 'react';
import type { CSSProperties } from 'react';
import type { BookshelfDimensions, CutStep, Dimensions, Part, PlannedSheet } from '../engine';

const numberFormat = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 12 });
export const mm = (value: number) => numberFormat.format(value);
export const sizeText = ({ widthMm, heightMm }: Dimensions) => `${mm(widthMm)} × ${mm(heightMm)} mm`;

type Point = [number, number];
type Point3 = [number, number, number];

export function BookshelfDrawing({ dimensions, parts }: { dimensions: BookshelfDimensions; parts: Part[] }) {
  const marker = useId();
  const { widthMm: w, heightMm: h, depthMm: d, thicknessMm: t, interiorShelves } = dimensions;
  const scale = Math.min(335 / (w + d * .58), 328 / (h + d * .32));
  const left = 312 - (w + d * .58) * scale / 2;
  const top = 211 - (h - d * .32) * scale / 2;
  const point = ([x, y, z]: Point3): Point => [left + (x + z * .58) * scale, top + (y - z * .32) * scale];
  const polygon = (...vertices: Point3[]) => vertices.map((vertex) => point(vertex).join(',')).join(' ');
  const [frontLeft, frontBottom] = point([0, h, 0]);
  const [frontRight] = point([w, h, 0]);
  const [backRight, backBottom] = point([w, h, d]);
  const rulerX = frontLeft - 91;
  const rulerY = frontBottom + 29;
  const labelX = backRight + 38;
  const shelfGap = (h - (interiorShelves + 2) * t) / (interiorShelves + 1);
  const boards = parts.slice(2).map((part) => ({
    part,
    y: part.id === 'top' ? 0 : part.id === 'bottom' ? h - t : Number(part.id.slice(6)) * (shelfGap + t),
  })).sort((a, b) => a.y - b.y);
  const callouts = [
    ...boards.map(({ part, y }) => ({ label: part.label, at: point([t + part.widthMm * .84, y + t * .5, 0]) })),
    { label: parts[1].label, at: point([w, h * .36, d * .58]) },
  ].sort((a, b) => a.at[1] - b.at[1]);
  const labelGap = Math.min(22, 300 / callouts.length);
  let lastLabelY = 26;
  const positioned = callouts.map(({ label, at }) => {
    lastLabelY = Math.max(lastLabelY + labelGap, at[1]);
    return { label, at, y: lastLabelY };
  });
  const labelOverflow = Math.max(0, lastLabelY - 398);
  const [leftDotX, leftDotY] = point([t * .5, h * .58, 0]);

  return (
    <svg className="bookshelf-drawing" viewBox="0 0 650 458" role="img"
      aria-label={`Open-backed bookshelf, ${mm(h)} mm tall, ${mm(w)} mm wide, ${mm(d)} mm deep. ${parts.map((part) => part.label).join(', ')}.`}>
      <defs>
        <marker id={marker} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path className="measure-arrow" d="M 0 1 L 7 4 L 0 7" />
        </marker>
        <linearGradient id={`${marker}-grain`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--wood-light)" /><stop offset="1" stopColor="var(--wood-top)" />
        </linearGradient>
      </defs>
      <g className="board-outline">
        <polygon className="board-inside" points={polygon([0, 0, d], [0, 0, 0], [0, h, 0], [0, h, d])} />
        <polygon className="board-inside" points={polygon([t, 0, 0], [t, 0, d], [t, h, d], [t, h, 0])} />
        {[...boards].reverse().map(({ part, y }) => {
          const end = t + part.widthMm;
          return <g key={part.id}>
            <polygon fill={`url(#${marker}-grain)`} points={polygon([t, y, 0], [end, y, 0], [end, y, part.heightMm], [t, y, part.heightMm])} />
            <polygon className="board-edge" points={polygon([t, y, 0], [end, y, 0], [end, y + t, 0], [t, y + t, 0])} />
            <polyline className="ply-line" points={polygon([t, y + t * .64, 0], [end, y + t * .64, 0])} />
          </g>;
        })}
        <polygon className="board-side" points={polygon([w, 0, 0], [w, 0, d], [w, h, d], [w, h, 0])} />
        {[0, w - t].map((x) => <g key={x}>
          <polygon className="board-edge" points={polygon([x, 0, 0], [x + t, 0, 0], [x + t, h, 0], [x, h, 0])} />
          <polygon className="board-cap" points={polygon([x, 0, 0], [x + t, 0, 0], [x + t, 0, d], [x, 0, d])} />
        </g>)}
      </g>
      <g className="part-callouts">
        <path d={`M${leftDotX} ${leftDotY} H${frontLeft - 13}`} />
        <circle cx={leftDotX} cy={leftDotY} r="2.3" />
        <text x={frontLeft - 17} y={leftDotY - 7} textAnchor="end">{parts[0].label}</text>
        {positioned.map(({ label, at, y: unshifted }) => {
          const y = unshifted - labelOverflow;
          return <g key={label}>
            <path d={`M${at[0]} ${at[1]} H${labelX - 24} L${labelX - 10} ${y} H${labelX - 4}`} />
            <circle cx={at[0]} cy={at[1]} r="2.3" />
            <text x={labelX + 3} y={y + 4} style={{ '--callout-size': `${Math.min(13, labelGap * .73)}px` } as CSSProperties}>{label}</text>
          </g>;
        })}
      </g>
      <g className="measure-lines">
        <path className="extension-line" d={`M${frontLeft - 6} ${top} H${rulerX - 6} M${frontLeft - 6} ${frontBottom} H${rulerX - 6} M${frontLeft} ${frontBottom + 5} V${rulerY + 7} M${frontRight} ${frontBottom + 5} V${rulerY + 7} M${backRight + 5} ${backBottom + 2} V${backBottom + 31}`} />
        <line x1={rulerX} x2={rulerX} y1={top} y2={frontBottom} markerStart={`url(#${marker})`} markerEnd={`url(#${marker})`} />
        <line x1={frontLeft} x2={frontRight} y1={rulerY} y2={rulerY} markerStart={`url(#${marker})`} markerEnd={`url(#${marker})`} />
        <line x1={frontRight + 8} x2={backRight + 8} y1={frontBottom + 26} y2={backBottom + 26} markerStart={`url(#${marker})`} markerEnd={`url(#${marker})`} />
        <text x={rulerX - 13} y={(top + frontBottom) / 2} textAnchor="middle"
          transform={`rotate(-90 ${rulerX - 13} ${(top + frontBottom) / 2})`}>{mm(h)} mm</text>
        <text x={(frontLeft + frontRight) / 2} y={rulerY + 19} textAnchor="middle">{mm(w)} mm</text>
        <text x={(frontRight + backRight) / 2 + 26} y={(frontBottom + backBottom) / 2 + 45} textAnchor="middle">{mm(d)} mm</text>
      </g>
    </svg>
  );
}

export interface PartSelection { selected: string | null; onSelect: (id: string | null) => void }
export function SheetDrawing({ sheet, stock, number, selected, onSelect }: { sheet: PlannedSheet; stock: Dimensions; number: number } & PartSelection) {
  const hatch = useId();
  const scale = 480 / Math.max(stock.widthMm, stock.heightMm);
  const w = stock.widthMm * scale;
  const h = stock.heightMm * scale;
  return <svg className="sheet-drawing" viewBox={`${-1} ${-1} ${w + 2} ${h + 2}`} role="group"
    aria-label={`Sheet ${number}. ${sheet.parts.map(({ part }) => `${part.label}, ${sizeText(part)}`).join('; ')}. Hatched areas are offcuts.`}>
    <defs><pattern id={hatch} patternUnits="userSpaceOnUse" width="8" height="8">
      <path d="M-2 2L2-2M0 8L8 0M6 10L10 6" className="offcut-hatch" />
    </pattern></defs>
    <rect className="stock-outline" width={w} height={h} />
    {sheet.offcuts.map(({ id, xMm, yMm, widthMm, heightMm }) => <g key={id}>
      <rect className="map-offcut" x={xMm * scale} y={yMm * scale} width={widthMm * scale} height={heightMm * scale} />
      <rect x={xMm * scale} y={yMm * scale} width={widthMm * scale} height={heightMm * scale} fill={`url(#${hatch})`} />
    </g>)}
    {sheet.parts.map(({ part, rectangle }) => {
      const { xMm, yMm, widthMm, heightMm } = rectangle;
      const width = widthMm * scale;
      const height = heightMm * scale;
      const x = (xMm + widthMm / 2) * scale;
      const y = (yMm + heightMm / 2) * scale;
      const font = Math.min(16, width / Math.max(part.label.length * .65, 1), height * .38);
      return <g className="sheet-part" data-part-id={part.id} key={part.id} role="button" tabIndex={0} aria-label={part.label} aria-pressed={selected === part.id}
        onClick={() => onSelect(part.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(part.id); } }}>
        <title>{`${part.label}, ${sizeText(part)}`}</title>
        <rect className={part.id.startsWith('side-') ? 'map-part map-side' : 'map-part'}
          x={xMm * scale} y={yMm * scale} width={width} height={height} />
        <text x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={font}>{part.label}</text>
      </g>;
    })}
  </svg>;
}

export function CutDrawing({ cut, result = false }: { cut: CutStep; result?: boolean }) {
  const { source, near, far, direction, offsetMm, kerfMm } = cut;
  const scale = 280 / Math.max(source.widthMm, source.heightMm);
  const w = source.widthMm * scale;
  const h = source.heightMm * scale;
  const vertical = direction === 'vertical';
  const offset = offsetMm * scale;
  const band = kerfMm * scale;
  return <svg className="cut-drawing" viewBox={`${-12} ${-12} ${w + 24} ${h + 24}`} role="img"
    aria-label={result ? 'The resulting rectangles with the kerf removed' : `${direction} cut ${mm(offsetMm)} mm from the ${vertical ? 'left' : 'top'} edge`}>
    {result ? <g className={vertical ? 'separate-x' : 'separate-y'}>{[near, far].map((piece, i) => piece && <rect key={piece.id} className={i === 0 ? 'cut-piece' : 'cut-piece cut-remaining'}
      x={(piece.xMm - source.xMm) * scale} y={(piece.yMm - source.yMm) * scale}
      width={piece.widthMm * scale} height={piece.heightMm * scale} />)}<line className="cut-flash" x1={vertical ? offset : 0} x2={vertical ? offset : w} y1={vertical ? 0 : offset} y2={vertical ? h : offset} /></g> : <>
      <rect className="cut-piece" width={w} height={h} />
      <rect className="kerf-band" x={vertical ? offset : 0} y={vertical ? 0 : offset} width={vertical ? band : w} height={vertical ? h : band} />
      <line className="cut-line" x1={vertical ? offset : 0} x2={vertical ? offset : w}
        y1={vertical ? 0 : offset} y2={vertical ? h : offset} />
    </>}
  </svg>;
}
