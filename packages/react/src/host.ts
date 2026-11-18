import {
  z,
  type Capability,
  type HostAdapter,
  type Outcome,
  type Step,
} from "@thevoice/core";
export interface RegisteredAction {
  id: string;
  name: string;
  description?: string;
  input: z.ZodType;
  consequential?: boolean;
  available?: () => boolean;
  execute: (args: unknown, signal: AbortSignal) => Promise<Outcome> | Outcome;
}
export interface RouteCapability {
  id: string;
  name: string;
  path: string;
  description?: string;
}
export interface BrowserHostOptions {
  root?: () => HTMLElement | null;
  actions?: RegisteredAction[];
  routes?: RouteCapability[];
  navigate?: (path: string, signal: AbortSignal) => Promise<void> | void;
  route?: () => string;
  exclude?: string;
  includeValues?: boolean;
}
async function animate(
  duration: number,
  signal: AbortSignal,
  frame: (progress: number) => void,
) {
  signal.throwIfAborted();
  if (
    typeof matchMedia !== "function" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    frame(1);
    return;
  }
  window.dispatchEvent(new Event("thevoice:motion-start"));
  await new Promise<void>((resolve, reject) => {
    let id = 0;
    const start = performance.now();
    const cancel = () => {
      cancelAnimationFrame(id);
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", cancel, { once: true });
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      frame(1 - Math.pow(1 - p, 3));
      if (p < 1) id = requestAnimationFrame(tick);
      else {
        signal.removeEventListener("abort", cancel);
        resolve();
      }
    };
    id = requestAnimationFrame(tick);
  });
}
let pointerPosition = { x: 24, y: 24 };
async function indicateClick(el: HTMLElement, signal: AbortSignal) {
  if (
    typeof matchMedia !== "function" ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  const box = el.getBoundingClientRect();
  if (box.top < 0 || box.bottom > innerHeight) {
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    await animate(450, signal, () => {});
  }
  const rect = el.getBoundingClientRect(),
    from = { ...pointerPosition };
  const pointer = document.createElement("div");
  pointer.setAttribute("data-thevoice", "");
  pointer.setAttribute("aria-hidden", "true");
  pointer.textContent = "↖";
  pointer.style.cssText =
    "position:fixed;z-index:2147483647;pointer-events:none;color:#e6552c;font:32px system-ui;text-shadow:0 1px 3px #fff;left:0;top:0";
  document.body.append(pointer);
  try {
    await animate(500, signal, (p) => {
      pointerPosition = {
        x: from.x + (rect.left + rect.width / 2 - from.x) * p,
        y: from.y + (rect.top + rect.height / 2 - from.y) * p,
      };
      pointer.style.transform = `translate(${pointerPosition.x}px,${pointerPosition.y}px)`;
    });
    await animate(160, signal, (p) => {
      pointer.style.opacity = String(1 - p * 0.3);
    });
  } finally {
    pointer.remove();
  }
}
export function browserHost(options: BrowserHostOptions = {}): HostAdapter {
  const ids = new WeakMap<Element, string>();
  let serial = 0;
  const nodes = new Map<string, HTMLElement>();
  const blocked = (el: Element) =>
    !!el.closest(
      '[data-voice-private],[data-thevoice],input[type=password],input[type=hidden],[autocomplete="current-password"],[autocomplete="new-password"]',
    ) || !!(options.exclude && el.closest(options.exclude));
  const visible = (el: HTMLElement) =>
    !blocked(el) &&
    !el.closest('[hidden],[inert],[aria-hidden="true"]') &&
    el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility !== "hidden";
  const safeText = (el: Element) => {
    const clone = el.cloneNode(true) as Element;
    clone
      .querySelectorAll(
        "[data-voice-private],[data-thevoice],input[type=password],input[type=hidden]",
      )
      .forEach((n) => n.remove());
    if (options.exclude)
      clone.querySelectorAll(options.exclude).forEach((n) => n.remove());
    return clone.textContent || "";
  };
  const name = (el: HTMLElement) => {
    const labelled = el
      .getAttribute("aria-labelledby")
      ?.split(/\s+/)
      .map((id) => document.getElementById(id))
      .filter((n): n is HTMLElement => !!n && !blocked(n))
      .map((n) => safeText(n))
      .join(" ");
    const labels = (el as HTMLInputElement).labels;
    return (
      el.getAttribute("aria-label") ||
      labelled ||
      (labels &&
        [...labels]
          .filter((n) => !blocked(n))
          .map((l) => safeText(l))
          .join(" ")) ||
      el.getAttribute("placeholder") ||
      safeText(el) ||
      el.getAttribute("name") ||
      ""
    )
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 200);
  };
  const getRoute = () =>
    options.route?.() ??
    `${location.pathname}${location.search}${location.hash}`;
  const snapshot = () => {
    nodes.clear();
    const capabilities: Capability[] = [];
    const root = options.root ? options.root() : document.body;
    if (root)
      capabilities.push({
        id: "page:current",
        name: "Current page",
        kind: "page",
        description:
          "Scroll the page or find visible text in the integrated application.",
      });
    if (root)
      for (const el of root.querySelectorAll<HTMLElement>(
        'a[href],button,input,textarea,select,[role="button"],[data-voice-content]',
      )) {
        if (!visible(el)) continue;
        const label = name(el);
        if (!label) continue;
        let id = el.getAttribute("data-voice-id") || el.id || ids.get(el);
        if (!id) {
          id = `ui-${++serial}`;
          ids.set(el, id);
        }
        if (nodes.has(id)) continue;
        const disabled =
          (el as HTMLButtonElement).disabled ||
          el.getAttribute("aria-disabled") === "true";
        let cap: Capability;
        if (el instanceof HTMLAnchorElement) {
          const url = new URL(el.href, location.href);
          if (
            url.origin !== location.origin ||
            !["http:", "https:"].includes(url.protocol)
          )
            continue;
          cap = {
            id,
            name: label,
            kind: "route",
            description: `Navigate to ${url.pathname}${url.search}${url.hash}`,
            disabled,
          };
        } else if (el instanceof HTMLSelectElement)
          cap = {
            id,
            name: label,
            kind: "select",
            options: [...el.options].map((o) => o.value),
            value: options.includeValues === false ? undefined : el.value,
            disabled,
          };
        else if (
          el instanceof HTMLInputElement ||
          el instanceof HTMLTextAreaElement
        ) {
          if (
            el instanceof HTMLInputElement &&
            [
              "submit",
              "button",
              "reset",
              "file",
              "image",
              "checkbox",
              "radio",
            ].includes(el.type)
          )
            continue;
          if ((el as HTMLInputElement).readOnly) continue;
          cap = {
            id,
            name: label,
            kind: "field",
            value: options.includeValues === false ? undefined : el.value,
            disabled,
          };
        } else if (el.hasAttribute("data-voice-content"))
          cap = {
            id,
            name: label,
            kind: "content",
            value: safeText(el).slice(0, 1000),
          };
        else
          cap = {
            id,
            name: label,
            kind: "button",
            consequential: true,
            disabled,
          };
        nodes.set(id, el);
        capabilities.push(cap);
        if (capabilities.length >= 120) break;
      }
    if (root) for (const region of root.querySelectorAll<HTMLElement>('main,[role="main"],[role="dialog"],[role="region"],[data-voice-scroll]')) {
      if (!visible(region) || region.scrollHeight <= region.clientHeight || !/auto|scroll/.test(getComputedStyle(region).overflowY)) continue;
      const id = region.getAttribute("data-voice-id") || region.id || ids.get(region) || `ui-${++serial}`;
      ids.set(region, id);
      if (nodes.has(id)) continue;
      nodes.set(id, region);
      capabilities.push({ id, name: name(region).slice(0, 80) || "Scrollable content", kind: "content", description: "Scrollable region. Use scroll with this target to move this panel." });
    }
    for (const route of options.routes ?? [])
      if (!capabilities.some((c) => c.id === route.id))
        capabilities.push({
          id: route.id,
          name: route.name,
          kind: "route",
          description: route.description ?? `Navigate to ${route.path}`,
        });
    for (const action of options.actions ?? []) {
      let inputSchema: Record<string, unknown> = {};
      try {
        inputSchema = z.toJSONSchema(action.input) as Record<string, unknown>;
      } catch {
        /* Runtime validation remains authoritative for non-JSON schemas. */
      }
      capabilities.push({
        id: action.id,
        name: action.name,
        kind: "action",
        description: action.description,
        inputSchema,
        consequential: action.consequential !== false,
        disabled: action.available ? !action.available() : false,
      });
    }
    const route = getRoute();
    return {
      route,
      capabilities,
      revision: JSON.stringify({ route, capabilities }),
    };
  };
  return {
    snapshot,
    async execute(step: Step, signal) {
      signal.throwIfAborted();
      snapshot();
      const action = options.actions?.find((a) => a.id === step.target);
      if (step.operation === "action") {
        if (!action || (action.available && !action.available()))
          throw new Error("Action is no longer available.");
        const args = action.input.parse(step.args);
        signal.throwIfAborted();
        return action.execute(args, signal);
      }
      const el = nodes.get(step.target);
      if (step.operation === "find") {
        const text = z.string().trim().min(1).max(200).parse(step.args.text);
        const root = options.root ? options.root() : document.body;
        if (!root) throw new Error("The application is not available.");
        // Search only eligible text nodes, so private descendants cannot leak through a parent's text.
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const matches: Text[] = [];
        while (walker.nextNode()) {
          const node = walker.currentNode as Text;
          const parent = node.parentElement;
          if (
            parent &&
            visible(parent) &&
            !parent.closest(
              "script,style,noscript,template,input,textarea,select",
            ) &&
            node.textContent
              ?.toLocaleLowerCase()
              .includes(text.toLocaleLowerCase())
          )
            matches.push(node);
          if (matches.length === 50) break;
        }
        if (!matches.length)
          return {
            verified: true,
            evidence: `No visible match for “${text}”.`,
            data: { count: 0 },
          };
        const first = matches[0];
        first.parentElement?.scrollIntoView({
          block: "center",
          behavior: "instant",
        });
        const range = document.createRange();
        const start = first
          .textContent!.toLocaleLowerCase()
          .indexOf(text.toLocaleLowerCase());
        range.setStart(first, start);
        range.setEnd(first, start + text.length);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
        return {
          verified: true,
          evidence: `Found ${matches.length === 50 ? "at least " : ""}${matches.length} visible match${matches.length === 1 ? "" : "es"} for “${text}”.`,
          data: { count: matches.length },
        };
      }
      if (step.operation === "scroll") {
        const direction = z
          .enum(["up", "down", "top", "bottom"])
          .parse(step.args.direction ?? "down");
        const amount = z
          .number()
          .min(1)
          .max(10000)
          .parse(step.args.amount ?? Math.round(window.innerHeight * 0.75));
        const root = options.root ? options.root() : document.body;
        if (!root) throw new Error("The application is not available.");
        let target = step.target === "page:current" ? root : el;
        if (step.target === "page:current") {
          // Full-height app shells scroll inside a pane while body remains fixed.
          const candidates = [root, ...root.querySelectorAll<HTMLElement>("*")].filter(node =>
            visible(node) && node.scrollHeight > node.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(node).overflowY));
          const focused = document.activeElement instanceof HTMLElement && !blocked(document.activeElement) ? document.activeElement : null;
          const hovered = [...root.querySelectorAll<HTMLElement>(":hover")].reverse();
          const explicit = candidates.find(node => focused && focused !== document.body && node.contains(focused))
            ?? hovered.find(node => candidates.includes(node));
          const score = (node: HTMLElement) => {
            const box = node.getBoundingClientRect();
            const area = Math.max(0, Math.min(box.right, innerWidth) - Math.max(0, box.left)) * Math.max(0, Math.min(box.bottom, innerHeight) - Math.max(0, box.top));
            return area * (node.matches('[role="dialog"]') ? 5 : node.matches('main,[role="main"]') ? 3 : 1);
          };
          const largest = candidates.sort((a, b) => score(b) - score(a))[0];
          const documentScrolls = document.documentElement.scrollHeight > innerHeight + 2;
          if (explicit) target = explicit;
          else if (largest && (!documentScrolls || largest.matches('main,[role="main"],[role="dialog"]') || score(largest) > innerWidth * innerHeight * .35)) target = largest;
        }
        if (!target || !visible(target))
          throw new Error("Scroll target is unavailable.");
        const scrollable = (element: HTMLElement) =>
          element.scrollHeight > element.clientHeight &&
          /auto|scroll/.test(getComputedStyle(element).overflowY);
        let container: HTMLElement | null = target;
        while (container && !scrollable(container))
          container = container.parentElement;
        const page =
          !container ||
          container === document.body ||
          container === document.documentElement;
        const viewport = page
          ? (document.scrollingElement as HTMLElement)
          : container!;
        const before = page ? window.scrollY : viewport.scrollTop;
        const max = Math.max(
          0,
          viewport.scrollHeight -
            (page ? window.innerHeight : viewport.clientHeight),
        );
        const top =
          direction === "top"
            ? 0
            : direction === "bottom"
              ? max
              : Math.max(
                  0,
                  Math.min(
                    max,
                    before + (direction === "up" ? -1 : 1) * (step.args.amount === undefined && !page ? Math.round(viewport.clientHeight * .75) : amount),
                  ),
                );
        await animate(
          Math.min(900, Math.max(350, Math.abs(top - before) * 0.35)),
          signal,
          (progress) => {
            const position = before + (top - before) * progress;
            if (page) window.scrollTo({ top: position, behavior: "instant" });
            else viewport.scrollTo({ top: position, behavior: "instant" });
          },
        );
        const after = page ? window.scrollY : viewport.scrollTop;
        return {
          verified: Math.abs(after - top) < 2,
          evidence:
            Math.abs(before - after) < 2
              ? "Already at the requested scroll position."
              : `Scrolled ${direction}.`,
          data: { position: after },
        };
      }
      if (step.operation === "navigate") {
        const route = options.routes?.find((r) => r.id === step.target);
        const path =
          route?.path ||
          (el instanceof HTMLAnchorElement
            ? `${el.pathname}${el.search}${el.hash}`
            : undefined);
        if (!path) throw new Error("Navigation target is unavailable.");
        const url = new URL(path, location.href);
        if (url.origin !== location.origin)
          throw new Error("Cross-origin navigation is not supported.");
        if (options.navigate) {
          await options.navigate(path, signal);
          const deadline = performance.now() + 2500;
          while (getRoute() !== path && performance.now() < deadline) {
            signal.throwIfAborted();
            await new Promise(resolve => setTimeout(resolve, 40));
          }
          signal.throwIfAborted();
        } else {
          if (
            url.pathname !== location.pathname ||
            url.search !== location.search
          )
            throw new Error(
              "Register your host router to navigate between screens.",
            );
          location.hash = url.hash;
        }
        return {
          verified: getRoute() === path,
          evidence: `Navigation to ${path}${getRoute() === path ? " completed." : " was requested; router completion was not observed."}`,
        };
      }
      if (!el || !visible(el) || (el as HTMLButtonElement).disabled)
        throw new Error("Control is no longer available.");
      if (step.operation === "read") {
        const value = (el as HTMLInputElement).value ?? safeText(el);
        return {
          verified: true,
          evidence: `${name(el)}: ${value}`.slice(0, 1200),
          data: value,
        };
      }
      if (step.operation === "fill" || step.operation === "select") {
        const value = step.args.value;
        if (typeof value !== "string")
          throw new Error("Provide a text value for this control.");
        if (
          el instanceof HTMLSelectElement &&
          ![...el.options].some((o) => o.value === value)
        )
          throw new Error("Choose an available option.");
        const prototype =
          el instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : el instanceof HTMLSelectElement
              ? HTMLSelectElement.prototype
              : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(
          el,
          value,
        );
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        const verified = (el as HTMLInputElement).value === value;
        return {
          verified,
          evidence: verified
            ? `${name(el)} updated.`
            : "The value did not update.",
        };
      }
      await indicateClick(el, signal);
      signal.throwIfAborted();
      if (!el.isConnected || !visible(el) || (el as HTMLButtonElement).disabled)
        throw new Error("Control is no longer available.");
      el.click();
      return {
        verified: false,
        evidence: `Activated ${name(el)}. Register an action with a completion result to verify saved changes.`,
      };
    },
  };
}
