//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//オリジナル天気アイコンとイラスト（SVG）
//  OpenWeather の天気ID → 天気の種類 → 自作アイコン
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

// 天気の種類ごとの日本語名と「悪さ」の順位（1日の代表天気を決めるのに使う）
const WX_TYPES = {
    clear:       { label: "晴れ",         rank: 0 },
    clearNight:  { label: "晴れ",         rank: 0 },
    partly:      { label: "晴れ時々くもり", rank: 1 },
    partlyNight: { label: "晴れ時々くもり", rank: 1 },
    cloudy:      { label: "くもり",       rank: 2 },
    fog:         { label: "霧",           rank: 3 },
    drizzle:     { label: "小雨",         rank: 4 },
    rain:        { label: "雨",           rank: 5 },
    sleet:       { label: "みぞれ",       rank: 6 },
    snow:        { label: "雪",           rank: 7 },
    heavyRain:   { label: "強い雨",       rank: 8 },
    thunder:     { label: "雷雨",         rank: 9 }
};

// 予報1件（3時間分）から天気の種類を判定する
// 天気IDの一覧：https://openweathermap.org/weather-conditions
function wxType(item){
    const id    = item.weather[0].id;
    const night = item.sys && item.sys.pod === "n";   // pod：d＝昼、n＝夜
    if(id >= 200 && id < 300) return "thunder";
    if(id >= 300 && id < 400) return "drizzle";
    if(id === 511)            return "sleet";
    if(id >= 500 && id < 600) return (id >= 502 && id <= 504) || id === 522 || id === 531 ? "heavyRain" : "rain";
    if(id >= 611 && id <= 616) return "sleet";
    if(id >= 600 && id < 700) return "snow";
    if(id >= 700 && id < 800) return "fog";
    if(id === 800)            return night ? "clearNight" : "clear";
    if(id === 801 || id === 802) return night ? "partlyNight" : "partly";
    return "cloudy";
}

function wxLabel(type){
    return WX_TYPES[type].label;
}

// 複数の予報の中で、いちばん「悪い」天気の種類を返す（傘が必要かなどが分かりやすいように）
function wxWorst(items){
    return items.map(wxType).reduce((a, b) => WX_TYPES[b].rank > WX_TYPES[a].rank ? b : a);
}

// ＝＝＝ イラストの色 ＝＝＝
const WX_COLOR = { navy: "#27405e", yellow: "#ffd55c", pale: "#ffe694", cheek: "#ffb54d", drop: "#5fb3dc", cloud: "#a9d8ec", gray: "#cfdde7", dark: "#93aabd" };

