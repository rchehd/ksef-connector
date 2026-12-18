import { logo } from './provision/logo';

export { logo };

export const styles = `
  :root{--paper:#f4f7f8;--sheet:#fff;--ink:#1f5673;--ink-2:#48697b;--rule:#d3e0e6;--seal:#d99a43;--alert:#9c3b2b;color-scheme:light dark}
  @media (prefers-color-scheme:dark){:root{--paper:#0e1a21;--sheet:#13232c;--ink:#9ccbdd;--ink-2:#8fa9b6;--rule:#24404d;--alert:#e08a74}}
  *{box-sizing:border-box}
  body{margin:0;background:var(--paper);color:var(--ink);font:1rem/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
  main{max-width:36rem;margin:0 auto;padding:clamp(1.5rem,6vh,4rem) 1.25rem 3rem}
  header{display:flex;align-items:center;gap:.75rem;margin-bottom:2rem;font:600 1.15rem/1 Charter,"Bitstream Charter","Iowan Old Style",Georgia,serif}
  header svg{flex:none}
  h1{margin:0 0 .75rem;font:600 clamp(1.7rem,5vw,2.2rem)/1.15 Charter,"Bitstream Charter","Iowan Old Style",Georgia,serif;letter-spacing:-.01em}
  p{margin:0 0 1rem;color:var(--ink-2);max-width:34em}
  a{color:var(--ink);text-decoration-color:var(--seal);text-decoration-thickness:2px;text-underline-offset:3px}
  a:hover{text-decoration-thickness:3px}
  ol{list-style:none;counter-reset:step;margin:1.75rem 0;padding:0;border-top:1px solid var(--rule)}
  ol li{counter-increment:step;display:grid;grid-template-columns:2.25rem 1fr;padding:.85rem 0;border-bottom:1px solid var(--rule)}
  ol li::before{content:counter(step);color:var(--seal);font:600 1.35rem/1.2 Charter,"Iowan Old Style",Georgia,serif}
  .sheet{background:var(--sheet);border-top:3px solid var(--ink);padding:1.25rem 1.25rem 1.5rem;margin:1.5rem 0}
  label{display:block;font-weight:600;margin-bottom:1rem}
  label span{display:block;font-weight:400;font-size:.9rem;color:var(--ink-2)}
  input,textarea{display:block;width:100%;margin-top:.4rem;padding:.65rem .75rem;font:inherit;color:var(--ink);background:var(--paper);border:1px solid var(--rule);border-bottom:2px solid var(--ink);border-radius:2px}
  textarea{resize:none;font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:.9rem;word-break:break-all}
  button{font:600 1rem/1 system-ui,sans-serif;color:var(--sheet);background:var(--ink);border:0;border-radius:2px;padding:.85rem 1.6rem;cursor:pointer}
  button:hover{filter:brightness(1.1)}
  .sheet button{margin-top:1.25rem}
  :focus-visible{outline:3px solid var(--seal);outline-offset:2px}
  .alert{border-top-color:var(--alert)}
  .alert p{color:var(--ink)}
  .sheet p:last-child{margin-bottom:0}
  table{width:100%;border-collapse:collapse;margin:1.25rem 0;font-size:.9rem}
  caption{text-align:left;font-weight:600;padding-bottom:.5rem}
  th,td{text-align:left;padding:.45rem .5rem;border-bottom:1px solid var(--rule);vertical-align:top}
  th{color:var(--ink-2);font-weight:600}
  dl{display:grid;grid-template-columns:max-content 1fr;gap:.35rem 1rem;margin:1rem 0}
  dt{color:var(--ink-2)}
  dd{margin:0;overflow-wrap:anywhere}
  button.secondary{color:var(--ink);background:transparent;border:1px solid var(--ink);margin-left:.5rem}
`;
