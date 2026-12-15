// Atlas map badges. Large areas of light and shade and a common dark rim
// keep the six silhouettes legible against both snow and desert at 25 px.
const artwork = {
  city: {
    top: '#208ca6',
    base: '#103752',
    edge: '#8de6eb',
    scene: `
      <path fill="#071f36" d="M6 36l23-4 13 4-16 6-17-2z"/>
      <path fill="#82d0dc" d="M7 21l7-3 7 2v16l-8 2-6-2z"/>
      <path fill="#edfaff" d="M7 21l7-3 7 2-7 3z"/>
      <path fill="#286d86" d="M14 23l7-3v16l-7 2z"/>
      <path fill="#20607f" d="M9 25l4 1v2l-4-1zm0 5 4 1v2l-4-1z"/>
      <path stroke="#ffda82" stroke-width="2" d="M24 6v6"/>
      <path fill="#e0f9f8" d="M15 13l10-4 8 3v21l-9 6-9-3z"/>
      <path fill="#fffbe9" d="M15 13l10-4 8 3-9 4z"/>
      <path fill="#4e9dac" d="M24 16l9-4v22l-9 5z"/>
      <path stroke="#206381" stroke-width="2.5" d="M17 18l6 2m-6 3 6 2m-6 3 6 2m-6 3 6 2"/>
      <path stroke="#214c6f" stroke-width="2.2" d="M27 17v14m3-15v11"/>
      <path fill="#fec260" d="M25 27l8-4 8 3v11l-8 3-8-2z"/>
      <path fill="#fff0b5" d="M25 27l8-4 8 3-8 4z"/>
      <path fill="#c67739" d="M33 30l8-4v11l-8 3z"/>
      <path stroke="#26516c" stroke-width="2.5" d="M27 32l4 1m4 0 4-2m-12 5 4 1"/>
    `,
  },
  industry: {
    top: '#c66b38',
    base: '#572a2c',
    edge: '#ffc079',
    scene: `
      <path fill="#ffe6bb" opacity=".72" d="M11 13c-3-3 1-6 4-5 2-5 9-4 11 0-2 1-5 2-7 1-1 3-5 3-8 4z"/>
      <path fill="#a53229" stroke="#65282b" stroke-width="1.5" d="M11 13h6l2 21H9zm12-2h6l2 19H21z"/>
      <path fill="#fceac5" d="M11 13h6v3h-6zm-1 7h8v3h-8zm13-9h6v3h-6zm-1 7h8v3h-8z"/>
      <path fill="#ffb35b" d="M6 28l9-5v4l9-5v4l9-5v19L6 37z"/>
      <path fill="#a3502e" d="M33 21l8 4v11l-8 4z"/>
      <path d="M6 28l9-5v4l9-5v4l9-5 8 4" fill="none" stroke="#fff1b4" stroke-width="2" stroke-linejoin="round"/>
      <path fill="#472e36" d="M9 30h4v4H9zm7 0h4v4h-4zm7 9V29h7v10z"/>
      <path stroke="#ffde86" stroke-width="2" d="M36 28v5m3-6v5"/>
    `,
  },
  rail: {
    top: '#b94250',
    base: '#472337',
    edge: '#ffac9c',
    scene: `
      <path stroke="#f8cb99" stroke-width="2" d="M14 35h20m-24 4h28M19 30l-9 12m19-12 9 12"/>
      <path fill="#251f32" d="M13 27h22v8H13z"/>
      <path fill="none" stroke="#f8d6b4" stroke-width="1.8" d="M24 14l-7-4 7-4 7 4-7 4"/>
      <rect fill="#fff1cf" stroke="#5f2635" stroke-width="1.5" x="10" y="11" width="28" height="23" rx="7"/>
      <path fill="#213b50" d="M13 17q0-3 3-3h16q3 0 3 3v5H13z"/>
      <path fill="#598593" d="M14 21l5-6h4l-5 6zm13 0 5-6h2l-4 6z"/>
      <path stroke="#ffedc7" stroke-width="2" d="M24 13v10"/>
      <path fill="#d03d3c" d="M10 23h28v5q0 5-6 5H16q-6 0-6-5z"/>
      <path fill="#512438" d="M19 29h10v5H19z"/>
      <path stroke="#fff79b" stroke-width="4" stroke-linecap="round" d="M15 27h1m16 0h1"/>
    `,
  },
  airport: {
    top: '#7b69bf',
    base: '#292452',
    edge: '#d8c0ff',
    scene: `
      <path fill="#443e79" d="M8 40l22-23 8 6-12 19z"/>
      <path stroke="#a296dd" stroke-width="1.5" d="M8 40l22-23m-4 25 12-19"/>
      <path stroke="#f1dcff" stroke-width="2.2" d="M17 39l3-4m2-3 3-4"/>
      <path fill="#f8b457" d="M10 16h4l1 16H9z"/>
      <path fill="#ffde91" d="M6 11l6-3 6 3-2 7H8z"/>
      <path fill="#19264c" d="M7 12h10l-1 4H8z"/>
      <g transform="rotate(36 24 24)">
        <path fill="#fbfbff" stroke="#352e66" stroke-width="1.8" stroke-linejoin="round" d="M24 4q3 1 3 6v7l15 8v4l-15-4-1 10 5 3v3l-7-2-7 2v-3l5-3-1-10-15 4v-4l15-8v-7q0-5 3-6z"/>
        <path fill="#afccea" d="M24 6q2 1 2 5v7l15 8v2l-15-4-1 11-1 2z"/>
        <path stroke="#344378" stroke-width="2" d="M22 12q2-2 4 0"/>
      </g>
    `,
  },
  harbor: {
    top: '#2073bb',
    base: '#112f5c',
    edge: '#8accff',
    scene: `
      <path stroke="#ffba54" stroke-width="2.6" fill="none" d="M35 32V10l-12 5h18m-11 9 5-9 5 10"/>
      <path stroke="#f9d088" stroke-width="1.5" d="M24 15v6"/>
      <path fill="#955331" d="M28 26h15v9H28z"/>
      <path stroke="#ffe5a9" stroke-width="2.7" d="M28 26h14"/>
      <path fill="#ff604c" d="M13 11h5v9h-5z"/>
      <path fill="#fff2cd" d="M10 16h12v4h5v4h5v5H10z"/>
      <path fill="#264866" d="M12 18h3v3h-3zm5 0h3v3h-3zm5 4h3v3h-3z"/>
      <path fill="#dc4d33" stroke="#0f294b" stroke-width="1.3" d="M6 23l13 4h17l-4 9H13z"/>
      <path fill="#183349" d="M6 23l13 4h17l-2 4-16 1-8-3z"/>
      <path stroke="#fff3d5" stroke-width="2" d="M6 23l13 4h17"/>
      <path stroke="#72ddec" stroke-width="2.6" fill="none" d="M5 36q4 3 8 0t8 0 8 0 8 0l5-1M10 40h12m4 0h10"/>
    `,
  },
  university: {
    top: '#298961',
    base: '#143841',
    edge: '#a4e6b4',
    scene: `
      <path fill="#ffce66" d="M23 5h2v4q8 2 8 10H15q0-8 8-10z"/>
      <path fill="#ffeab2" d="M23 9q-5 2-5 9h4z"/>
      <path fill="#19453b" d="M9 20h30v15H9z"/>
      <path fill="#f9dda1" d="M6 20l18-9 18 9v3H6z"/>
      <path fill="#ae6337" d="M12 19l12-6 12 6z"/>
      <circle fill="#fff3bf" cx="24" cy="17" r="2"/>
      <path stroke="#ffefd1" stroke-width="4" d="M11 23v12m8-12v12m10-12v12m8-12v12"/>
      <path stroke="#cb9251" stroke-width="2" d="M8 24h32M8 36h32"/>
      <path stroke="#fff2c7" stroke-width="3" d="M8 35h32M6 39h36"/>
    `,
  },
};

const images = new Map();

export function facilityImage(key) {
  if (images.has(key)) return images.get(key);
  if (!Object.hasOwn(artwork, key)) return null;
  const { top, base, edge, scene } = artwork[key];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="${top}"/><stop offset="1" stop-color="${base}"/>
    </linearGradient></defs>
    <rect x=".3" y=".3" width="47.4" height="47.4" rx="11" fill="#091b29"/>
    <rect x="2.5" y="2.5" width="43" height="43" rx="9" fill="url(#sky)" stroke="${edge}" stroke-width="1.6"/>
    ${scene}
  </svg>`;
  const image = new Image();
  image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  images.set(key, image);
  return image;
}

export function facilityIcon(key) {
  const image = facilityImage(key);
  return image
    ? '<img class="facility-icon" src="' + image.src + '" width="32" height="32" alt="" draggable="false">'
    : '';
}
