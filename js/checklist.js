//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//持ち物チェックリスト
//  各訪問先の予報（訪問日の日中）から、必要な持ち物を決める
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

// 表示する分類の順番
const CHECK_CATEGORIES = ["雨・雪の対策", "服装", "暑さ・寒さ・体調", "基本の持ち物"];

// 天気に関係なく、いつも入れる持ち物
const BASIC_ITEMS = [
    { key: "wallet",       label: "財布・身分証" },
    { key: "phone",        label: "スマートフォン" },
    { key: "charger",      label: "充電器・モバイルバッテリー" },
    { key: "handkerchief", label: "ハンカチ・ティッシュ" },
    { key: "medicine",     label: "常備薬" }
];

// 予報の配列から、判断に使う数値をまとめて計算する
function weatherStats(items){
    const num = (f) => items.map(f);
    const stats = {
        maxTemp:   Math.round(Math.max(...num(i => i.main.temp))),
        minTemp:   Math.round(Math.min(...num(i => i.main.temp))),
        minFeels:  Math.round(Math.min(...num(i => i.main.feels_like))),
        maxPop:    Math.round(Math.max(...num(i => i.pop)) * 100),
        maxRain3h: Math.max(...num(precipitation)),
        totalRain: items.reduce((sum, i) => sum + precipitation(i), 0),
        maxWind:   Math.max(...num(i => i.wind.speed)),
        minHumid:  Math.min(...num(i => i.main.humidity)),
        isMuggy:   items.some(i => i.main.temp >= 25 && i.main.humidity >= 75),
        hasSnow:   items.some(i => i.snow && i.snow["3h"] > 0),
        hasThunder: items.some(i => wxType(i) === "thunder"),
        hasSun:    items.some(i => ["clear", "partly"].includes(wxType(i))),
        hasRain:   items.some(i => ["drizzle", "rain", "heavyRain", "thunder"].includes(wxType(i)))
    };
    // 確率は低めでも雨マークが出ていれば、折りたたみ傘をすすめる
    stats.needsFoldingUmbrella = stats.maxPop < 50 && (stats.maxPop >= 30 || stats.hasRain);
    return stats;
}

// チェックリストを作る
//   results：[{ place: 訪問先, visitItems: 訪問日の日中の予報（なければ null） }, ...]
//   戻り値：[{ key, label, badge: 理由の短い言葉, places: [当てはまる訪問先の名前] }, ...]
// ★ 判断の基準（数字）は、この関数の中で調整できます
function buildChecklist(results){
    const found = {};   // key → 持ち物
    // reason：{ place: 訪問先の名前, text: 理由, level: 強さ }。いちばん強い理由を badge に出す
    function add(category, key, label, reason){
        if(!found[key]) found[key] = { key, label, category, badge: "", places: [], level: -Infinity };
        if(!reason) return;
        const item = found[key];
        if(!item.places.includes(reason.place)) item.places.push(reason.place);
        if(reason.level > item.level){
            item.level = reason.level;
            item.badge = reason.text;
        }
    }

    results.forEach(function(r){
        if(!r.visitItems) return;
        const s = weatherStats(r.visitItems);
        const at = (text, level) => ({ place: r.place.name, text: text, level: level || 0 });

        // 雨・雪
        const RAIN = "雨・雪の対策";
        if(s.maxPop >= 50)      add(RAIN, "umbrella", "傘", at(`雨 ${s.maxPop}%`, s.maxPop));
        else if(s.needsFoldingUmbrella) add(RAIN, "foldingUmbrella", "折りたたみ傘", at(`雨 ${s.maxPop}%`, s.maxPop));
        if(s.hasThunder || s.maxRain3h >= 10){
            add(RAIN, "raincoat", "レインコート・防水の靴", at(s.hasThunder ? "雷雨" : "強い雨"));
        }
        if(s.hasSnow)           add(RAIN, "snowBoots", "滑りにくい靴", at("雪"));

        // 服装（日中いちばん低い体感温度で判断）
        const WEAR = "服装";
        const feels = at(`体感 ${s.minFeels}°`, -s.minFeels);
        if(s.minFeels < 5){
            add(WEAR, "coat",  "厚手のコート・ダウン", feels);
            add(WEAR, "scarf", "マフラー・手袋", feels);
        }else if(s.minFeels < 15){
            add(WEAR, "jacket", "上着（ジャケット・セーター）", feels);
        }else if(s.minFeels < 23){
            add(WEAR, "cardigan", "薄手の羽織（カーディガンなど）", feels);
        }
        if(s.maxTemp >= 25)               add(WEAR, "shortSleeve", "半袖・通気性のよい服", at(`最高 ${s.maxTemp}°`, s.maxTemp));
        if(s.maxTemp - s.minTemp >= 10)   add(WEAR, "layers", "脱ぎ着しやすい重ね着", at(`寒暖差 ${s.maxTemp - s.minTemp}°`, s.maxTemp - s.minTemp));
        if(s.maxWind >= 10)               add(WEAR, "windbreaker", "風を通しにくい上着", at(`風速 ${Math.round(s.maxWind)}m`, s.maxWind));

        // 暑さ・寒さ・体調
        const BODY = "暑さ・寒さ・体調";
        if(s.minFeels < 0)                add(BODY, "warmer", "カイロ", feels);
        if(s.maxTemp >= 28)               add(BODY, "drink", "飲み物・塩分タブレット", at(`最高 ${s.maxTemp}°`, s.maxTemp));
        if(s.hasSun && s.maxTemp >= 20)   add(BODY, "sunscreen", "帽子・日焼け止め", at("日差し"));
        if(s.isMuggy)                     add(BODY, "towel", "汗ふきタオル", at("蒸し暑い"));
        if(s.minHumid <= 30)              add(BODY, "moisture", "保湿クリーム・のど飴", at(`湿度 ${s.minHumid}%`, -s.minHumid));
    });

    // 基本の持ち物（泊まりがけなら着替えなどを足す）
    const BASIC = "基本の持ち物";
    const nights = countNights(results.map(r => r.place.date));
    if(nights > 0){
        add(BASIC, "clothes",  `着替え ${nights}泊分`);
        add(BASIC, "toiletry", "洗面用具");
    }
    BASIC_ITEMS.forEach(i => add(BASIC, i.key, i.label));

    // 分類の順に並べて返す
    return CHECK_CATEGORIES.flatMap(c => Object.values(found).filter(i => i.category === c));
}

// 続いている日程の泊数。予定のない日が1日までなら続きとみなし、それより空いたら別の旅行として区切る
// 区切りが複数あるときは、いちばん長い続きの泊数を返す
function countNights(dates){
    const days = [...new Set(dates)].sort().map(d => Date.parse(d) / 86400000);
    let start = days[0], longest = 0;
    days.forEach(function(day, i){
        if(i > 0 && day - days[i - 1] > 2) start = day;
        longest = Math.max(longest, day - start);
    });
    return longest;
}
