const paths = {
  down: 'M5 5l14 14M7 19h12V7',
  left: 'm14.5 5-7 7 7 7', right: 'm9.5 5 7 7-7 7',
  play: 'm8 5 11 7-11 7z', stop: 'M6 6h12v12H6z',
  layers: 'm3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',
  cube: 'm3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  orbit: 'M19 6c-2-3-7 0-11 5s-4 9-2 9 7-3 10-7 5-9 2-9M3 9c0-2 5-2 10 0s9 5 8 7-6 1-11-1-8-5-7-6',
  tune: 'M3 6h10m4 0h4M3 12h3m4 0h11M3 18h11m4 0h3M13 4v4M7 10v4M15 16v4',
  ruler: 'm3 15 12-12 6 6L9 21zM12 6l3 3M9 9l2 2M6 12l3 3',
  grid: 'M3 3h18v18H3zM3 11h18M11 11v10',
  panel: 'M3 8l12-5 6 7-12 6zM3 8v4l6 7 12-5v-4M9 16v3',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  minus: 'M5 12h14', plus: 'M5 12h14M12 5v14',
  height: 'M6 3h12M6 21h12M12 4v16m-3-13 3-3 3 3m-6 10 3 3 3-3',
  width: 'M3 6v12M21 6v12M4 12h16M7 9l-3 3 3 3m10-6 3 3-3 3',
  depth: 'm4 15 5 5M15 4l5 5M6 18 18 6m-11 8-1 4 4-1m4-10 4-1-1 4',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
};
export type IconName = keyof typeof paths;
export function Icon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
export function BrandMark() {
  return <svg className="brand-icon" aria-hidden="true" viewBox="0 0 38 36" fill="currentColor"><path d="M1 9 23 1l13 6-22 8zM1 17l6-2 7 3 15-5 7 3-22 8zM1 25l6-2 7 3 15-5 7 3-22 8z"/></svg>;
}
