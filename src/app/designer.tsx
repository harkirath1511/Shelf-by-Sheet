'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { generateBookshelfParts, planCuts } from '../engine';
import type { BookshelfDimensions, CutPlan, Part } from '../engine';
import { CutDrawing, mm, SheetDrawing, sizeText, type PartSelection } from './diagrams';
import { AssemblyView } from './assembly-view';
import { BrandMark, Icon } from './icons';

const initialFields = {
  height: '900', width: '600', depth: '300', thickness: '18', shelves: '2',
  stockWidth: '1220', stockLength: '1220', kerf: '3',
};
type FieldKey = keyof typeof initialFields;
type Fields = Record<FieldKey, string>;
type Errors = Partial<Record<FieldKey, string>>;

const bookshelfFields = [
  ['height', 'Height'], ['width', 'Width'], ['depth', 'Depth'],
  ['thickness', 'Plywood thickness'], ['shelves', 'Interior shelves'],
] as const;
const stockFields = [
  ['stockWidth', 'Stock width'], ['stockLength', 'Stock length'], ['kerf', 'Saw kerf'],
] as const;

function calculate(fields: Fields) {
  const errors: Errors = {};
  function read(key: FieldKey) {
    const value = Number(fields[key]);
    if (fields[key].trim() === '' || !Number.isFinite(value)) {
      errors[key] = 'Enter a number.';
    } else if (key === 'shelves') {
      if (!Number.isSafeInteger(value) || value < 0) errors[key] = 'Enter a whole number of 0 or more.';
    } else if (key === 'kerf') {
      if (value < 0) errors[key] = 'Enter 0 mm or more.';
    } else if (value <= 0) {
      errors[key] = 'Enter a dimension greater than 0 mm.';
    }
    return value;
  }

  const dimensions: BookshelfDimensions = {
    heightMm: read('height'), widthMm: read('width'), depthMm: read('depth'),
    thicknessMm: read('thickness'), interiorShelves: read('shelves'),
  };
  const stock = { widthMm: read('stockWidth'), heightMm: read('stockLength') };
  const kerf = read('kerf');
  let parts: Part[] | null = null;
  let plan: CutPlan | null = null;
  let bookshelfError = '';
  let planError = '';

  if (!bookshelfFields.some(([key]) => errors[key])) {
    try {
      parts = generateBookshelfParts(dimensions);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Check the bookshelf dimensions.';
      if (message.startsWith('Bookshelf width')) errors.width = message;
      else if (message.startsWith('Bookshelf height')) errors.height = message;
      else bookshelfError = message;
    }
  }

  if (parts && !stockFields.some(([key]) => errors[key])) {
    try {
      plan = planCuts(parts, stock, kerf);
    } catch (error) {
      planError = error instanceof Error ? error.message : 'Check the stock and kerf settings.';
    }
  }
  return { dimensions, errors, parts, plan, bookshelfError, planError };
}

