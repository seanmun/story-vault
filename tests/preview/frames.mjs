// Original geometric scenery for offline storyboard tests.
export default function frame(index, alternate = false) {
  const sky = alternate ? "#556782" : ["#f1cf96", "#f6dfa9", "#da9171"][index];
  const sun = alternate ? "#fff9df" : "#fff0c8";
  const x = [215, 450, 720][index];
  const water = alternate ? "#2f4864" : "#44868b";
  return `<svg viewBox="0 0 960 540" width="960" height="540" xmlns="http://www.w3.org/2000/svg">
 <rect width="960" height="540" fill="${sky}"/>
 <circle cx="${x}" cy="${[170, 80, 210][index]}" r="67" fill="${sun}"/>
 <path d="M0 180 Q170 110 340 230 T680 180 T1000 180 V350 H0" fill="#67696d" opacity=".46"/>
 <path d="M0 140 Q270 325 525 245 T980 174 V350 H0" fill="#366061"/>
 <path d="M0 182 L180 265 L400 279 L780 234 L960 164 V360 H0" fill="#23474b"/>
 <rect y="292" width="960" height="248" fill="${water}"/>
 ${Array.from({ length: 29 }, (_, i) => `<rect y="${300 + i * 8}" x="${x - 12 + (i % 4) * 12 - i * 2}" width="${20 + i * 4}" height="3" rx="2" fill="${sun}" opacity=".55"/>`).join("")}
 <g transform="translate(${[660, 365, 255][index]} ${[373, 423, 337][index]}) scale(${[0.8, 1.35, 0.58][index]})">
 <path d="M-98 0 H96 L64 25 H-62Z" fill="#602e28"/><path d="M-5 -145 V0" stroke="#362d2c" stroke-width="5"/>
 <path d="M-11 -131 L-11 -6 L-76 -6Z" fill="#edb368"/><path d="M2 -148 Q48 -94 70 -6 H2Z" fill="#fff0d1"/></g>
 <path d="M0 434 L115 457 L225 506 L358 540 H0 M960 431 L767 523 L650 540 H960" fill="#152f34"/>
 ${[5, 62, 882, 933].map((v, i) => `<path d="M${v} ${100 + (i % 2) * 95} l-76 220 h25 l-52 141 h210 l-52 -141 h25Z" fill="#183d3b"/><path d="M${v} 280v240" stroke="#183d3b" stroke-width="15"/>`).join("")}
 </svg>`;
}
