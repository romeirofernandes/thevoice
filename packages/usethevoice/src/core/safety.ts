import type { Action, ScreenItem } from "./types.js";
import { personal } from "./privacy.js";
import { words } from "./text.js";

const verbs: [RegExp, string][] = [
  [
    /\b(delete|remove|destroy|erase|trash|wipe|discard|purge|reset|clear all|empty|archive|terminate|uninstall|unpublish)\b/i,
    "delete",
  ],
  [/\b(send|invite|publish|post|share|reply|broadcast|notify|email)\b/i, "send"],
  [/\b(pay|buy|purchase|place order|subscribe|upgrade|downgrade|donate|transfer|withdraw|refund)\b/i, "pay"],
  [/^\W*check ?out\W*$|\b(to|and|&) check ?out\b|\bcheck ?out (now|with)\b/i, "pay"],
  [/\b(approve|reject|accept|deny|merge|deploy|release|launch|sign(?! ?(in|up|out|on)\b))\b/i, "approve"],
  [
    /\b(cancel|end|close|stop|leave)\b.*\b(subscription|order|booking|reservation|plan|membership|account|appointment|team|workspace|organi[sz]ation)\b/i,
    "cancel",
  ],
  [
    /\b(permission|role|admin|owner|revoke|grant|access|api key|token|deactivate|disable|suspend|ban|block|public|private|visible|visibility|anyone|everyone)\b/i,
    "change access to",
  ],
  [/\b(log ?out|sign ?out)\b/i, "sign out of"],
];
/** The same words in other languages. A star means any ending. Nobody can list them all, so an unknown button asks too. */
const abroad: [string, string][] = [
  [
    "supprim* effac* retirer archiver vider eliminar* elimina* borrar* quitar archivar* vaciar losch* entfern* archivieren leeren excluir apagar remover arquivar cancella cancellare rimuovi* archivia* verwijder* usun* удал* очистить 删除 刪除 移除 清空 削除 삭제 제거 हटाएं मिटाएं حذف إزالة sil",
    "delete",
  ],
  [
    "envoy* publier partager inviter enviar* envia publicar* compartir* invitar* senden absenden veroffentlich* teilen einladen compartilhar* convidar* invia inviare pubblica pubblicare condividi* invita invitare verstuur* verzenden wyslij opublik* отправ* опубликовать пригласить 发送 發送 发布 發佈 分享 邀请 送信 公開 共有 招待 보내기 전송 게시 초대 भेजें إرسال ارسال نشر gonder",
    "send",
  ],
  [
    "payer acheter commander pagar* comprar* bezahlen kaufen bestellen paga acquista* ordina ora betalen kopen zaplac kup оплат* купить 支付 付款 购买 購買 購入 支払* 결제 구매 भुगतान खरीदें دفع شراء",
    "pay",
  ],
  [
    "approuver accepter refuser aprobar* aceptar* rechazar* genehmigen akzeptieren ablehnen aprovar* aceitar* rejeitar* approva approvare accetta accettare rifiuta* одобрить принять отклонить 批准 同意 拒绝 承認 却下 승인 거절",
    "approve",
  ],
  [
    "deconnexion deconnecter abmelden ausloggen desconectar* sair esci disconnetti* выйти 退出登录 登出 ログアウト サインアウト 로그아웃",
    "sign out of",
  ],
];
const phrases: [string, string][] = [
  ["cerrar sesion", "sign out of"],
  ["cerrar la sesion", "sign out of"],
  ["se deconnecter", "sign out of"],
  ["लॉग आउट", "sign out of"],
  ["تسجيل الخروج", "sign out of"],
];
/** Labels that only look, go somewhere, or start and save the person's own work. */
const calm = `open show view see hide close cancel back next previous prev more less menu search find filter sort edit rename new add create save update select choose pick copy expand collapse toggle refresh reload
  help settings preferences details learn read play pause zoom theme dark light language today yesterday week month year calendar list grid skip dismiss got ok okay continue done explore browse preview home profile undo redo download export print scroll jump load retry resize layout panel
  x square circle pen chevron arrow plus pencil eye moon sun ellipsis dots monday tuesday wednesday thursday friday saturday sunday
  ouvrir voir afficher fermer annuler retour suivant precedent rechercher filtrer trier modifier nouveau nouvelle ajouter creer enregistrer sauvegarder abrir ver mostrar cerrar cancelar volver atras siguiente anterior buscar filtrar ordenar editar nuevo nueva anadir agregar crear guardar
  offnen anzeigen schließen abbrechen zuruck weiter mehr suchen filtern sortieren bearbeiten neu neue neuer hinzufugen erstellen speichern fechar voltar proximo salvar novo nova adicionar criar apri vedi mostra chiudi annulla indietro avanti cerca filtra modifica nuovo nuova aggiungi crea salva
  открыть показать закрыть отмена назад далее поиск изменить добавить создать сохранить 打开 查看 关闭 取消 返回 下一步 搜索 编辑 添加 新建 创建 保存 開く 表示 閉じる キャンセル 戻る 次へ 検索 編集 追加 新規 作成 열기 보기 닫기 취소 뒤로 다음 검색 편집 추가 만들기 저장`;
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const pieces = (text: string) => plain(text).match(/[\p{L}\p{N}]+/gu) ?? [];
const quiet = new Set(plain(calm).split(/\s+/));
/** Languages written without spaces have to be searched, not split. */
const joined = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const foreign = abroad.flatMap(([list, verb]) =>
  plain(list)
    .split(" ")
    .map(word => ({ word: word.replace("*", ""), open: word.endsWith("*"), verb })),
);

