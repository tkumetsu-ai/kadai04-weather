//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//訪問先・住所の入力候補
//  使っているAPI（すべてキー不要）
//   ・国土地理院 住所検索       … 住所の一部 → 住所の候補
//   ・国土地理院 逆ジオコーダ   … 緯度経度 → 住所
//   ・Wikipedia / Photon(OpenStreetMap) … 場所の名前 → 緯度経度
//  候補の形：{ name, address, lat, lon }
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
const SUGGEST_MAX   = 8;     // 候補の最大数
const SUGGEST_DELAY = 400;   // 入力が止まってから検索するまでの時間（ミリ秒）

function getJson(url, data){
    return Promise.resolve($.ajax({ url: url, type: "get", data: data, dataType: "json", timeout: 10000 }));
}

//＝＝＝ 緯度経度 → 住所 ＝＝＝
// 市区町村コード → 市区町村名 の表（国土地理院）。最初に必要になったときに1回だけ読み込む
let muniPromise = null;
function loadMuniTable(){
    if(!muniPromise){
        window.GSI = window.GSI || {};
        muniPromise = Promise.resolve($.ajax({
            url: "https://maps.gsi.go.jp/js/muni.js", dataType: "script", cache: true, timeout: 10000
        })).then(() => window.GSI.MUNI_ARRAY).catch(function(error){
            muniPromise = null;   // 失敗したら次回もう一度読み込む
            throw error;
        });
    }
    return muniPromise;
}
// "13106" → "東京都台東区"（表の中身は '13,東京都,13106,台東区' の形）
async function muniName(code){
    const row = (await loadMuniTable())[String(Number(code))];
    if(!row) return "";
    const cols = row.split(",");
    return cols[1] + cols[3].replace(/\s/g, "");
}

const addressCache = {};   // 同じ地点を何度も問い合わせないための記録
async function reverseGeocode(lat, lon){
    const cacheKey = lat + "," + lon;
    if(!addressCache[cacheKey]){
        const data = await getJson("https://mreversegeocoder.gsi.go.jp/reverse-geocoder/LonLatToAddress", { lat: lat, lon: lon });
        if(!data.results) return "";   // 海の上や海外など
        const town = /^[－−-]?$/.test(data.results.lv01Nm) ? "" : data.results.lv01Nm;
        addressCache[cacheKey] = (await muniName(data.results.muniCd)) + town;
    }
    return addressCache[cacheKey];
}

//＝＝＝ 住所の一部 → 住所の候補 ＝＝＝
async function searchAddresses(query){
    const list = await getJson("https://msearch.gsi.go.jp/address-search/AddressSearch", { q: query });
    // 関係のうすい結果も混ざるので、入力した文字（番地の数字より前）を含むものに絞る
    const base = query.replace(/[0-9０-９].*$/, "").replace(/\s/g, "");
    let hits = list.filter(x => x.properties.title.includes(base));
    if(hits.length === 0) hits = list.length <= 5 ? list : [];

    const results = [];
    for(const x of hits){
        if(results.length >= SUGGEST_MAX) break;
        let address = x.properties.title;
        // 「東浅草一丁目」のように市区町村が省かれている結果には、頭に補う
        if(x.properties.addressCode){
            address = (await muniName(x.properties.addressCode).catch(() => "")) + address;
        }
        if(results.some(r => r.address === address)) continue;
        // 座標は [経度, 緯度] の順で入っている
        // 「浅草寺病院」のような施設名は、番地や町名ではないので区別しておく
        const facility = !!x.properties.addressCode && !/(丁目|番|号|番地)$/.test(address);
        results.push({ name: "", address: address, facility: facility, lat: x.geometry.coordinates[1], lon: x.geometry.coordinates[0] });
    }
    return results;
}

