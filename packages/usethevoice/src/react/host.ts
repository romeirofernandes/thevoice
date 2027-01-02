import { z } from "zod";
import type { Action, Host, Outcome, RegisteredAction, Screen, ScreenItem, ScreenText } from "../core/types.js";
import { clip, noMatch, tidy } from "../core/text.js";

export interface BrowserHostOptions {
  /** Client-side navigation. Without it, history navigation is used, which React Router and most routers follow. */
  navigate?: (path: string) => void | Promise<void>;
  actions?: RegisteredAction[];
  /** CSS selector for parts the assistant must never read or touch. */
  exclude?: string;
  /** Send what is typed in fields to the AI. Off by default: it only learns "filled" or "empty". */
  includeValues?: boolean;
  root?: () => HTMLElement;
}
const sections =
  "div,p,ul,ol,dl,table,section,article,main,aside,nav,header,footer,form,fieldset,h1,h2,h3,h4,h5,h6,blockquote,pre";
const secret =
  'input[type=password],input[type=hidden],input[type=file],[autocomplete^="cc-"],[autocomplete="one-time-code"],[autocomplete$="-password"]';
const secretName =
  /\b(card number|cvc|cvv|security code|password|passcode|one.time code|social security|ssn|iban|routing number|secret|private key)\b/i;
const controls =
  'a[href],button,input,textarea,select,summary,[contenteditable="true"],[contenteditable=""],[role=button],[role=link],[role=checkbox],[role=switch],[role=radio],[role=tab],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=option],[role=combobox],[role=textbox],[role=treeitem]';
