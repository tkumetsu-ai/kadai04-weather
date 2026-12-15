//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//画面上部の「一言メッセージ」
//  その日の天気から、大きな一言・補足・イラストを決める
//  傘や上着の基準は checklist.js（持ち物）とそろえている
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

// slots：[{ hour: 時, item: 予報 }, ...]（その日の訪問時間帯の分。時刻の順）
// 戻り値：{ title: [1行目, 2行目], text: 補足, scene: 天気の絵, prop: 添える持ち物 }
function buildMessage(slots){
    const items = slots.map(s => s.item);
    const s = weatherStats(items);
    const types = items.map(wxType);
    const has = (type) => types.includes(type);
    const needsUmbrella = s.maxPop >= 50 || s.needsFoldingUmbrella;
    const umbrella = s.maxPop >= 50 ? "傘を忘れずにね" : "折りたたみ傘を持ってね";

    // 体感温度にあわせた服装の一言
    let wear = "";
    if(s.minFeels < 5)       wear = `体感は${s.minFeels}°まで下がるので、コートとマフラーもあると安心。`;
    else if(s.minFeels < 15) wear = `体感は${s.minFeels}°まで下がるので、上着があると安心。`;
    else if(s.minFeels < 23 && s.maxTemp < 30) wear = "薄手の羽織が1枚あると安心。";
    if(s.maxTemp >= 28)      wear += `日中は${s.maxTemp}°まで上がるので、こまめに水分をとってね。`;

    const result = (line1, line2, scene, prop, lead) =>
        ({ title: [line1, line2], text: (lead || "") + wear, scene: scene, prop: prop });

    // ＝＝＝ 雷・雪・みぞれ・雨 ＝＝＝
    if(has("thunder")) return result("雷雨になりそう。", "予定はゆったりめにね", "thunder", "umbrella", "傘を持って、雷が鳴ったら建物の中へ。");
    if(has("snow"))    return result("雪が降りそう。", "あったかくして行こうね", "snow", "scarf", "足もとがすべりやすいので気をつけてね。");
    if(has("sleet"))   return result("みぞれ模様。", umbrella, "sleet", needsUmbrella ? "umbrella" : "scarf");
    if(needsUmbrella){
        const rain = rainTiming(slots);
        return result(rain.title, has("heavyRain") ? "しっかり傘を持ってね" : umbrella, "rain", "umbrella", rain.text);
    }

    // ＝＝＝ 雨の心配がない日 ＝＝＝
    const sky = wxWorst(items);   // clear / partly / cloudy / fog など
    const sunny = s.hasSun && ["clear", "clearNight", "partly", "partlyNight"].includes(sky);
    const scene = sunny ? "sunny" : (sky === "fog" ? "fog" : "cloudy");
    const warmSun = s.hasSun && s.maxTemp >= 20;
    const prop = warmSun ? "hat" : (s.minFeels < 5 ? "scarf" : "none");
    const sunText = warmSun ? "日差しが強めです。日焼け止めも持っていこう。" : "";

    if(s.maxWind >= 10)  return result("風が強そう。", "羽織るものを持ってね", scene, prop, sunText);
    if(s.maxTemp >= 30)  return result("暑くなりそう。", "飲み物を忘れずにね", scene, prop, sunText);
    if(s.minFeels < 5)   return result(sunny ? "晴れて寒い日。" : "寒い一日。", "あったかくして行こうね", scene, prop);
    if(sky === "fog")    return result("霧が出そう。", "足もとに気をつけてね", scene, prop);
    if(sunny && warmSun) return result("ぽかぽか晴れ。", "帽子があると安心", scene, prop, sunText);
    if(sunny)            return result("気持ちいい晴れ。", "上着を忘れずにね", scene, prop);
    if(s.minFeels < 15)  return result("くもり空。", "上着を忘れずにね", scene, prop);
    return result("くもり空。", "歩きやすい一日だね", scene, prop, sunText);
}

// 雨がいつごろ降るかを言葉にする
function rainTiming(slots){
    const wet = slots.filter(s => s.item.pop >= 0.3 || ["drizzle", "rain", "heavyRain"].includes(wxType(s.item)));
    const first = wet[0].hour;
    const last  = wet[wet.length - 1].hour;
    const start = slots[0].hour;
    if(wet.length === slots.length){
        if(start >= 18) return { title: "夜は雨。", text: "" };
        if(start >= 12) return { title: "午後は雨。", text: "" };
        return { title: "一日じゅう雨。", text: "" };
    }
    const lead = first > start ? `${first}時ごろから降りそうです。` : "";
    if(first >= 18) return { title: "夜から雨。", text: lead };
    if(first >= 12) return { title: "午後から雨。", text: lead };
    if(last < 12)   return { title: "午前中は雨。", text: "お昼ごろにはあがりそうです。" };
    return { title: "ときどき雨。", text: lead };
}