function NumberField({ field, label, value, error, onChange }: {
  field: FieldKey; label: string; value: string; error?: string; onChange: (key: FieldKey, value: string) => void;
}) {
  const count = field === 'shelves';
  const id = `field-${field}`;
  const sliding = field === 'height' || field === 'width' || field === 'depth';
  const max = Math.max(Number(value) || 0, field === 'height' ? 2200 : field === 'width' ? 1500 : 800);
  const min = Math.min(Number(value) || 100, 100);
  const progress = max > min ? 100 * (Number(value) - min) / (max - min) : 0;
  return <div className={sliding ? "field with-range" : "field"}>
    <label htmlFor={id}>{sliding && <Icon name={field} />}{label}</label>
    <div className="input-shell">
      <input id={id} name={field} type="number" min="0" required step={count ? '1' : 'any'}
        inputMode={count ? 'numeric' : 'decimal'} value={value} aria-invalid={Boolean(error)}
        aria-describedby={`${count ? '' : `${id}-unit `}${error ? `${id}-error` : ''}`.trim() || undefined}
        onChange={(event) => onChange(field, event.target.value)} />
      {!count && <span id={`${id}-unit`} className="field-unit">mm</span>}
    </div>
    {sliding && <input className="dimension-range" aria-label={`${label} slider`} type="range" min={min} max={max} step="1" value={Number(value) || min}
      style={{ background: `linear-gradient(to right, var(--accent) ${progress}%, var(--track) ${progress}%)` }}
      onChange={event => onChange(field, event.target.value)} />}
    {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
  </div>;
}

function PartsTable({ parts, label, selected, onSelect }: { parts: readonly Part[]; label: string } & PartSelection) {
  return <table className="parts-table" aria-label={label}>
    <thead><tr><th scope="col">Panel</th><th scope="col">Size (mm)</th><th scope="col">Qty</th></tr></thead>
    <tbody>{parts.map((part) => <tr key={part.id} data-part-id={part.id} data-selected={selected === part.id}>
      <th scope="row"><button type="button" className="part-select" aria-pressed={selected === part.id} onClick={() => onSelect(part.id)}><Icon name="panel" />{part.label}</button></th>
      <td>{mm(part.widthMm)} × {mm(part.heightMm)}</td><td>1</td>
    </tr>)}</tbody>
  </table>;
}

function Replay({ plan, step, onStep, ...selection }: { plan: CutPlan; step: number; onStep: (step: number) => void } & PartSelection) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  const cut = plan.cuts[step];
  const previous = plan.cuts[step - 1];
  const total = plan.cuts.length;
  const finished = plan.sheets.flatMap((sheet) => sheet.parts);
  const cutSources = new Set(plan.cuts.map(({ source }) => source.id));
  const sheetNumber = plan.sheets.findIndex((sheet) => sheet.id === cut?.sheetId) + 1;
  const parentIndex = cut ? plan.cuts.findIndex(prior => prior.near.id === cut.source.id || prior.far?.id === cut.source.id) : -1;
  const workpiece = parentIndex < 0 ? 'Full sheet' : `Piece ${plan.cuts[parentIndex].near.id === cut.source.id ? 1 : 2} from cut ${parentIndex + 1}`;
  return <section className="replay panel" id="cut-replay" aria-labelledby="replay-heading">
    <div className="replay-heading">
      <h3 id="replay-heading" ref={title} tabIndex={-1}>Cut replay</h3>
      <p className="step-count" role="status">{cut ? `Cut ${step + 1} of ${total}` : `${total} of ${total} cuts complete`}</p>
    </div>
    <div className="replay-actions">
      <button type="button" className="button button-quiet" disabled={step === 0} onClick={() => onStep(step - 1)}><Icon name="left" />Previous</button>
      <button type="button" className="button" disabled={!cut} onClick={() => onStep(step + 1)}>Next cut<Icon name="right" /></button>
    </div>
    <div className="replay-grid">
      {cut ? <div className="replay-column">
        <h4>Next cut</h4>
        <p className="replay-source">Sheet {sheetNumber} / {workpiece} / {sizeText(cut.source)}</p>
        <p className="instruction"><strong>{cut.direction === 'vertical' ? 'Vertical' : 'Horizontal'}</strong> cut, <strong>{mm(cut.offsetMm)} mm</strong> from the {cut.direction === 'vertical' ? 'left' : 'top'} edge.</p>
        <div className="cut-stage"><CutDrawing cut={cut} /></div>
      </div> : <div className="replay-column">
        <h4>Finished panels</h4>
        <PartsTable parts={finished.map(({ part }) => part)} label="Finished panels" {...selection} />
      </div>}
      {previous && <div className="replay-column replay-result">
        <h4>After cut {step}</h4>
        <div className="cut-stage"><CutDrawing key={previous.source.id} cut={previous} result /></div>
        <ul className="result-pieces">
          {[previous.near, previous.far].map((rectangle) => {
            if (!rectangle) return null;
            const part = finished.find((item) => item.rectangle.id === rectangle.id)?.part;
            return <li key={rectangle.id}><strong>{part?.label ?? (cutSources.has(rectangle.id) ? 'Remaining rectangle' : 'Offcut')}</strong><span>{sizeText(rectangle)}</span></li>;
          })}
        </ul>
        <p className="replay-source">Kerf removed: {mm(previous.kerfMm)} mm</p>
      </div>}
    </div>
  </section>;
}

