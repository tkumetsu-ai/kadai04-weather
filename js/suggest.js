//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//入力欄の下に候補を出す部品
//  戻り値の show(候補) で検索済みの候補を表示でき、first() で先頭（↑↓で選んでいればそれ）の候補を取り出せる
//  search(文字) → 候補の配列を返すPromise ／ onSelect(候補) … 選ばれたときの処理
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

const SUGGEST_DELAY = 400;   // 入力が止まってから検索するまでの時間（ミリ秒）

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