const places =
  "[role=dialog],[role=alertdialog],dialog[open],[role=menu],[role=listbox],tr,[role=row],li,[role=listitem],article,fieldset,form,[role=tabpanel],nav,aside,section,[role=region]";
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function browserHost(options: BrowserHostOptions = {}): Host {
  const ids = new WeakMap<Element, string>();
  const nodes = new Map<string, HTMLElement>();
  let serial = 0;
  const root = () => options.root?.() ?? document.body;
  const identify = (element: Element, prefix = "e") => {
    let id = ids.get(element);
    if (!id) ids.set(element, (id = `${prefix}${++serial}`));
    return id;
  };
  // Routers read page titles out to screen readers. That's noise here.
  const announcers = "#svelte-announcer,next-route-announcer,.nuxt-route-announcer";
  const privately = (element: Element) =>
    !!element.closest(
      `[data-voice-private],[data-usethevoice],${announcers}${options.exclude ? "," + options.exclude : ""}`,
    );
  const visible = (element: Element) => {
    if (element.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
    if (!element.getClientRects().length) return false;
    const style = getComputedStyle(element);
    // Row actions often stay invisible until hover but can still be pressed.
    return (
      style.visibility !== "hidden" &&
      (style.opacity !== "0" || (element.matches("a,button") && style.pointerEvents !== "none"))
    );
  };
  /** "In 2 months" is no answer to "which day?". The page often carries the real date next to it. */
  const exactly = (time: HTMLTimeElement) => {
    const [, year, month, day] = /^(\d{4})-(\d\d)-(\d\d)(?![\d-])/.exec(time.dateTime.trim()) ?? [];
    if (!year) return "";
    // With a time in it, the day depends on where you are. Without one, it's the day it says.
    const date = time.dateTime.includes(":") ? new Date(time.dateTime) : new Date(+year, +month - 1, +day);
    const text = time.textContent ?? "";
    if (Number.isNaN(date.getTime()) || new RegExp(`(?<!\\d)0?${date.getDate()}(?!\\d)`).test(text)) return "";
    return ` (${date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })})`;
  };
  const plain = (element: Element): string => {
    const parts: string[] = [];
    const walk = (node: Node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        parts.push(node.textContent ?? "");
        return;
      }
      if (
        !(node instanceof Element) ||
        node.matches(
          `script,style,noscript,svg,textarea,select,[data-voice-private],[data-usethevoice],${announcers}${options.exclude ? "," + options.exclude : ""}`,
        )
      )
        return;
      // What nobody can see isn't part of a name. The element itself may be a hidden label something points to.
      if (
        node !== element &&
        (node.matches('[aria-hidden="true"],[inert]') || getComputedStyle(node).display === "none")
      )
        return;
      node.childNodes.forEach(walk);
      if (node instanceof HTMLTimeElement) parts.push(exactly(node));
      parts.push(" ");
    };
    walk(element);
    return tidy(parts.join(""));
  };
  const byIds = (value: string | null) =>
    tidy(
      (value ?? "")
        .split(/\s+/)
        .map(id => id && document.getElementById(id))
        .filter((node): node is HTMLElement => !!node && !privately(node))
        .map(plain)
        .join(" "),
    );
  /** "Hot Hot" is a badge and its label. Say it once. */
  const once = (text: string) => {
    const half = text.slice(0, (text.length - 1) / 2);
    return text.length > 4 && text === `${half} ${half}` ? half : text;
  };
  const label = (element: HTMLElement): string => {
    const field = element as HTMLInputElement;
    const labels = field.labels
      ? [...field.labels]
          .filter(node => !privately(node))
          .map(plain)
          .join(" ")
      : "";
    const button =
      element instanceof HTMLInputElement && ["submit", "button", "reset"].includes(element.type) ? element.value : "";
    const isField = element.matches("input,textarea,select,[role=combobox],[role=textbox],[contenteditable]");
    // An unlabelled field is usually described by the text just before it.
    const before = isField ? plainBefore(element) : "";
    return clip(
      once(
        tidy(
          byIds(element.getAttribute("aria-labelledby")) ||
            element.getAttribute("aria-label") ||
            labels ||
            button ||
            (isField ? "" : plain(element)) ||
            element.getAttribute("title") ||
            element.querySelector("img[alt]")?.getAttribute("alt") ||
            before ||
            element.getAttribute("placeholder") ||
            (element.matches("[role=combobox]") ? plain(element) : "") ||
            iconName(element) ||
            element.getAttribute("name") ||
            "",
        ),
      ),
      120,
    );
  };
  const plainBefore = (element: Element) => {
    const wrapper = element.closest("[class*=field],[class*=control],[class*=form-item],[data-slot=form-item],div");
    const all = [...(wrapper?.querySelectorAll("label,legend") ?? [])];
    const node =
      all.filter(other => other.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1) ??
      (all.length === 1 ? all[0] : undefined);
    return node && !privately(node) ? plain(node) : "";
  };
  /** Icon-only buttons often carry their meaning in the icon's class, such as "lucide-trash-2". */
  const iconName = (element: Element) =>
    (element.querySelector("svg")?.getAttribute("class") ?? "")
      .match(/(?:lucide|icon|tabler-icon)-([a-z]+(?:-[a-z]+)*)/)?.[1]
      ?.replace(/-/g, " ") ?? "";
  /** A cookie banner calls itself a dialog, but the page behind it still works. */
  const banner = (node: Element) =>
    !node.matches("dialog:modal,[aria-modal=true]") &&
    (node.getAttribute("aria-modal") === "false" ||
      /cookie|consent|gdpr/i.test(`${node.id} ${node.getAttribute("class")} ${node.getAttribute("aria-label")}`));
  const openDialog = () =>
    [...root().querySelectorAll<HTMLElement>("dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]")]
      .filter(node => visible(node) && !privately(node) && !banner(node))
      .at(-1);
  const heading = (element: Element) => {
    const node = [...element.querySelectorAll("h1,h2,h3,h4,legend,[role=heading],caption")].find(visible);
    return (
      byIds(element.getAttribute("aria-labelledby")) || element.getAttribute("aria-label") || (node ? plain(node) : "")
    );
  };
  let headings = new Map<Element, string>();
  let titles = new Map<Element, HTMLElement[]>();
  /** The title a control sits under: the container's own name, or the last heading before it. */
  const headingOf = (node: Element, element: Element) => {
    let name = headings.get(node);
    if (name === undefined)
      headings.set(
        node,
        (name = clip(byIds(node.getAttribute("aria-labelledby")) || node.getAttribute("aria-label") || "", 60)),
      );
    if (name) return name;
    let inside = titles.get(node);
    if (!inside)
      titles.set(
        node,
        (inside = [...node.querySelectorAll<HTMLElement>("h1,h2,h3,h4,legend,[role=heading],caption")].filter(visible)),
      );
    const before = inside
      .filter(title => title.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_FOLLOWING)
      .at(-1);
    return before ? clip(plain(before), 60) : "";
  };
  /** Many apps build rows and cards from plain divs. Siblings that look alike give them away. */
  const isRow = (node: HTMLElement) => {
    if (node.matches("tr,[role=row],li,[role=listitem],article")) return true;
    const parent = node.parentElement;
    if (!parent || node.matches(places) || !node.className || typeof node.className !== "string") return false;
    let alike = 0;
    for (const other of parent.children)
      if (other.tagName === node.tagName && other.className === node.className && ++alike > 1) return true;
    return false;
  };
  /** Where a control sits: its row or card, then the section around it. */
  const place = (element: HTMLElement, own: string): string | undefined => {
    let row = "",
      section = "";
    for (
      let node = element.parentElement, depth = 0;
      node && node !== document.body && depth < 14;
      node = node.parentElement, depth++
    ) {
      if (
        !row &&
        !section &&
        isRow(node) &&
        (node.matches("tr,[role=row]") || !element.matches("input,textarea,select,[role=combobox]"))
      ) {
        const text = plain(node);
        // The same name for every control in the row, so the model reads it once.
        if (text.length < 500 && text.replace(own, "").trim().length > 1) row = clip(text, 80);
      }
      const dialog = node.matches("[role=dialog],[role=alertdialog],dialog");
      if (!section && !(row && node.contains(element) && isRow(node)))
        section = headingOf(node, element) || (node.matches("nav") ? "Navigation" : dialog ? "Dialog" : "");
      if (dialog) {
        section = headingOf(node, element) || "Dialog";
        break;
      }
      if (section && !openDialogNow) break;
    }
    return [row && `row "${row}"`, section !== own && section].filter(Boolean).join(" / ") || undefined;
  };
  let openDialogNow = false;

  /** Some routers keep the page after a "#/". */
  const hashed = () => location.hash.startsWith("#/") || !!document.querySelector('a[href^="#/"]');
  const pathOf = (url: URL | Location) =>
    url.hash.startsWith("#/") ? url.hash.slice(1) : url.pathname + url.search + url.hash;

  /** What the page says about its theme, or else how bright its background is. */
  const isDark = () => {
    for (const node of [document.documentElement, document.body]) {
      const said = [node.dataset.theme, node.dataset.mode, node.dataset.colorScheme, ...node.classList].join(" ");
      const [, theme] = /(?:^|\s)(?:theme-|mode-|is-)?(dark|light)(?:-theme|-mode)?(?=$|\s)/i.exec(said) ?? [];
      if (theme) return theme.toLowerCase() === "dark";
    }
    for (const node of [document.body, document.documentElement]) {
      const [r, g, b, a = 1] = (getComputedStyle(node).backgroundColor.match(/^rgba?\((.*)\)/)?.[1] ?? "")
        .split(/[\s,/]+/)
        .map(Number);
      if (b !== undefined && a > 0.5) return 0.3 * r + 0.59 * g + 0.11 * b < 110;
    }
    return getComputedStyle(document.documentElement).colorScheme === "dark";
  };
  const read = (): Screen => {
    nodes.clear();
    headings = new Map();
    titles = new Map();
    const items: ScreenItem[] = [];
    const dialog = openDialog();
    openDialogNow = !!dialog;
    // Menus and select lists are often drawn outside the dialog that opened them.
    const layers = dialog
      ? [
          dialog,
          ...root().querySelectorAll<HTMLElement>("[role=menu],[role=listbox],[data-radix-popper-content-wrapper]"),
        ]
      : [root()];
    const seen = new Set<Element>();
    for (const layer of layers)
      for (const element of layer.querySelectorAll<HTMLElement>(controls)) {
        if (seen.has(element) || items.length >= 400) continue;
        seen.add(element);
        if (privately(element) || element.matches(secret)) continue;
        const input = element instanceof HTMLInputElement ? element : undefined;
        const boxed = input && ["checkbox", "radio"].includes(input.type);
        // Styled checkboxes hide the real input and show its label instead.
        if (!visible(element) && !(boxed && [...(input.labels ?? [])].some(visible))) continue;
        const name = label(element);
        if (!name || secretName.test(name) || /^skip to\b/i.test(name)) continue;
        const role = element.getAttribute("role") ?? "";
        const disabled = element.matches(":disabled") || element.getAttribute("aria-disabled") === "true" || undefined;
        const base = {
          id: identify(element),
          name,
          where: place(element, name),
          disabled,
          ...(role === "tab" || role === "combobox" || element.closest("[role=gridcell]") ? { view: true } : {}),
          ...(role === "option" ||
          element.matches("summary,[aria-expanded],[aria-haspopup]:not([aria-haspopup=false])") ||
          element.closest("nav,[role=navigation],th,[role=columnheader]")
            ? { opens: true }
            : {}),
        };
        let item: ScreenItem;
        if (boxed || ["checkbox", "switch", "radio", "menuitemcheckbox", "menuitemradio"].includes(role)) {
          const on = input
            ? input.checked
            : element.getAttribute("aria-checked") === "true" || element.dataset.state === "checked";
          item = { ...base, kind: "toggle", state: on ? "on" : "off" };
        } else if (element instanceof HTMLSelectElement) {
          item = {
            ...base,
            kind: "choice",
            value: element.selectedOptions[0]?.text,
            options: [...element.options]
              .filter(option => !option.disabled)
              .map(option => tidy(option.text))
              .slice(0, 40),
          };
        } else if (
          (input && !["submit", "button", "reset", "image"].includes(input.type)) ||
          element instanceof HTMLTextAreaElement ||
          element.isContentEditable ||
          role === "textbox"
        ) {
          if (input?.readOnly || (element as HTMLTextAreaElement).readOnly) continue;
          const current = input?.value ?? (element as HTMLTextAreaElement).value ?? plain(element);
          const sends = (element as HTMLInputElement).form?.querySelector<HTMLElement>(
            "button:not([type=button]):not([type=reset]),input[type=submit]",
          );
          item = {
            ...base,
            kind: "field",
            ...(sends && !privately(sends) ? { submits: label(sends) } : {}),
            ...(options.includeValues ? { value: current } : { state: current ? "filled" : "empty" }),
            description: input && !["text", "search"].includes(input.type) ? input.type : undefined,
          };
        } else if (role === "option" || role === "menuitem") item = { ...base, kind: "option" };
        // A link to nowhere is a button in disguise.
        else if (element instanceof HTMLAnchorElement && element.getAttribute("href") !== "#") {
          const url = new URL(element.href, location.href);
          if (!["http:", "https:"].includes(url.protocol)) continue;
          item = {
            ...base,
            kind: "link",
            path: url.origin === location.origin ? pathOf(url) : url.href,
            description: url.origin === location.origin ? undefined : "leaves this site",
          };
        } else {
          const expanded = element.getAttribute("aria-expanded");
          const selected =
            element.getAttribute("aria-selected") === "true" || element.getAttribute("aria-pressed") === "true";
          const shown = role === "combobox" ? plain(element) : "";
          item = {
            ...base,
            kind: "button",
            state: selected ? "selected" : expanded ? (expanded === "true" ? "open" : "closed") : undefined,
            value: shown && shown !== name ? clip(shown, 60) : undefined,
            description: role === "combobox" ? "opens a list" : role === "tab" ? "tab" : undefined,
          };
        }
        nodes.set(item.id, element);
        items.push(item);
      }
    // An avatar and a name often link to the same place. One is enough.
    const twins = new Map<string, ScreenItem>();
    for (const item of [...items]) {
      if (item.kind !== "link") continue;
      const key = `${item.path}|${item.where}`,
        twin = twins.get(key);
      if (!twin) {
        twins.set(key, item);
        continue;
      }
      const worse =
        item.name.length < 4 || (twin.name.length >= 4 && twin.name.length <= item.name.length) ? item : twin;
      if (worse === twin) twins.set(key, item);
      items.splice(items.indexOf(worse), 1);
    }
    for (const action of dialog ? [] : (options.actions ?? [])) {
      let fields = "";
      try {
        fields = Object.keys((z.toJSONSchema(action.input) as { properties?: object }).properties ?? {}).join(", ");
      } catch {
        /* The schema still validates when it runs. */
      }
      items.push({
        id: `a:${action.id}`,
        kind: "action",
        name: action.name,
        risky: action.risky,
        description: [action.description, fields && `value is JSON with ${fields}`].filter(Boolean).join(". "),
      });
    }
    return {
      route: pathOf(location),
      title: document.title,
      description:
        document.querySelector('meta[name="description"],meta[property="og:description"]')?.getAttribute("content") ??
        undefined,
      dialog: dialog ? clip(heading(dialog) || "Dialog", 60) : undefined,
      dark: isDark(),
      items,
      texts: readTexts(dialog ?? root()),
      alerts: readAlerts(),
    };
  };
  /** Only the words written straight into an element, not those of the elements in it. */
  const words = (element: Element) =>
    tidy([...element.childNodes].map(node => (node instanceof Text ? node.data : "")).join(" "));
  const readTexts = (area: HTMLElement): ScreenText[] => {
    const texts: ScreenText[] = [];
    const seen = new Set<Element>(),
      own = new Set<Element>(),
      said = new Set<string>();
    let title = "",
      size = 0;
    const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
    while (walker.nextNode() && texts.length < 200 && size < 30_000) {
      const node = walker.currentNode;
      if (!/[\p{L}\p{N}]/u.test(node.textContent ?? "")) continue;
      // The block this text belongs to, or the whole row or card when it is one.
      let block = node.parentElement,
        inline: HTMLElement | undefined;
      while (
        block &&
        /^(SPAN|A|B|I|STRONG|EM|SMALL|CODE|TIME|MARK|SUP|SUB|LABEL|U|S|ABBR)$/.test(block.tagName) &&
        block !== area
      ) {
        inline = block;
        block = block.parentElement;
      }
      if (!block || seen.has(block)) continue;
      let row: HTMLElement | null = block;
      for (let depth = 0; row && row !== area && depth < 7 && !isRow(row); depth++) row = row.parentElement;
      const card = row && row !== area && isRow(row) && plain(row).length < 420 ? row : undefined;
      // A stray link or word next to whole sections of the page. Taking the block would take all of those with it.
      const loose = !card && plain(block).length > 240 && !!block.querySelector(sections);
      const element = card ?? (loose ? (inline ?? block) : block);
      const bare = loose && !inline;
      if (bare ? own.has(block) : seen.has(element)) continue;
      if (bare) own.add(block);
      else seen.add(element);
      if (!loose) seen.add(block);
      if (
        privately(element) ||
        element.closest("nav,script,style,noscript,textarea,select") ||
        (element.closest("button") && !card) ||
        !visible(element)
      )
        continue;
      const heading = element.matches("h1,h2,h3,h4,[role=heading]");
      const text = clip(bare ? words(block) : plain(element), 700);
      if (heading) title = clip(text, 90);
      if (text.length < 2 || said.has(text)) continue;
      said.add(text);
      const id = identify(element, "t");
      nodes.set(id, element as HTMLElement);
      texts.push({
        id,
        text,
        heading: title && title !== text ? title : undefined,
        ...(heading ? { title: true } : {}),
      });
      size += text.length;
    }
    return texts;
  };
  const readAlerts = () => [
    ...new Set(
      [
        ...root().querySelectorAll<HTMLElement>(
          "[role=alert],[role=status],[aria-live=polite],[aria-live=assertive],[data-sonner-toast],[aria-invalid=true]",
        ),
      ]
        .filter(element => !privately(element) && visible(element))
        .map(element =>
          element.getAttribute("aria-invalid")
            ? byIds(element.getAttribute("aria-describedby")) &&
              `${label(element)}: ${byIds(element.getAttribute("aria-describedby"))}`
            : plain(element),
        )
        .filter(text => text && text.length < 300),
    ),
  ];

  /** Requests that finished with an error since the action began. */
  const watchRequests = () => {
    const failed: number[] = [];
    if (typeof PerformanceObserver === "undefined") return { failed, stop() {} };
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries() as (PerformanceResourceTiming & { responseStatus?: number })[])
        if (
          ["fetch", "xmlhttprequest"].includes(entry.initiatorType) &&
          (entry.responseStatus ?? 0) >= 400 &&
          !entry.name.includes("/api/voice")
        )
          failed.push(entry.responseStatus!);
    });
    try {
      observer.observe({ type: "resource" });
    } catch {
      /* Older browsers fall back to what the page shows. */
    }
    return { failed, stop: () => observer.disconnect() };
  };
  /** Wait until the page stops changing, longer while it says it is loading. */
  const settle = async (signal: AbortSignal, target?: Element, atLeast = 240) => {
    const started = performance.now(),
      from = pathOf(location);
    let last = started;
    const observer = new MutationObserver(records => {
      if (
        records.some(
          record =>
            !(record.target instanceof Element ? record.target : record.target.parentElement)?.closest(
              "[data-usethevoice]",
            ),
        )
      )
        last = performance.now();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
      attributeFilter: [
        "class",
        "hidden",
        "disabled",
        "aria-expanded",
        "aria-checked",
        "aria-selected",
        "aria-busy",
        "data-state",
        "open",
        "value",
      ],
    });
    try {
      while (true) {
        signal.throwIfAborted();
        await pause(60);
        const now = performance.now();
        const loading =
          !!root().querySelector(
            "[aria-busy=true],[role=progressbar]:not([aria-valuenow]),[data-slot=skeleton],[class*=skeleton i],.animate-pulse,.animate-spin",
          ) ||
          (target?.isConnected &&
            ((target as HTMLButtonElement).disabled ||
              /\b(saving|loading|creating|sending)\b/i.test(target.textContent ?? "")));
        if (now - started > (loading ? 8000 : 3500)) return;
        // A new screen usually draws its frame first and its data a moment later.
        const moved = pathOf(location) !== from || !target;
        if (!loading && now - started > (moved ? 700 : atLeast) && now - last > (moved ? 420 : 260)) return;
      }
    } finally {
      observer.disconnect();
    }
  };
  const summarise = (before: Screen, after: Screen, failed: number[]): Outcome => {
    const notes: string[] = [];
    const key = (item: ScreenItem) => `${item.kind}|${item.name}|${item.where ?? ""}`;
    if (before.route !== after.route) notes.push(`Now at ${after.route}`);
    if (before.dialog !== after.dialog)
      notes.push(after.dialog ? `Dialog "${after.dialog}" opened` : `Dialog "${before.dialog}" closed`);
    const old = new Set(before.items.map(key)),
      now = new Set(after.items.map(key));
    const appeared = after.items.filter(item => !old.has(key(item))),
      gone = before.items.filter(item => !now.has(key(item)));
    if (before.route === after.route) {
      if (appeared.length)
        notes.push(`Appeared: ${clip([...new Set(appeared.map(item => item.name))].slice(0, 6).join(", "), 120)}`);
      if (gone.length && !appeared.length)
        notes.push(`Gone: ${clip([...new Set(gone.map(item => item.name))].slice(0, 4).join(", "), 80)}`);
    }
    if (before.dark !== after.dark) notes.push(`The page is ${after.dark ? "dark" : "light"} now`);
    const states = new Map(before.items.map(item => [item.id, `${item.state}|${item.value}`]));
    const changed = after.items.filter(
      item => states.has(item.id) && states.get(item.id) !== `${item.state}|${item.value}`,
    );
    if (changed.length) notes.push(`${changed[0].name} is now ${changed[0].state ?? `"${changed[0].value}"`}`);
    const oldTexts = new Set(before.texts.map(text => text.text));
    const added = after.texts.filter(text => !oldTexts.has(text.text));
    if (!notes.length && added.length) notes.push(`New text: ${clip(added[0].text, 100)}`);
    const alerts = after.alerts.filter(alert => !before.alerts.includes(alert));
    if (alerts.length) notes.push(`Message: ${clip(alerts.join(" | "), 160)}`);
    const wrong = alerts.some(alert =>
      /\b(error|failed|invalid|required|must|cannot|can't|unable|denied|wrong|not found)\b/i.test(alert),
    );
    const refused = failed.length > 0 && !(before.route !== after.route) && before.dialog === after.dialog;
    if (refused) notes.push(`The app's server answered with an error (${failed[0]})`);
    const moved = notes.length > 0;
    return {
      ok: !(wrong || refused),
      changed: moved,
      evidence: moved ? notes.join(". ") : "Nothing visible changed",
      alerts,
    };
  };

  const press = (element: HTMLElement) => {
    // Menus and selects in Radix, Base UI and others open on pointerdown, not click.
    const box = element.getBoundingClientRect();
    const at = {
      bubbles: true,
      cancelable: true,
      composed: true,
      button: 0,
      clientX: box.x + box.width / 2,
      clientY: box.y + box.height / 2,
      view: window,
    };
    const pointer = { ...at, pointerId: 1, pointerType: "mouse", isPrimary: true };
    const fire = (type: string, init: object) =>
      element.dispatchEvent(
        type.startsWith("pointer") && typeof PointerEvent !== "undefined"
          ? new PointerEvent(type, init)
          : new MouseEvent(type, init),
      );
    fire("pointerover", pointer);
    fire("pointermove", pointer);
    fire("mousemove", at);
    fire("pointerdown", { ...pointer, buttons: 1 });
    if (fire("mousedown", { ...at, buttons: 1 })) element.focus?.({ preventScroll: true });
    fire("pointerup", pointer);
    fire("mouseup", at);
    if (element.isConnected) element.click();
  };
  const type = (element: HTMLElement, value: string) => {
    element.focus({ preventScroll: true });
    if (element.isContentEditable) {
      getSelection()?.selectAllChildren(element);
      document.execCommand("insertText", false, value);
      return plain(element).includes(tidy(value));
    }
    const field = element as HTMLInputElement | HTMLTextAreaElement;
    let next = value;
    if (field instanceof HTMLInputElement && field.type === "date" && !/^\d{4}-\d\d-\d\d$/.test(value)) {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) throw new Error("Use a date like 2026-05-31.");
      next = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    }
    // React ignores a plain assignment, so go through the element's own setter.
    Object.getOwnPropertyDescriptor(
      field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
      "value",
    )!.set!.call(field, next);
    field.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: next }));
    // Some search boxes only listen for a key coming back up.
    field.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: next.at(-1) ?? "Backspace" }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
    return field.value === next || (field.value.replace(/\D/g, "") === next.replace(/\D/g, "") && /\d/.test(next));
  };
  const go = async (path: string, signal: AbortSignal) => {
    const url = new URL(path, location.href);
    if (url.origin !== location.origin) throw new Error("That leaves this site.");
    const target = url.pathname + url.search + url.hash;
    if (hashed() && !options.navigate) location.hash = target;
    else if (options.navigate) await options.navigate(target);
    else {
      history.pushState({ idx: ((history.state as { idx?: number } | null)?.idx ?? 0) + 1 }, "", target);
      dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    }
    await settle(signal);
  };
  const scroller = () => {
    const area = openDialog() ?? root();
    const can = (node: HTMLElement) =>
      node.scrollHeight > node.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(node).overflowY);
    const middle = document
      .elementsFromPoint?.(innerWidth / 2, innerHeight / 2)
      .find((node): node is HTMLElement => node instanceof HTMLElement && !privately(node));
    for (
      let node: HTMLElement | null | undefined = middle;
      node && node !== document.body && node !== document.documentElement;
      node = node.parentElement
    )
      if (area.contains(node) && can(node)) return node;
    return (document.scrollingElement ?? document.documentElement) as HTMLElement;
  };

  const act = async (action: Action, signal: AbortSignal): Promise<Outcome> => {
    signal.throwIfAborted();
    if (action.operation === "action") {
      const registered = options.actions?.find(item => `a:${item.id}` === action.target);
      if (!registered) throw new Error("That action isn't available.");
      const input = registered.input.parse(action.value ? JSON.parse(action.value) : {});
      const result = await registered.run(input, signal);
      return { ok: true, changed: true, evidence: result || "Done" };
    }
    const calm = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (action.operation === "scroll" && !["", "page"].includes(action.target)) {
      const place = nodes.get(action.target);
      if (!place?.isConnected) throw new Error("That part of the page is no longer there.");
      // Leave some air above it, and room for a header that stays put. A page that set its own keeps it.
      const margin = place.style.scrollMarginTop,
        own = parseFloat(getComputedStyle(place).scrollMarginTop) > 0;
      if (!own) place.style.scrollMarginTop = "88px";
      const shown = () => {
        const { top } = place.getBoundingClientRect();
        return top > -2 && top < innerHeight * 0.75;
      };
      try {
        place.scrollIntoView({ block: "start", behavior: calm ? "instant" : "smooth" });
        // A slow device may start late, and a long way takes longer. Past that, just go there.
        const started = performance.now();
        for (let last = NaN, still = 0; performance.now() - started < 1800 && !(shown() && still > 1);) {
          await pause(80);
          signal.throwIfAborted();
          const now = place.getBoundingClientRect().top;
          still = Math.abs(now - last) < 1 ? still + 1 : 0;
          last = now;
        }
        if (!shown()) {
          place.scrollIntoView({ block: "start", behavior: "instant" });
          await pause(60);
        }
      } finally {
        if (!own) place.style.scrollMarginTop = margin;
      }
      const { top, bottom } = place.getBoundingClientRect(),
        seen = bottom > 0 && top < innerHeight;
      return { ok: seen, changed: seen, evidence: seen ? "It's on screen now" : "It didn't come into view" };
    }
    if (action.operation === "scroll") {
      const area = scroller(),
        start = area.scrollTop,
        end = area.scrollHeight - area.clientHeight;
      const by =
        { up: start - area.clientHeight * 0.8, top: 0, bottom: end }[action.value as "up"] ??
        start + area.clientHeight * 0.8;
      const top = Math.max(0, Math.min(end, by));
      if (Math.abs(top - start) < 2)
        return {
          ok: false,
          changed: false,
          evidence: "The page doesn't go any further that way. What's listed is all there is here",
        };
      area.scrollTo({ top, behavior: calm ? "instant" : "smooth" });
      await pause(450);
      return { ok: true, changed: true, evidence: `Scrolled ${action.value || "down"}` };
    }
    const before = read();
    const requests = watchRequests();
    try {
      if (action.operation === "open") {
        await go(action.target, signal);
        const after = read();
        return after.route === before.route && action.target !== before.route
          ? { ok: false, changed: false, evidence: "That screen didn't open" }
          : summarise(before, after, requests.failed);
      }
      if (action.operation === "press" && action.value === "Back") {
        history.back();
        await settle(signal);
        return summarise(before, read(), requests.failed);
      }
      const focused =
        document.activeElement instanceof HTMLElement &&
        !privately(document.activeElement) &&
        !document.activeElement.matches(secret)
          ? document.activeElement
          : document.body;
      const element = nodes.get(action.target) ?? (action.operation === "press" ? focused : undefined);
      if (!element?.isConnected) throw new Error("That control is no longer there.");
      element.scrollIntoView?.({ block: "center", behavior: "instant" });
      window.dispatchEvent(new CustomEvent("usethevoice:act", { detail: { element, operation: action.operation } }));
      if (action.operation === "fill") {
        const kept = type(element, action.value);
        // Search boxes usually wait for you to stop typing, then ask the server.
        const searching =
          element.matches("[type=search],[role=searchbox],[role=combobox],[cmdk-input]") ||
          /\b(search|filter|find)\b/i.test(label(element));
        await settle(signal, element, searching ? 1100 : undefined);
        const screen = read(),
          after = summarise(before, screen, requests.failed);
        const wanted = action.value.toLowerCase();
        // A row's own button repeats its name, so the same words count once.
        const matches = searching
          ? [
              ...new Set(
                [
                  ...screen.items
                    .filter(item => item.id !== action.target && item.kind !== "toggle")
                    .map(item => item.name),
                  ...screen.texts.map(text => text.text),
                ].filter(text => text.toLowerCase().includes(wanted)),
              ),
            ].filter((text, i, all) => !all.some((other, j) => j < i && (other.includes(text) || text.includes(other))))
          : [];
        const appeared = searching
          ? matches.length > 1
            ? `. ${matches.length} on the list match: ${matches
                .slice(0, 3)
                .map(text => `"${clip(text, 45)}"`)
                .join(", ")}`
            : matches.length
              ? `. The list now shows "${clip(matches[0], 80)}"`
              : `. ${noMatch}`
          : after.evidence.startsWith("Nothing")
            ? ""
            : `. ${after.evidence}`;
        return {
          ok: kept && after.ok,
          changed: kept,
          evidence: kept ? `Typed it${appeared}` : "The field changed or refused the text",
        };
      }
      if (action.operation === "choose" && element instanceof HTMLSelectElement) {
        const wanted = tidy(action.value).toLowerCase();
        const open = [...element.options].filter(item => !item.matches(":disabled"));
        const option =
          open.find(item => tidy(item.text).toLowerCase() === wanted) ??
          open.find(item => tidy(item.text).toLowerCase().includes(wanted) && wanted);
        if (!option)
          throw new Error(
            `No option called "${action.value}". Options: ${clip(open.map(item => item.text).join(", "), 120)}`,
          );
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(element, option.value);
        element.dispatchEvent(new Event("input", { bubbles: true }));
        element.dispatchEvent(new Event("change", { bubbles: true }));
        await settle(signal, element);
        const after = summarise(before, read(), requests.failed);
        return { ...after, changed: true, evidence: `Chose ${tidy(option.text)}. ${after.evidence}` };
      }
      if (action.operation === "choose") {
        // A list drawn by the app: open it if it's closed, then press the option itself.
        const wanted = tidy(action.value).toLowerCase();
        const inside = (area: ParentNode, kinds: string) =>
          [...area.querySelectorAll<HTMLElement>(kinds)].filter(
            node => !privately(node) && visible(node) && !!plain(node),
          );
        const kinds = "[role=option],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox]";
        const options = () => {
          // The list this control says it opens. Another list on the page may have an option with the same name.
          const list =
            document.getElementById(element.getAttribute("aria-controls") ?? element.getAttribute("aria-owns") ?? "") ??
            element.closest("[role=radiogroup],[role=listbox],[role=menu]");
          const own = list ? inside(list, `${kinds},[role=radio]`) : [];
          return own.length ? own : inside(document, kinds);
        };
        const pick = () => {
          const all = options(),
            name = (node: HTMLElement) => tidy(label(node) || plain(node)).toLowerCase();
          return wanted
            ? (all.find(node => name(node) === wanted) ?? all.find(node => name(node).includes(wanted)))
            : undefined;
        };
        let option = element.getAttribute("aria-expanded") === "true" ? pick() : undefined;
        if (!option) {
          press(element);
          await settle(signal, element);
          option = pick();
        }
        if (!option)
          return {
            ok: false,
            changed: true,
            evidence: `The list is open but has no "${clip(action.value, 40)}". Options: ${
              clip(
                options()
                  .map(node => plain(node))
                  .join(", "),
                120,
              ) || "none showing yet"
            }`,
          };
        press(option);
        await settle(signal, element);
        const after = summarise(before, read(), requests.failed);
        return {
          ...after,
          changed: true,
          evidence: `Chose ${clip(plain(option), 60) || action.value}. ${after.evidence}`,
        };
      }
      if (action.operation === "press") {
        element.focus?.();
        const key = { key: action.value, code: action.value, bubbles: true, cancelable: true };
        const free = element.dispatchEvent(new KeyboardEvent("keydown", key));
        const form = (element as HTMLInputElement).form;
        // In a big text box Enter starts a new line, unless the app does something else with it.
        if (free && action.value === "Enter" && form && element instanceof HTMLInputElement) form.requestSubmit();
        element.dispatchEvent(new KeyboardEvent("keyup", key));
      } else press(element);
      await settle(signal, element);
      return summarise(before, read(), requests.failed);
    } finally {
      requests.stop();
    }
  };
  return { read, act };
}