//＝＝＝ 場所の名前 → 場所の候補（住所つき）＝＝＝
// ★ 候補に出す種類は、ここの言葉で調整できます（どれも、説明文や記事名の「終わり」と比べる）
// 出さないもの：出来事・人物・会社・作品など
const NOT_PLACE = /(事件|事故|災害|震災|地震|火災|噴火|戦争|戦い|合戦|紛争|暴動|テロ|裁判|大会|選手権|人物|俳優|女優|歌手|選手|政治家|作家|実業家|企業|会社|メーカー|事業者|放送局|テレビ局|ラジオ局|新聞社|銀行|団体|組織|地下鉄|路線|番組|漫画|アニメ|映画|楽曲|小説)$/;
const EVENT_TITLE = /(事件|事故|災害|震災|地震|火災|暴動|テロ)$/;
// 種別が分からないときに、場所とみなすもの
const PLACE_WORDS = /(駅|空港|港|寺|寺院|神社|大社|神宮|教会|聖堂|城|城跡|宮殿|御所|内裏|庭園|公園|広場|遊園地|テーマパーク|動物園|水族館|植物園|博物館|美術館|資料館|記念館|文学館|科学館|図書館|劇場|演芸場|寄席|ホール|映画館|競技場|球場|ドーム|スタジアム|アリーナ|体育館|施設|建物|建築物|ビル|タワー|塔|百貨店|デパート|ショッピングセンター|ショッピングモール|商店街|市場|店|店舗|ホテル|旅館|温泉|温泉地|温泉街|銭湯|スキー場|キャンプ場|牧場|大学|学校|校|病院|橋|通り|坂|山|峠|滝|湖|池|沼|川|河川|海岸|海水浴場|砂丘|岬|島|渓谷|湿原|洞窟|鍾乳洞|古墳|遺跡|史跡|旧跡|名勝|跡|跡地|街|町|村|市|区|地区|地域|地名|町名|繁華街|都市|集落|交差点)$/;
// Wikipediaの座標についている種別のうち、場所とみなすもの
const PLACE_TYPES = ["railwaystation", "airport", "landmark", "edu", "city", "adm1st", "adm2nd", "adm3rd", "mountain", "waterbody", "isle", "forest", "pass", "river"];

function isPlaceArticle(title, type, description){
    const clean = (text) => (text || "").replace(/\s*[(（][^()（）]*[)）]\s*$/, "").replace(/。$/, "");
    const name = clean(title), about = clean(description);
    if(type === "event" || EVENT_TITLE.test(name) || NOT_PLACE.test(about)) return false;
    return PLACE_TYPES.includes(type) || PLACE_WORDS.test(about || name);
}

async function searchWikipediaPlaces(query){
    const data = await getJson("https://ja.wikipedia.org/w/api.php", {
        action: "query", format: "json", origin: "*", redirects: 1,
        generator: "prefixsearch", gpssearch: query, gpslimit: 30,
        prop: "coordinates|description", coprop: "type", colimit: 50
    });
    if(data.error) throw new Error(data.error.info);
    return Object.values((data.query && data.query.pages) || {})
        .filter(p => p.coordinates && isPlaceArticle(p.title, p.coordinates[0].type, p.description))
        .sort((a, b) => a.index - b.index)
        .map(p => ({ name: p.title, lat: p.coordinates[0].lat, lon: p.coordinates[0].lon }));
}

// OpenStreetMapの種別のうち、候補に出すもの（true はその分類のすべて）
const OSM_PLACES = {
    railway:  ["station", "halt"],
    aeroway:  ["aerodrome", "terminal"],
    place:    ["province", "city", "town", "village", "suburb", "quarter", "island"],
    amenity:  ["place_of_worship", "restaurant", "cafe", "bar", "pub", "fast_food", "food_court", "theatre", "cinema", "arts_centre",
               "community_centre", "conference_centre", "exhibition_centre", "events_venue", "library", "planetarium", "marketplace",
               "public_bath", "townhall", "university", "college", "school", "hospital", "ferry_terminal", "bus_station"],
    natural:  ["peak", "volcano", "beach", "hot_spring", "cave_entrance"],
    man_made: ["tower", "lighthouse", "bridge", "observatory"],
    tourism: true, leisure: true, historic: true, shop: true, building: true
};
function isOsmPlace(p){
    const values = OSM_PLACES[p.osm_key];
    return values === true || (Array.isArray(values) && values.includes(p.osm_value));
}

