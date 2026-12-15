//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝
//画面の共通部品（ボタン・文言・お知らせ・ダイアログ）
//＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝＝

// ボタンを作る
function makeButton(text, className, onClick){
    return $("<button>").attr("type", "button").addClass(className).text(text).on("click", onClick);
}
// 入力欄の下の文言。isError なら赤い文字とアイコンで出す
function showMessage(selector, text, isError){
    $(selector).toggleClass("error", !!isError).text(text);
}
// フォームの送信ボタンを押せなくして task（Promiseを返す関数）を実行し、終わったら元に戻す
async function withSubmitLock(form, task){
    const $button = $(form).find("button[type=submit]").prop("disabled", true);
    try{
        return await task();
    }finally{
        $button.prop("disabled", false);
    }
}

// ＝＝＝ お知らせ（undo を渡すと「元に戻す」ボタンを出す）＝＝＝
let toastTimer = null;
function showToast(text, undo){
    clearTimeout(toastTimer);
    $("#toast span").text(text);
    $("#toast button").toggle(!!undo).off("click").on("click", function(){
        $("#toast").prop("hidden", true);
        undo();
    });
    $("#toast").prop("hidden", false);
    toastTimer = setTimeout(() => $("#toast").prop("hidden", true), 8000);
}

// ＝＝＝ ダイアログ ＝＝＝
function openDialog(selector){
    const dialog = $(selector)[0];
    if(!dialog.open) dialog.showModal();
}
function closeDialog(selector){
    $(selector)[0].close();
}
function isDialogOpen(selector){
    return $(selector)[0].open;
}
$("[data-close]").on("click", function(){
    $(this).closest("dialog")[0].close();
});
// ダイアログの外側を押したら閉じる
$("dialog").on("mousedown", function(e){
    if(e.target !== this) return;
    const box = this.getBoundingClientRect();
    if(e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) this.close();
});