/** What a label says it would do, when that is hard to take back. */
function danger(label: string, kind: ScreenItem["kind"]): string | undefined {
  // The rest is the name of a thing: "Open Refund policy".
  if (/^\W*(open|view|show|see)\b(?!.*(\band\b|&))/i.test(label)) return undefined;
  // "Save email" and "New post" start or keep something. Sending it is another button.
  const making = /^\W*(add|new|create|save|edit|copy|rename|preview|download|export)\b(?!.*(\b(and|then)\b|&))/i.test(
    label,
  );
  for (const [pattern, verb] of verbs) {
    if (!pattern.test(label) || (making && ["send", "pay", "approve"].includes(verb))) continue;
    // Opening a picker or a tab called "Roles" changes nothing. Choosing a role does.
    if (
      verb === "change access to" &&
      kind === "button" &&
      !/\b(revoke|grant|deactivate|disable|suspend|ban|block|make|remove|change|set)\b/i.test(label)
    )
      continue;
    return verb;
  }
  const text = plain(label),
    parts = pieces(label);
  return (
    phrases.find(([phrase]) => text.includes(plain(phrase)))?.[1] ??
    foreign.find(({ word, open }) =>
      joined.test(word) ? text.includes(word) : parts.some(part => (open ? part.startsWith(word) : part === word)),
    )?.verb
  );
}
/** Following a link only shows a page, unless the address itself does something. */
function linkDanger(name: string, path = ""): string | undefined {
  const verb = danger(name, "link");
  if (verb === "sign out of" || /(^|[/_-])(log|sign)-?_?(out|off)([/?#_-]|$)/i.test(path)) return "sign out of";
  if (
    (verb === "delete" && danger(name.trim().split(/\s+/)[0] ?? "", "link") === "delete") ||
    /[/=](delete|remove|destroy|unsubscribe)([/?&#]|$)/i.test(path)
  )
    return "delete";
}
const viewing = /\b(filters?|sort(ing)?|search|selection)\b/i;
/** "Clear filters" and "Sort by role", but not "Remove selection", which means the things that are selected. */
const calmView = /^\W*((filter|sort|search|find)\b|((clear|reset)\b.*|remove\b.*(filters?|sort(ing)?|search)\W*$))/i;
/** A saved search or a history is something you can lose. */
const keeping = /\b(saved|history)\b/i;
/** Fields such as "Email" or "Role" are only risky when acted on by a button or a choice. */
export function risk(
  item: Pick<ScreenItem, "name" | "kind" | "risky" | "where" | "path" | "view">,
): string | undefined {
  if (item.risky === false || item.kind === "field" || item.view) return undefined;
  if (item.kind === "link") return linkDanger(item.name, item.path) ?? (item.risky ? "run" : undefined);
  // "OK" means whatever the box around it says.
  if (/^\W*(ok|okay|yes|confirm|continue|proceed|done)\b/i.test(item.name) && item.where) {
    const verb = danger(item.where.replace(/^row ".*?"( \/ )?/, ""), "option");
    if (verb) return verb;
  }
  // Clearing a filter or a search only changes the view.
  if (viewing.test(item.name) && calmView.test(item.name) && !keeping.test(item.name)) return undefined;
  return danger(item.name, item.kind) ?? (item.risky ? "run" : undefined);
}
/** Whether we know a control is harmless. Anything else gets a question, unless the person asked for it by name. */
export function harmless(item: ScreenItem): boolean {
  if (risk(item)) return false;
  if (item.risky === false || item.view || item.opens || !["button", "option"].includes(item.kind)) return true;
  const parts = pieces(item.name);
  if (!parts.length) return false;
  if (
    parts.every(part => /^\p{N}+$/u.test(part)) ||
    quiet.has(parts[0]!) ||
    (viewing.test(item.name) && !keeping.test(item.name))
  )
    return true;
  return (
    /^apply( (filters?|changes?|dates?))?$|\b(dark|light|system) (theme|mode)\b/i.test(item.name.trim()) ||
    (joined.test(item.name) && [...quiet].some(word => joined.test(word) && plain(item.name).includes(word)))
  );
}
/** "Duplicate this project" is a yes to a button called Duplicate. Only the person's own words count. */
export function named(label: string, said: string): boolean {
  const heard = new Set(words(said)),
    wanted = words(label);
  if (!wanted.length) return false;
  const hits = wanted.filter(word => heard.has(word)).length;
  return hits / wanted.length >= 0.6 || (hits >= 2 && heard.has(wanted[0]));
}
const contact = /[\w.+-]+@[\w-]+\.[\w.-]+|\b(?:https?:\/\/|www\.)\S+|\+?\d[\d\s().-]{7,}\d/gi;
/** An email, link, number or key the person never said may have come from text planted on the page. */
export function unfamiliar(value: string, said: string): string | undefined {
  const plain = said.toLowerCase().replace(/\s+/g, "");
  return [...(value.match(contact) ?? []), ...personal(value)].find(
    found => !plain.includes(found.toLowerCase().replace(/\s+/g, "")),
  );
}
export interface Concern {
  verb: string;
  reason: string;
  unsure?: boolean;
}
/** `flagged` is the model's opinion. It can add a question, never take one away. */
export function concern(
  action: Action,
  item: ScreenItem | undefined,
  said: string,
  flagged = false,
): Concern | undefined {
  if (action.operation === "fill" || action.operation === "choose") {
    const found = unfamiliar(action.value, said);
    if (found) return { verb: "enter", reason: `You didn't mention “${found}”.` };
  }
  if (action.operation === "open") item = { id: "", kind: "link", name: "", path: action.target };
  if (!item || !["open", "click", "choose", "action", "press"].includes(action.operation)) return undefined;
  // Enter in a field presses the form's button. In a chat box it sends.
  if (action.operation === "press" && item.kind === "field") {
    if (action.value !== "Enter") return undefined;
    item = { ...item, kind: "button", name: item.submits || item.name };
  }
  // Picking "Delete" from a menu is as final as pressing a Delete button.
  const verb = risk(item) ?? (action.operation === "choose" ? risk({ kind: "option", name: action.value }) : undefined);
  if (verb)
    return { verb, reason: verb === "delete" ? "This may not be reversible." : "This affects more than this page." };
  // What's in a menu isn't known until it's open, so go by the name of the thing picked.
  if (action.operation === "choose" && item.kind === "button" && item.opens && !item.view)
    item = { id: "", kind: "option", name: action.value };
  if (harmless(item)) return undefined;
  if (flagged) return { verb: "run", reason: "This may be hard to undo." };
  return named(item.name, said) || (action.operation === "choose" && named(action.value, said))
    ? undefined
    : { verb: "run", reason: "I can't tell what that will change.", unsure: true };
}
/** Pressing these twice could create or send something twice. */
export const commits = (name: string) =>
  /\b(save|create|add|submit|send|invite|pay|buy|order|delete|remove|confirm|publish|post|book|register)\b/i.test(name);