export function Designer() {
  const [fields, setFields] = useState<Fields>(initialFields);
  const [step, setStep] = useState<number | null>(null);
  const { dimensions, errors, parts, plan, bookshelfError, planError } = useMemo(() => calculate(fields), [fields]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = parts?.some(part => part.id === selectedId) ? selectedId : null;
  const selection = { selected, onSelect: setSelectedId };
  function edit(key: FieldKey, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
    setStep(null);
  }

  return <>
    <header className="masthead">
      <div className="shell masthead-inner">
        <a href="#designer" className="wordmark">
          <BrandMark /><span>Shelf<span className="brand-by"> by </span>Sheet</span>
        </a>
        <nav aria-label="On this page"><a className="nav-designer" href="#designer"><Icon name="cube" /> Designer</a><a href="#plywood-plan"><Icon name="grid" /> Cut plan</a></nav>
        <span className="header-units"><Icon name="ruler" /> Metric <b>mm</b></span>
      </div>
    </header>
    <main className="shell workspace" id="designer">
      <div className="page-heading"><h1>Bookshelf studio<span>.</span></h1><p>Open-backed shelving</p></div>
      <div className="design-grid">
        {parts ? <AssemblyView dimensions={dimensions} parts={parts} {...selection} /> :
          <div className="studio-stage empty-stage"><Icon name="cube" /><p>Enter valid bookshelf dimensions to see the model.</p></div>}
        <section className="panel settings" aria-labelledby="dimensions-heading">
          <div className="settings-title"><h2 id="dimensions-heading">Parameters</h2><Icon name="tune" /></div>
          <form aria-labelledby="dimensions-heading" className="field-grid" noValidate onSubmit={(event) => event.preventDefault()}>
            {bookshelfFields.slice(0, 3).map(([field, label]) => <NumberField key={field} field={field} label={label}
              value={fields[field]} error={errors[field]} onChange={edit} />)}
            <div className="construction">{bookshelfFields.slice(3).map(([field, label]) => <NumberField key={field} field={field} label={label}
              value={fields[field]} error={errors[field]} onChange={edit} />)}</div>
          </form>
          {bookshelfError && <p className="field-error">{bookshelfError}</p>}
          <div className="material"><i aria-hidden="true" /><div><small>Material</small><strong>Birch plywood</strong></div></div>
        </section>
      </div>
      <div className="job-strip" aria-label="Design totals">
        <a href="#parts-heading"><Icon name="layers" /><strong>{parts?.length ?? '—'}</strong> Panels</a>
        <a href="#plywood-plan"><Icon name="grid" /><strong>{plan?.sheetCount ?? '—'}</strong> {plan?.sheetCount === 1 ? 'Sheet' : 'Sheets'}</a>
        <a href="#plywood-plan"><Icon name="ruler" /><strong>{plan?.cuts.length ?? '—'}</strong> Cuts</a>
        <a className="plan-link" href="#plywood-plan">View cutting plan <Icon name="down" /></a>
      </div>
      <div className="production-grid">
      <section className="parts-list" aria-labelledby="parts-heading">
        <div className="section-line"><h2 id="parts-heading">Parts list</h2>{parts && <span className="count-chip">{parts.length} parts</span>}</div>
        {parts ? <PartsTable parts={parts} label="Bookshelf parts" {...selection} /> : <p className="muted">Correct the bookshelf dimensions to see the parts.</p>}
      </section>
      <section className="plywood" id="plywood-plan" aria-labelledby="plywood-heading">
        <div className="plywood-heading">
          <div><h2 id="plywood-heading">Plywood plan</h2>
            <p className="plan-summary" role="status">{plan ? `${plan.sheetCount} ${plan.sheetCount === 1 ? 'sheet' : 'sheets'} needed, ${plan.cuts.length} ${plan.cuts.length === 1 ? 'cut' : 'cuts'}` : 'No valid plan for these values'}</p>
          </div>
          {plan && <button type="button" className={step === null ? 'button' : 'button button-quiet'} aria-expanded={step !== null}
            aria-controls={step !== null ? 'cut-replay' : undefined} onClick={() => setStep(step === null ? 0 : null)}>
            <Icon name={step === null ? 'play' : 'stop'} />{step === null ? 'Start cut replay' : 'Exit replay'}
          </button>}
        </div>
        <section className="stock-settings panel" aria-labelledby="stock-heading">
          <div><h3 id="stock-heading">Stock settings</h3><p className="muted">Fixed panel orientation</p></div>
          <form aria-labelledby="stock-heading" className="stock-fields" noValidate onSubmit={(event) => event.preventDefault()}>
            {stockFields.map(([field, label]) => <NumberField key={field} field={field} label={label}
              value={fields[field]} error={errors[field]} onChange={edit} />)}
          </form>
        </section>

        {plan ? <>
          {step !== null && <Replay {...selection} plan={plan} step={step} onStep={setStep} />}
          <div className="sheet-legend"><span><i className="legend-panel" /> Panel</span><span><i className="legend-offcut" /> Offcut</span></div>
          <div className="sheet-grid">
            {plan.sheets.map((sheet, i) => <figure key={sheet.id} className="panel sheet-card">
              <figcaption className="sheet-caption"><h3>Sheet {i + 1}</h3><span>{sizeText(plan.stock)}</span></figcaption>
              <SheetDrawing {...selection} sheet={sheet} stock={plan.stock} number={i + 1} />
              <details className="sheet-key">
                <summary>Panel labels and sizes</summary>
                <PartsTable parts={sheet.parts.map(({ part }) => part)} label={`Panels on sheet ${i + 1}`} {...selection} />
              </details>
            </figure>)}
          </div>
        </> : <div className="plan-empty panel" role="status">
          <h3>Sheet layout unavailable</h3>
          <p>{planError || 'Correct the highlighted fields to calculate the sheet layout.'}</p>
        </div>}
      </section>
      </div>
    </main>
  </>;
}