// ＝＝＝ イラストの部品（小さいアイコンも大きいイラストも、同じ部品で描く）＝＝＝
function wxFace(x, y){
    return `<g transform="translate(${x} ${y})">`
         + `<ellipse cx="-30" cy="11" rx="9" ry="6" fill="${WX_COLOR.cheek}" opacity=".75"/><ellipse cx="30" cy="11" rx="9" ry="6" fill="${WX_COLOR.cheek}" opacity=".75"/>`
         + `<circle cx="-18" r="4.5" fill="${WX_COLOR.navy}"/><circle cx="18" r="4.5" fill="${WX_COLOR.navy}"/>`
         + `<path d="M-8 9q8 8 16 0" fill="none" stroke="${WX_COLOR.navy}" stroke-width="4" stroke-linecap="round"/></g>`;
}
function wxCloud(transform, color, face){
    return `<g transform="${transform}"><path d="M50 120a36 36 0 0 1-4-72 52 52 0 0 1 100-10 42 42 0 0 1 6 82z" fill="${color}"/>${face ? wxFace(98, 78) : ""}</g>`;
}
function wxSun(x, y, scale, face){
    const rays = [0, 45, 90, 135, 180, 225, 270, 315]
        .map(a => `<rect x="-6" y="-84" width="12" height="20" rx="6" transform="rotate(${a})"/>`).join("");
    return `<g transform="translate(${x} ${y}) scale(${scale})" fill="${WX_COLOR.yellow}">${rays}<circle r="54"/>${face ? wxFace(0, -4) : ""}</g>`;
}
function wxMoon(x, y, scale, face){
    return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="M22 -66A68 68 0 1 0 66 26A56 56 0 0 1 22 -66z" fill="${WX_COLOR.yellow}"/>`
         + `${face ? `<g transform="translate(-22 14) scale(.8)">${wxFace(0, 0)}</g>` : ""}</g>`;
}
// points：[x, y, 大きさ] の配列
function wxDrops(points){
    return points.map(p => `<path transform="translate(${p[0]} ${p[1]}) scale(${p[2]})" d="M0 -16C7 -5 10 0 10 6a10 10 0 0 1-20 0C-10 0-7 -5 0 -16z" fill="${WX_COLOR.drop}"/>`).join("");
}
function wxFlakes(points){
    return points.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="${10 * p[2]}" fill="#fff" stroke="${WX_COLOR.drop}" stroke-width="3"/>`).join("");
}
function wxBolt(x, y, scale){
    return `<path transform="translate(${x} ${y}) scale(${scale})" d="M8 -28L-18 8H-2L-10 34L20 -8H4z" fill="${WX_COLOR.yellow}" stroke="${WX_COLOR.navy}" stroke-width="3" stroke-linejoin="round"/>`;
}
function wxFog(x, y, width){
    return `<g stroke="${WX_COLOR.dark}" stroke-width="9" stroke-linecap="round"><path d="M${x} ${y}h${width}M${x + 16} ${y + 20}h${width - 32}"/></g>`;
}

// ＝＝＝ 小さいアイコン（200×184 の座標で描く）＝＝＝
const WX_DRAW = {
    clear:       () => wxSun(100, 92, 1, true),
    clearNight:  () => wxMoon(100, 92, 1.1, true),
    partly:      () => wxSun(72, 68, 0.72) + wxCloud("translate(34 58) scale(.85)", WX_COLOR.cloud, true),
    partlyNight: () => wxMoon(72, 66, 0.75) + wxCloud("translate(34 58) scale(.85)", WX_COLOR.cloud, true),
    cloudy:      () => wxCloud("translate(0 26)", WX_COLOR.gray, true),
    fog:         () => wxCloud("translate(0 0)", WX_COLOR.gray, true) + wxFog(34, 142, 132),
    drizzle:     () => wxCloud("translate(0 0)", WX_COLOR.cloud, true) + wxDrops([[78, 150, 1.2], [122, 150, 1.2]]),
    rain:        () => wxCloud("translate(0 0)", WX_COLOR.cloud, true) + wxDrops([[60, 148, 1.5], [100, 160, 1.5], [140, 148, 1.5]]),
    heavyRain:   () => wxCloud("translate(0 0)", WX_COLOR.dark, true) + wxDrops([[40, 146, 1.5], [72, 162, 1.5], [104, 146, 1.5], [136, 162, 1.5], [164, 146, 1.5]]),
    sleet:       () => wxCloud("translate(0 0)", WX_COLOR.gray, true) + wxDrops([[62, 150, 1.5], [138, 150, 1.5]]) + wxFlakes([[100, 156, 1.2]]),
    snow:        () => wxCloud("translate(0 0)", WX_COLOR.cloud, true) + wxFlakes([[58, 142, 1.1], [100, 158, 1.1], [142, 142, 1.1]]),
    thunder:     () => wxCloud("translate(0 0)", WX_COLOR.dark, true) + wxBolt(100, 148, 1) + wxDrops([[54, 148, 1.3], [146, 148, 1.3]])
};

// アイコンのSVG文字列を返す（size：表示の幅 px）
function wxIcon(type, size){
    return `<svg class="wx-icon" width="${size}" height="${Math.round(size * 0.92)}" viewBox="0 0 200 184" role="img" aria-label="${wxLabel(type)}">${WX_DRAW[type]()}</svg>`;
}

