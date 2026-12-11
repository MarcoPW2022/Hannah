// Hannah's illustrated portrait. Inlined (not <use>) so the mouth can move while she speaks.
// Every copy gets its own ids: a gradient defined inside a hidden view would not paint the visible copies.
let copies = 0;

export function avatarSVG(title = 'Hannah') {
  const n = ++copies;
  return `<svg viewBox="0 0 200 200" role="img" aria-label="${title}">
  <defs>
    <linearGradient id="hSky${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7cc8ff"/><stop offset=".75" stop-color="#cfe9ff"/><stop offset="1" stop-color="#ffe6a8"/></linearGradient>
    <linearGradient id="hHair${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a5330"/><stop offset="1" stop-color="#5e361c"/></linearGradient>
    <clipPath id="hClip${n}"><circle cx="100" cy="100" r="100"/></clipPath>
  </defs>
  <g clip-path="url(#hClip${n})">
    <rect width="200" height="200" fill="url(#hSky${n})"/>
    <circle cx="158" cy="44" r="16" fill="#fff4c4"/>
    <path d="M0 168 Q50 150 100 162 T200 156 V200 H0Z" fill="#9fd1f5" opacity=".6"/>
    <path d="M54 100c-2-38 20-64 48-64 29 0 49 25 47 62-1 28-6 52-12 70H66c-7-20-11-42-12-68z" fill="url(#hHair${n})"/>
    <path d="M87 128h26v26c0 8-6 13-13 13s-13-5-13-13z" fill="#e2a47d"/>
    <path d="M26 202c3-31 27-49 55-53 6 8 12 12 19 12s13-4 19-12c28 4 52 22 55 53z" fill="#ff6b57"/>
    <path d="M81 149c6 8 12 12 19 12s13-4 19-12" fill="none" stroke="#e0503d" stroke-width="5" stroke-linecap="round"/>
    <ellipse cx="65" cy="100" rx="6" ry="9" fill="#eab08b"/>
    <ellipse cx="135" cy="100" rx="6" ry="9" fill="#eab08b"/>
    <ellipse cx="100" cy="96" rx="35" ry="41" fill="#f6c9a6"/>
    <path d="M63 92c-3-29 15-49 40-49 24 0 42 18 39 46-12-4-23-12-30-25-10 13-28 23-49 28z" fill="url(#hHair${n})"/>
    <path d="M79 87.5q8-5 16 0M105 87.5q8-5 16 0" stroke="#5a3218" stroke-width="3" fill="none" stroke-linecap="round"/>
    <g class="eyes">
      <ellipse cx="87" cy="98" rx="4" ry="5" fill="#2a221d"/>
      <ellipse cx="113" cy="98" rx="4" ry="5" fill="#2a221d"/>
      <circle cx="88.5" cy="96.4" r="1.4" fill="#fff"/>
      <circle cx="114.5" cy="96.4" r="1.4" fill="#fff"/>
    </g>
    <circle cx="78" cy="112" r="7" fill="#ff8a7a" opacity=".35"/>
    <circle cx="122" cy="112" r="7" fill="#ff8a7a" opacity=".35"/>
    <path d="M100 102q-3 8 1 10" stroke="#d6936d" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <g class="mouth"><path d="M89 119q11 11 22 0q-11 4-22 0z" fill="#b5404a"/></g>
  </g>
</svg>`;
}