async function searchPhotonPlaces(query){
    // 道路・バス停などは検索の時点で除く（"!" は除外の意味）。bbox は日本の範囲
    // lang: "default" は現地語の名前。指定しないと、英語設定のブラウザでは "Asakusa" のように返ってくる
    const exclude = ["highway", "information", "public_transport", "waterway", "railway:stop", "railway:rail", "building:train_station", "amenity:bicycle_rental", "amenity:parking"];
    const params = new URLSearchParams({ q: query, limit: 20, bbox: "122,24,146,46", lang: "default" });
    exclude.forEach(tag => params.append("osm_tag", "!" + tag));
    const data = await getJson("https://photon.komoot.io/api/?" + params);
    return data.features
        .filter(f => f.properties.name && isOsmPlace(f.properties))
        .map(function(f){
            // 駅は「浅草」のように駅名だけで登録されているので、「駅」をつけて町の名前と区別する
            const station = f.properties.osm_key === "railway" && !/駅$/.test(f.properties.name);
            return { name: f.properties.name + (station ? "駅" : ""), lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
        })
        .filter(p => p.name.includes(query));
}

const IS_ADDRESS = /^(東京都|北海道|京都府|大阪府|.{2,3}県).*[市区町村]/;

// 入力と名前が同じ場所と、「駅」をつけると同じになる場所を、1件ずつ選ぶ（先頭に出すため）
// 全部を先頭にすると、各地の同じ名前の場所だけで候補が埋まってしまう
function leadPlaces(places, query){
    return [places.find(p => p.name === query), places.find(p => p.name === query + "駅")].filter(p => p);
}

async function searchPlaces(query){
    // 片方が失敗しても、もう片方の結果を使う
    const found = await Promise.allSettled([searchWikipediaPlaces(query), searchPhotonPlaces(query)]);
    if(found.every(r => r.status === "rejected")) throw found[0].reason;

    const places = [];
    found.filter(r => r.status === "fulfilled").flatMap(r => r.value).forEach(function(p){
        // 「清水寺 (長崎市)」→「清水寺」。同じ名前で500m以内なら同じ場所とみなす
        p.name = p.name.replace(/ \(.+\)$/, "");
        const same = places.some(q => q.name === p.name && L.latLng(q.lat, q.lon).distanceTo([p.lat, p.lon]) < 500);
        if(!same) places.push(p);
    });
    const lead = leadPlaces(places, query);
    const top = [...lead, ...places.filter(p => !lead.includes(p))].slice(0, SUGGEST_MAX);
    // 住所の取得に失敗しても、候補は残す（消すと、同じ名前の別の場所が先頭に繰り上がってしまう）
    await Promise.all(top.map(async function(p){
        const address = () => reverseGeocode(p.lat, p.lon);
        p.address = await address().catch(address).catch(() => "住所不明（地図の位置で登録）");
    }));
    return top.filter(p => p.address);
}

//＝＝＝ 名前でも住所でも探せる検索（旅程に追加する欄で使う）＝＝＝
//  「追加」を押すと先頭の候補が入るので、いちばん近いものを先頭にする
async function searchAny(query){
    const found = await Promise.allSettled([searchPlaces(query), searchAddresses(query)]);
    if(found.every(r => r.status === "rejected")) throw found[0].reason;
    const list = (r) => r.status === "fulfilled" ? r.value : [];
    const places    = list(found[0]);
    // 住所検索の結果には交番や湾の名前も混ざるので、住所の形をしたものだけにする
    const addresses = list(found[1]).filter(a => !a.facility && IS_ADDRESS.test(a.address) && !/(交番|駐在所|警察署|郵便局)$/.test(a.address));
    const exact  = leadPlaces(places, query);
    const others = places.filter(p => !exact.includes(p));
    // 住所らしい文字が入っていたら、住所の候補を先に出す（「京都駅」のように名前が一致するものは、それより先）
    const looksLikeAddress = /[都道府県市区町村]|[0-9０-９]/.test(query);
    return looksLikeAddress
        ? [...exact, ...addresses.slice(0, 5), ...others].slice(0, SUGGEST_MAX)
        : [...[...exact, ...others].slice(0, 5), ...addresses].slice(0, SUGGEST_MAX);
}

//＝＝＝ 入力欄の下に候補を出す部品 ＝＝＝
//  戻り値の show(候補) で検索済みの候補を表示でき、first() で先頭（↑↓で選んでいればそれ）の候補を取り出せる
//  search(文字) → 候補の配列を返すPromise ／ onSelect(候補) … 選ばれたときの処理
function setupSuggest(inputSelector, search, onSelect){
    const $input = $(inputSelector);
    const listId = $input.attr("id") + "-suggest";
    const $list = $("<ul>").addClass("suggest-list").attr({ id: listId, role: "listbox" }).hide()
        .appendTo($input.closest(".suggest"));
    $input.attr({ autocomplete: "off", role: "combobox", "aria-controls": listId, "aria-expanded": "false" });

    let timer = null;
    let requestId = 0;   // 古い検索結果が後から表示されないようにする番号
    let items = [];
    let active = -1;     // ↑↓キーで選んでいる位置
    let last = null;     // 最後に出した候補。ボタンを押して一覧が閉じた後でも使えるように残しておく

    function close(){
        clearTimeout(timer);
        requestId++;
        items = [];
        active = -1;
        $list.hide().empty();
        $input.attr("aria-expanded", "false").removeAttr("aria-activedescendant");
    }
    function open(){
        $list.show();
        $input.attr("aria-expanded", "true");
    }
    function showNote(text){
        $list.empty().append($("<li>").addClass("suggest-note").text(text));
        open();
    }
    function showItems(results){
        items = results;
        active = -1;
        last = { query: $input.val().trim(), item: results[0] };
        $list.empty();
        results.forEach(function(item, i){
            $("<li>").attr({ id: `${listId}-${i}`, role: "option" })
                .text(item.name || item.address)
                .append(item.name ? $("<small>").text(item.address) : null)
                .on("click", () => select(item))
                .appendTo($list);
        });
        open();
    }
    function select(item){
        close();
        onSelect(item);
    }
    function setActive(index){
        active = (index + items.length) % items.length;
        last.item = items[active];
        $list.children().removeClass("active").attr("aria-selected", "false")
            .eq(active).addClass("active").attr("aria-selected", "true")[0].scrollIntoView({ block: "nearest" });
        $input.attr("aria-activedescendant", `${listId}-${active}`);
    }
    function schedule(){
        close();
        last = null;
        const query = $input.val().trim();
        if(query.length < 2) return;
        const id = requestId;
        timer = setTimeout(function(){
            showNote("候補を検索中...");
            search(query).then(function(results){
                if(id !== requestId) return;
                if(results.length === 0){
                    showNote("候補が見つかりませんでした");
                    return;
                }
                showItems(results);
            }).catch(function(error){
                console.error(error);
                if(id === requestId) showNote("候補を取得できませんでした");
            });
        }, SUGGEST_DELAY);
    }

    $input.on("input", function(e){
        if(e.originalEvent && e.originalEvent.isComposing) return;   // 漢字変換の途中では検索しない
        schedule();
    });
    $input.on("compositionend", schedule);   // 変換が確定したら検索する
    $input.on("blur", close);
    $list.on("mousedown", e => e.preventDefault());   // 候補を押したときに入力欄のフォーカスが外れないようにする
    $input.on("keydown", function(e){
        if(e.originalEvent && e.originalEvent.isComposing) return;
        if(e.key === "Escape") close();
        if(items.length === 0) return;
        if(e.key === "ArrowDown"){ e.preventDefault(); setActive(active + 1); }
        if(e.key === "ArrowUp"){ e.preventDefault(); setActive(active < 0 ? items.length - 1 : active - 1); }
        if(e.key === "Enter" && active >= 0){ e.preventDefault(); select(items[active]); }
    });

    return {
        close: close,
        first: () => last && last.query === $input.val().trim() ? last.item : null,
        show: function(results){
            close();
            $input.trigger("focus");
            showItems(results);
        }
    };
}