// ＝＝＝ 画面上部の大きいイラスト（400×330 の座標で描く）＝＝＝
// 天気に添える持ち物
const WX_PROPS = {
    umbrella: `<g transform="translate(6 150) rotate(-10 80 80)"><path d="M80 72v72a15 15 0 0 0 30 0M80 12V2" fill="none" stroke="${WX_COLOR.navy}" stroke-width="7" stroke-linecap="round"/>`
            + `<path d="M8 84a72 72 0 0 1 144 0c-13-13-35-13-48 0-13-13-35-13-48 0-13-13-35-13-48 0z" fill="${WX_COLOR.yellow}"/>`
            + `<path d="M56 84C56 50 66 24 80 12c14 12 24 38 24 72-13-13-35-13-48 0z" fill="${WX_COLOR.pale}"/></g>`,
    hat: `<g transform="translate(20 218) rotate(-8 90 50)"><ellipse cx="90" cy="76" rx="90" ry="22" fill="#fff3d1"/>`
       + `<path d="M42 74C40 20 60 4 90 4s50 16 48 70c-24 12-72 12-96 0z" fill="#fff9e6"/><path d="M41 58c28 14 70 14 98 0v17c-26 13-72 13-98 0z" fill="${WX_COLOR.drop}"/></g>`,
    scarf: `<g transform="translate(22 206) rotate(-6 70 50)"><path d="M84 30h38v76H84z" fill="${WX_COLOR.pale}"/><path d="M84 66h38v16H84z" fill="#fff"/>`
         + `<path d="M88 106v12M98 106v12M108 106v12M118 106v12" stroke="${WX_COLOR.yellow}" stroke-width="5" stroke-linecap="round"/>`
         + `<rect width="140" height="46" rx="23" fill="${WX_COLOR.yellow}"/><path d="M34 0h16v46H34zM66 0h16v46H66z" fill="#fff" opacity=".75"/></g>`,
    none: ""
};
const BIG_CLOUD = "translate(95 0) scale(1.45)";
const BIG_DROPS = [[205, 212, 1.1], [255, 236, 1.1], [305, 208, 1.1], [350, 240, 1.1], [222, 284, .9], [290, 290, .9]];
const WX_SCENE = {
    sunny:   () => wxSun(230, 135, 1.55, true) + wxCloud("translate(250 165) scale(.8)", "#fff", false),
    cloudy:  () => wxSun(170, 100, 1) + wxCloud("translate(105 62) scale(1.4)", "#fff", true),
    fog:     () => wxCloud(BIG_CLOUD, "#fff", true) + `<g stroke="#fff" stroke-width="16" stroke-linecap="round"><path d="M150 214h200M184 250h150"/></g>`,
    rain:    () => wxCloud(BIG_CLOUD, "#fff", true) + wxDrops(BIG_DROPS),
    sleet:   () => wxCloud(BIG_CLOUD, "#fff", true) + wxDrops(BIG_DROPS.slice(0, 3)) + wxFlakes(BIG_DROPS.slice(3)),
    snow:    () => wxCloud(BIG_CLOUD, "#fff", true) + wxFlakes(BIG_DROPS),
    thunder: () => wxCloud(BIG_CLOUD, "#e3ebf1", true) + wxBolt(262, 226, 1.5) + wxDrops([[205, 212, 1.1], [325, 212, 1.1], [350, 262, 1], [215, 280, .9]])
};
// scene：天気の絵、prop：添える持ち物
function wxScene(scene, prop){
    return `<svg viewBox="0 0 400 330" aria-hidden="true">${WX_SCENE[scene]()}${WX_PROPS[prop || "none"]}</svg>`;
}

// プランが1つもない画面に散りばめるマーク。場所と大きさは style.css の .mark-○○ で決める
function wxMarks(){
    const svg = (name, viewBox, body) => `<svg class="mark-${name}" viewBox="${viewBox}">${body}</svg>`;
    return ["sunny", "cloudy", "rain", "snow", "thunder"].map(s => svg(s, "90 0 310 310", WX_SCENE[s]())).join("")
         + svg("umbrella", "0 140 190 190", WX_PROPS.umbrella)
         + svg("hat", "10 200 210 130", WX_PROPS.hat);
}
