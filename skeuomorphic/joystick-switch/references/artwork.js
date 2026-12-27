// Traced from the reference at four units per video pixel. Three stacked SVGs share one viewBox, so that
// lighting the lamp only changes an opacity and throwing the lever never repaints the frosted case.
export const VIEW = '0 -145 1250 1350';

const LID = `M30 535L440 75C480 30 530 18 580 26L790 105L1075 215C1108 229 1122 250 1130 285L1180 440C1183 468 1176 484 1160 502
  L745 985C695 1042 632 1056 570 1030L150 805Q138 797 130 785L15 615C2 590 5 565 30 535Z`;
const BASE = `M120 765L212 918Q218 929 228 935L655 1180C730 1218 800 1190 850 1125L1236 668Q1248 652 1243 634L1180 435L640 700Z`;

const blur = (id, amount) => `<filter id="sk-joystick-blur-${id}" color-interpolation-filters="sRGB" filterUnits="userSpaceOnUse"
  x="-400" y="-400" width="2000" height="2000"><feGaussianBlur stdDeviation="${amount}"/></filter>`;
const soft = id => `filter="url(#sk-joystick-blur-${id})"`;
const stops = list => list.map(([at, colour, opacity = 1]) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${opacity}"/>`).join('');
const linear = (id, [x1, y1, x2, y2], list) =>
  `<linearGradient id="sk-joystick-${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;
const radial = (id, attrs, list) => `<radialGradient id="sk-joystick-${id}" ${attrs}>${stops(list)}</radialGradient>`;
const svg = (name, content) =>
  `<svg class="${name} pointer-events-none absolute inset-0 size-full overflow-visible" viewBox="${VIEW}" aria-hidden="true">${content}</svg>`;

export const caseArt = svg('case', `
  <defs>
    ${[['2', 2], ['5', 5], ['7', 7], ['10', 10], ['18', 18], ['24', 24], ['30', 30]].map(([id, amount]) => blur(id, amount)).join('')}
    ${linear('base-left', [150, 820, 640, 1160], [[0, '#c9c9c9'], [.2, '#bdbdbd'], [1, '#bababa']])}
    ${linear('base-right', [1215, 560, 800, 1130], [[0, '#d6d6d6'], [.14, '#c2c1c2'], [.4, '#bbbabb'], [1, '#b1b0b1']])}
    ${linear('plate', [120, 480, 640, 150], [[0, '#dcdcdc'], [.35, '#e5e5e5'], [.7, '#ececec'], [.88, '#f7f7f7'], [1, '#f3f3f3']])}
    ${linear('pane', [960, 180, 800, 420], [[0, '#e9e8e9'], [.4, '#e3e1e2'], [.75, '#cbcdca', .9], [1, '#a9b0aa', 0]])}
    <clipPath id="sk-joystick-lid"><path d="${LID}"/></clipPath>
    <clipPath id="sk-joystick-base"><path d="${BASE}"/></clipPath>
    ${linear('fade', [250, 610, 330, 470], [[0, '#fff', 0], [1, '#fff']])}
    <mask id="sk-joystick-plate-fade" maskUnits="userSpaceOnUse" x="0" y="0" width="900" height="800"><rect width="900" height="800" fill="url(#sk-joystick-fade)"/></mask>
    <clipPath id="sk-joystick-right"><path d="M803 112L690 268L400 570L235 735L262 790L280 815L240 1100H1250V100Z"/></clipPath>
  </defs>

  <!-- Opaque white base -->
  <g clip-path="url(#sk-joystick-base)">
    <path d="${BASE}" fill="url(#sk-joystick-base-left)"/>
    <path d="M690 1020L770 1230L1300 700L1160 420Z" fill="url(#sk-joystick-base-right)" ${soft(5)}/>
    <path d="M612 1040L725 1010L782 1160L765 1215L690 1205Z" fill="#d2d2d2" ${soft(10)}/>
    <path d="M1165 440L1200 520L1250 665" fill="none" stroke="#e9e9e9" stroke-width="20" ${soft(5)}/>
    <path d="M110 775L150 815L570 1042C632 1066 700 1052 755 995L1175 500" fill="none" stroke="#8f8f8f" stroke-width="8" opacity=".55" ${soft(5)}/>
    <path d="M212 918Q218 929 228 935L655 1180C730 1218 800 1190 850 1125L1236 668" fill="none" stroke="#a2a2a2" stroke-width="5" opacity=".55" ${soft(2)}/>
  </g>

  <!-- Frosted lid. Everything inside is a blurred blob: the plastic lets colour through, but no edges -->
  <g clip-path="url(#sk-joystick-lid)">
    <path d="${LID}" fill="#b9beba"/>
    <g ${soft(18)}>
      <path d="M400 540L250 720L140 790L570 1040L700 1030L1180 480L1100 400L930 330L800 280L700 250Z" fill="#727f74"/>
      
      
      <path d="M770 300L850 330L850 480L790 620Z" fill="#a5b9a9"/>
      <path d="M770 610L860 540L800 650L740 710Z" fill="#7fae8d"/>
      </g>
    <path d="M410 570L500 590L590 700L640 830L560 890L440 830L340 760Z" fill="#79ab85" ${soft(30)}/>
    <path d="M570 590L760 610L700 760L640 800L580 720Z" fill="#666b65" ${soft(30)}/>
    <path d="M650 810L800 640L930 520L1060 610L890 830L750 970L630 920Z" fill="#3b3c38" ${soft(24)}/>
    <path d="M960 510L1080 440L1150 500L1060 610L990 590Z" fill="#76bd87" ${soft(18)}/>
    <path d="M700 975L850 800L890 800L740 990Z" fill="#56a06d" ${soft(18)}/>
    <path d="M840 350L960 360L930 500L820 600Z" fill="#80867f" ${soft(30)}/>
    <path d="M1040 370L1150 410L1175 480L1110 460Z" fill="#a09f9e" ${soft(10)}/>
    <g ${soft(18)}>
      <path d="M110 790L280 810L510 890L580 1030L360 960Z" fill="#5d6c60"/>
      <path d="M900 450L990 390L1050 410L950 510Z" fill="#dcded9"/>
      <path d="M1050 470L1130 470L1130 500L1070 520Z" fill="#cfe4d5"/>
    </g>
    <!-- Front corner of the lid: the frosted plastic is thickest there, so it goes white -->
    <path d="M530 905L612 893L640 920L712 972L690 1050L580 1040Z" fill="#bbbfba" ${soft(10)}/>
    <path d="M590 950L620 950L670 1040L620 1040Z" fill="#dadad8" ${soft(10)}/>

    <!-- Clear pane on the right -->
    <path d="M830 130L1070 225C1105 240 1115 275 1085 310L980 430L850 400L800 280Z" fill="url(#sk-joystick-pane)" ${soft(18)}/>
    <path d="M1125 270L1185 460L1165 490L1100 330Z" fill="#dbd9da" ${soft(10)}/>
    <g clip-path="url(#sk-joystick-right)">
      <path d="M800 130L835 165L790 250L720 330L670 285Z" fill="#a3a6a3" ${soft(18)}/>
      <path d="M805 130L832 158L775 225L745 220Z" fill="#7b7d7b" ${soft(10)}/>
    </g>

    <!-- White plate on the left, which thins to frosted plastic near the front -->
    <path d="M-60 560L-60 680L130 700L230 600L330 480L500 480L690 268L720 200L400 -60Z" fill="#dedede" ${soft(30)}/>
    <path d="M0 535L440 40L500 0L590 10L803 112L690 268L500 480L330 440L160 600L60 610Z" fill="url(#sk-joystick-plate)" mask="url(#sk-joystick-plate-fade)"/>
    <path d="M385 540L260 690L190 680L300 540Z" fill="#8f9a93" ${soft(30)}/>
    <path d="M20 600L140 670L235 735L245 770L130 780Z" fill="#cdcecd" ${soft(18)}/>
    <path d="M100 745L200 770L290 800L330 850L150 820Z" fill="#8b948e" opacity=".8" ${soft(18)}/>
    <path d="M60 640L230 722" fill="none" stroke="#a9a9a9" stroke-width="3" opacity=".6" ${soft(2)}/>

    <!-- Light running along the shoulders -->
    <path d="M790 118L1066 224C1112 242 1124 280 1092 316" fill="none" stroke="#f8f7f7" stroke-width="14" ${soft(5)}/>
    <path d="M1092 316L950 480" fill="none" stroke="#efefed" stroke-width="24" opacity=".8" ${soft(7)}/>
    <path d="M950 480L645 832" fill="none" stroke="#a6b5aa" stroke-width="11" opacity=".6" ${soft(5)}/>
    <path d="M650 838C598 892 540 902 470 860" fill="none" stroke="#3f5748" stroke-width="7" opacity=".6" stroke-linecap="round" ${soft(5)}/>
    <path d="M470 856L290 764" fill="none" stroke="#b9c4ba" stroke-width="16" opacity=".7" stroke-linecap="round" ${soft(10)}/>
    <path d="M200 712L70 652C24 634 10 590 40 550L130 450" fill="none" stroke="#f4f4f4" stroke-width="14" opacity=".7" stroke-linecap="round" ${soft(10)}/>
    <!-- Dark rim, then the bright lip where lid meets base -->
    <path d="M60 700L150 800L570 1025C632 1050 695 1036 745 979L1160 496" fill="none" stroke="#4f4c4a" stroke-width="12" opacity=".5" ${soft(5)}/>
  </g>
  <path d="M150 807L570 1032C632 1058 695 1044 745 987L1160 504Q1180 480 1181 455" fill="none" stroke="#c9c5c3" stroke-width="3.5" ${soft(2)}/>
  <path d="M130 785L15 615C2 590 5 565 30 535L440 75C480 30 530 18 580 26L800 110L1075 215" class="edge" fill="none" stroke-width="3.5"/>
  <path d="M1075 215C1108 229 1122 250 1130 285L1180 440L1243 634" class="edge" fill="none" stroke-width="3.5" opacity=".7"/>

  <!-- Joint between the two halves of the lid -->
  <path d="M803 116L690 268" fill="none" stroke="#fbfbfb" stroke-width="9" ${soft(2)}/>
  <path d="M780 125L800 106" fill="none" stroke="#8c8c8c" stroke-width="4" ${soft(2)}/>
  <path d="M422 584L262 748" fill="none" stroke="#66726a" stroke-width="9" opacity=".6" ${soft(5)}/>
  <path d="M396 562L238 728L262 790" fill="none" stroke="#e9eae8" stroke-width="27" stroke-linejoin="round" ${soft(2)}/>
  <path d="M390 556L232 722" fill="none" stroke="#fbfbfb" stroke-width="8" ${soft(2)}/>
  <path d="M262 742L300 775" fill="none" stroke="#dfe5df" stroke-width="16" stroke-linecap="round" ${soft(5)}/>
  <path d="M250 738Q256 775 288 814Q262 760 262 738Z" fill="#3b423d" stroke="#3b423d" stroke-width="4" ${soft(2)}/>`);

export const lampArt = svg('lamp', `
  <defs>
    ${radial('halo', '', [[0, '#ff8a5e'], [.5, '#fb7c66', .92], [.72, '#f07a78', .55], [1, '#ee8a94', 0]])}
  </defs>
  <g clip-path="url(#sk-joystick-lid)">
    <path d="M1040 250L1150 250L1200 480L1080 440L900 370Z" fill="#f8c6c8" opacity=".8" ${soft(30)}/>
    <path d="M1060 380L1200 400L1190 500L1000 730L900 740L800 760L880 600Z" fill="#b8595f" opacity=".85" ${soft(30)}/>
    <path d="M1185 465L745 975" fill="none" stroke="#e67f88" stroke-width="42" ${soft(10)}/>
    <path d="M890 610L1000 610L880 760L790 770Z" fill="#573330" opacity=".7" ${soft(18)}/>
    <ellipse cx="975" cy="485" rx="175" ry="165" fill="url(#sk-joystick-halo)"/>
    <path d="M1060 400L1150 420L1160 470L1100 480Z" fill="#f3a09f" ${soft(18)}/>
    <ellipse cx="955" cy="455" rx="70" ry="62" fill="#ffd0b4" ${soft(18)}/>
    <ellipse cx="1000" cy="515" rx="84" ry="74" fill="#ffcf8c" ${soft(18)}/>
    <path d="M905 440Q945 385 995 420L1060 490Q1040 550 975 545L935 500Z" fill="#fff4e4" ${soft(18)}/>
    <path d="M1085 495L1125 485L1110 515Z" fill="#f3d3b8" ${soft(10)}/>
    <path d="M890 540L950 485" stroke="#dc6a4c" stroke-width="8" opacity=".5" ${soft(7)}/>
    <g clip-path="url(#sk-joystick-right)"><path d="M770 190L800 215L735 320L690 290L695 262Z" fill="#f7a49d" opacity=".9" ${soft(18)}/></g>
  </g>
  <path d="M1066 224C1112 242 1124 280 1092 316L1030 385" fill="none" stroke="#fdeeee" stroke-width="14" opacity=".9" stroke-linecap="round" ${soft(10)}/>`);

export const leverArt = svg('lever', `
  <defs>
    ${linear('dome', [640, 300, 575, 800], [[0, '#f3f2f2'], [.3, '#e2dedf'], [.55, '#c3bcbe'], [.72, '#a69ea0'], [.84, '#8c8785', .8], [1, '#777a74', 0]])}
    ${linear('dome-up', [700, 330, 600, 650], [[0, '#f0f0f0'], [.45, '#e4e3e3'], [.8, '#cfcfcf'], [1, '#aeb0ae']])}
    ${linear('disc', [600, 245, 480, 570], [[0, '#efefef'], [.4, '#e8e7e7'], [.75, '#dcd7d9'], [1, '#cfc8ca']])}
    ${linear('disc-up', [640, 270, 440, 580], [[0, '#ededed'], [.5, '#e6e6e6'], [1, '#dadada']])}
    ${linear('collar', [600, 230, 480, 570], [[0, '#fafafa'], [.5, '#ececec'], [1, '#dcdcdc']])}
    ${linear('seam', [620, 250, 520, 570], [[0, '#9a9a9a', 0], [.4, '#9a9a9a', .4], [.7, '#7b7678', .8], [1, '#5a5557']])}
    <linearGradient id="sk-joystick-steel" x1="0" y1="0" x2="1" y2="0">
      ${stops([[0, '#d9d9d9'], [.14, '#c2c2c2'], [.36, '#7d7d7d'], [.5, '#8c8c8c'], [.72, '#d2d2d2'], [.88, '#ececec'], [1, '#c4c4c4']])}
    </linearGradient>
    <linearGradient id="sk-joystick-steel-side" x1="0" y1="0" x2="1" y2="0">
      ${stops([[0, '#b7b0b3'], [.25, '#cbc6c8'], [.6, '#ebe9ea'], [1, '#f6f6f6']])}
    </linearGradient>
    ${radial('ball', 'cx=".5" cy=".46" r=".56"', [[0, '#d72638'], [.6, '#d92a3b'], [.86, '#df3f4c'], [1, '#e8646b']])}
    <linearGradient id="sk-joystick-floor" x1="0" y1="0" x2="0" y2="1">
      ${stops([[.4, '#c01c32', 0], [.55, '#b5122a', .92], [.7, '#9c1022'], [.84, '#9d1125'], [1, '#b32338']])}
    </linearGradient>
    <linearGradient id="sk-joystick-window" x1=".2" y1="0" x2=".75" y2="1">${stops([[0, '#f98e88', .8], [.55, '#fa9aa0', .85], [1, '#f0707c', .3]])}</linearGradient>
    <clipPath id="sk-joystick-ball-clip"><circle r="161"/></clipPath>
  </defs>

  <!-- Dome under the lid, once for each end of the throw -->
  <g class="dome-left">
    <path d="M700 262C770 305 806 385 802 465C798 590 745 720 660 800C560 820 440 760 405 680L380 540Z" fill="url(#sk-joystick-dome)" ${soft(18)}/>
    <path d="M700 266C768 312 798 385 796 455" fill="none" stroke="#f4f3f3" stroke-width="14" opacity=".55" ${soft(10)}/>
  </g>
  <g class="dome-up">
    <path d="M430 590L800 610L700 760L600 850L480 700Z" fill="#6c726c" opacity=".75" ${soft(30)}/>
    <path d="M700 262C790 320 832 400 832 480C832 540 815 580 790 612C690 648 520 630 400 566Z" fill="url(#sk-joystick-dome-up)" ${soft(10)}/>
  </g>

  <ellipse class="collar" cx="540" cy="406" rx="207" ry="158" transform="rotate(-28 540 406)" fill="url(#sk-joystick-collar)"/>
  <path class="slot" d="M492 301C520 288 552 281 590 281L590 291C555 291 525 295 492 301ZM655 283C676 291 690 303 696 319L672 306Z" ${soft(2)}/>
  <g class="disc">
    <ellipse class="disc-left" fill="url(#sk-joystick-disc)"/>
    <ellipse class="disc-up" fill="url(#sk-joystick-disc-up)"/>
    <ellipse class="seam" fill="none" stroke="url(#sk-joystick-seam)" stroke-width="3.6"/>
  </g>

  <ellipse class="stick-shade" cx="450" cy="500" rx="95" ry="45" fill="#b5acaf" ${soft(30)}/>

  <!-- The stick is drawn upright from its foot, then turned towards the ball -->
  <g class="stick">
    <path class="foot" d="M-49 -6C-48 34 48 34 49 -6" fill="none" stroke="#5f585b" stroke-width="5" ${soft(2)}/>
    <g class="steel-up"><path data-rod fill="url(#sk-joystick-steel)"/></g>
    <g class="steel-left"><path data-rod fill="url(#sk-joystick-steel-side)"/></g>
  </g>

  <g class="ball"><g id="sk-joystick-ball">
    <circle r="161" fill="url(#sk-joystick-ball)"/>
    <g clip-path="url(#sk-joystick-ball-clip)">
      <!-- A lit room above, a dark floor below, and one window: these stay put while the ball travels -->
      <path d="M-185 -20C-175 -85 -130 -135 -75 -145C-95 -80 -95 -30 -75 20L-185 40Z" fill="#f58488" opacity=".75" ${soft(18)}/>
      <path d="M22 -152C100 -140 160 -80 170 10C130 10 95 -15 78 -50C62 -80 26 -90 20 -112Z" fill="url(#sk-joystick-window)" ${soft(7)}/>
      <path d="M170 -70C120 -40 110 10 130 50L190 40Z" fill="#f58a8c" opacity=".6" ${soft(18)}/>
      <rect x="-165" y="-165" width="330" height="330" fill="url(#sk-joystick-floor)"/>
      <circle r="160" fill="none" stroke="#f79aa0" stroke-width="9" opacity=".55" ${soft(5)}/>
    </g>
  </g>
  <path class="glint" d="M-36 126C-32 106 20 110 62 94C66 116 20 146 -20 140Q-34 137 -36 126Z" fill="#dc7f88" opacity=".85" ${soft(7)}/>
  <ellipse class="sheen" cx="0" cy="142" rx="66" ry="16" fill="#c8606c" ${soft(18)}/>
  </g>`);
