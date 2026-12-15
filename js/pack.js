//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//持ち物チェックリストの表示（中身を決めるのは checklist.js）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

function renderChecklist(trip){
    const $list = $("#checklist").empty();
    $("#pack-note").text("");
    if(trip.places.length === 0){
        $("#pack-note").text("行き先を追加すると、天気にあわせた持ち物が出てきます。");
        updateProgress();
        return;
    }
    const results = trip.places.map(p => ({ place: p, visitItems: visitItemsOf(p) }));

    // 予報がない訪問先は、リストに反映できていないことを知らせる
    const missing = trip.places.filter(p => weatherResults[p.id] && !visitItemsOf(p) && p.date >= todayString());
    if(missing.length && !getApiKey()) $("#pack-note").text("APIキーを設定すると、天気にあわせた持ち物も出てきます。");
    else if(missing.length) $("#pack-note").text(`${missing.map(p => p.name).join("、")}の天気は、まだ入っていません。`);

    const checked = getTrip(trip.id).checked;
    buildChecklist(results).forEach(function(item){
        const $box = $("<input>").attr("type", "checkbox").prop("checked", !!checked[item.key]).on("change", function(){
            // チェックの状態を旅行ごとに保存する
            const latest = getTrip(trip.id);
            if(!latest) return;
            if(this.checked) latest.checked[item.key] = true;
            else delete latest.checked[item.key];
            updateTrip(latest);
            updateProgress();
        });
        const $label = $("<span>").addClass("item").text(item.label);
        // 一部の訪問先だけで必要なものには、場所の名前を添える
        if(item.places.length && item.places.length < trip.places.length){
            const more = item.places.length > 2 ? `ほか${item.places.length - 2}か所` : "";
            $label.append($("<small>").text(item.places.slice(0, 2).join("、") + more));
        }
        $("<li>").append($("<label>").append($box, $label, item.badge ? $("<span>").addClass("badge").text(item.badge) : null)).appendTo($list);
    });
    updateProgress();
}

// 見出しを押して、折りたたむ・開く
$("#pack-toggle").on("click", function(){
    $(this).attr("aria-expanded", String($(this).attr("aria-expanded") !== "true"));
});

function updateProgress(){
    const $boxes = $("#checklist input");
    const left = $boxes.not(":checked").length;
    $(".pack-left").text($boxes.length === 0 ? "" : left === 0 ? "準備OK！" : `あと${left}つ`);
    $("#pack-banner").prop("hidden", $boxes.length === 0);
}
