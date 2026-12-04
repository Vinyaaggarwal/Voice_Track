// A static technical plate. The small wave is an engraving, not a live meter.
export default function ShieldPlate({ hi }) {
  const shell = 'M0 -98 C26 -83 60 -76 86 -76 L86 -9 C86 44 51 84 0 111 C-51 84 -86 44 -86 -9 L-86 -76 C-60 -76 -26 -83 0 -98Z'
  return <figure className="shield-plate" aria-hidden="true">
    <svg viewBox="0 0 460 288" preserveAspectRatio="xMidYMid meet">
      <defs>
        <pattern id="plate-grid" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M22 0H0V22" fill="none" stroke="#7996af" strokeOpacity=".19" strokeWidth=".6"/>
          <rect x="0" y="0" width="1.5" height="1.5" fill="#8099ac" opacity=".48"/>
        </pattern>
        <linearGradient id="plate-face" x1="0" x2="1" y1="0" y2=".8">
          <stop stopColor="#6290ad"/><stop offset=".3" stopColor="#284f6a"/><stop offset="1" stopColor="#102d43"/>
        </linearGradient>
        <linearGradient id="plate-edge"><stop stopColor="#365875"/><stop offset=".32" stopColor="#92acbf"/><stop offset=".51" stopColor="#2d4d69"/><stop offset="1" stopColor="#102335"/></linearGradient>
        <pattern id="plate-lines" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)">
          <path d="M0 0v4" stroke="#bed4e0" opacity=".2" strokeWidth=".6"/>
        </pattern>
      </defs>
      <rect x="1" y="1" width="458" height="286" fill="url(#plate-grid)" />
      <g fill="none" stroke="#69849a" strokeWidth=".85">
        <path opacity=".6" strokeDasharray="3 5" d="M24 175h402M223 13v257"/>
        <path d="M6 22V6h16M438 6h16v16M6 265v16h16M438 281h16v-16"/>
        <path opacity=".72" d="M45 87h58l45 28M311 116l38-39h50M282 225l31 26h71"/>
      </g>
      <g fontFamily="Consolas,monospace" fontSize="8.5" letterSpacing="1.2" fill="#b3c9d6">
        <text x="44" y="81">A—01</text><text x="370" y="71">B—02</text><text x="350" y="245">C—03</text>
      </g>
      <g transform="translate(224 144) matrix(.91 -.24 .43 .85 0 0)">
        {[44, 26, 9].map((dy, i) => <g key={dy} transform={`translate(0 ${dy})`}>
          <path d={shell} fill={i === 0 ? '#142d42' : 'url(#plate-edge)'} stroke={i === 1 ? '#669aa8' : '#829eb2'} strokeWidth="1.4"/>
          <path d={shell} transform="translate(0 -5)" fill={i === 1 ? '#234f58' : '#223f55'} stroke={i === 1 ? '#93d4c0' : '#718da3'}/>
        </g>)}
        <path d={shell} fill="url(#plate-face)" stroke="#d3e6ee" strokeWidth="1.6"/>
        <path d={shell} fill="url(#plate-lines)"/>
        <path d={shell} transform="scale(.91)" fill="none" stroke="#98b9c9" strokeWidth="1"/>
        <path d={shell} transform="scale(.75)" fill="none" stroke="#7199aa" strokeDasharray="2 4"/>
        <path d="M-51 -6h22l10-17 16 42 13-65 13 44 8-11h19" transform="translate(0 10)"
          fill="none" stroke="#baf4da" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round"/>
        <path d="M-17 59h34" stroke="#84b4c0"/><path d="M-10 64h20" stroke="#84b4c0"/>
      </g>
      <g fill="#a8d6ca"><rect x="100" y="85" width="4" height="4"/><rect x="348" y="75" width="4" height="4"/><rect x="312" y="249" width="4" height="4"/></g>
    </svg>
    <figcaption><span>FIG. 01</span><i/>{hi ? 'सुरक्षा की परतें' : 'Layers of defence'}</figcaption>
  </figure>
}
