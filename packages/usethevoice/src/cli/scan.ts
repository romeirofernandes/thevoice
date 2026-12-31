import { promises as fs } from "node:fs";
import path from "node:path";
import ts from "typescript";
import type { MapScreen, SiteMap } from "../core/types.js";
import { risk } from "../core/safety.js";

const skip =
  /^(node_modules|dist|build|out|coverage|vendor|public|__tests__|tests?|e2e|cypress|__mocks__|storybook-static)$/;
/** Inside these, a folder called "build" or "test" is a screen. */
const routed = /(^|\/)(app|routes|pages)(\/|$)/,
  never = /^(node_modules|dist|coverage|__tests__|__mocks__)$/;
const extensions = [".tsx", ".ts", ".jsx", ".js", ".vue", ".svelte"];
const template = /\.(vue|svelte)$/;
export const readText = (file: string) =>
  fs.readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT" || error.code === "EISDIR") return undefined;
    throw error;
  });

export async function files(root: string, folder = root): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.isSymbolicLink()) continue;
    const target = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      if (!(routed.test(path.relative(root, folder).replaceAll(path.sep, "/")) ? never : skip).test(entry.name))
        found.push(...(await files(root, target)));
    } else if (/\.([jt]sx?|vue|svelte)$/.test(entry.name) && !/\.(test|spec|stories|d)\.[jt]sx?$/.test(entry.name))
      found.push(target);
  }
  return found;
}
export const human = (text: string) => {
  const words = text
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/[-_.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return words ? words[0].toUpperCase() + words.slice(1).toLowerCase() : "";
};
/** "/contacts/:id/edit" is "Contacts edit", and "/" is "Home". */
const nameFor = (route: string) => {
  const parts = route.split("/").filter(Boolean);
  const named = parts.filter(part => !part.startsWith(":"));
  if (!named.length) return parts.length ? "Details" : "Home";
  return human(named.slice(-2).join(" ")) + (parts.at(-1)!.startsWith(":") ? " details" : "");
};
const clean = (route: string) =>
  (
    "/" +
    route
      .replace(/\/\*$/, "")
      .replace(/\$(\w+)/g, ":$1")
      .replace(/\[{1,2}\.{0,3}(\w+)\]{1,2}/g, ":$1")
  )
    .replace(/\/+/g, "/")
    .replace(/(.)\/$/, "$1");

interface Module {
  file: string;
  source: ts.SourceFile;
  imports: Map<string, string>;
  markup?: string;
}
class Project {
  private modules = new Map<string, Module | undefined>();
  private words?: Record<string, string>;
  aliases: [string, string][] = [];
  constructor(public root: string) {}
  async setup() {
    for (const name of ["tsconfig.json", "tsconfig.app.json", "jsconfig.json"]) {
      const text = await readText(path.join(this.root, name));
      if (!text) continue;
      const options = ts.parseConfigFileTextToJson(name, text).config?.compilerOptions;
      for (const [alias, [target]] of Object.entries((options?.paths ?? {}) as Record<string, string[]>))
        if (target)
          this.aliases.push([
            alias.replace(/\*$/, ""),
            path.join(this.root, options.baseUrl ?? ".", target.replace(/\*$/, "")),
          ]);
    }
    const source = await fs.stat(path.join(this.root, "src")).then(
      () => "src",
      () => "app",
    );
    for (const alias of ["@/", "~/", "$lib/"])
      if (!this.aliases.some(([known]) => known === alias))
        this.aliases.push([alias, path.join(this.root, source, alias === "$lib/" ? "lib" : "")]);
  }
  private async resolve(from: string, specifier: string) {
    const alias = this.aliases.find(([name]) => name && specifier.startsWith(name));
    if (!specifier.startsWith(".") && !alias) return undefined;
    const base = (
      alias ? path.join(alias[1], specifier.slice(alias[0].length)) : path.resolve(path.dirname(from), specifier)
    ).replace(/\.js$/, "");
    for (const candidate of [
      base,
      ...extensions.map(ext => base + ext),
      ...extensions.map(ext => path.join(base, "index" + ext)),
    ]) {
      if (
        /\.([jt]sx?|vue|svelte)$/.test(candidate) &&
        (await fs.stat(candidate).then(
          stat => stat.isFile(),
          () => false,
        ))
      )
        return candidate;
    }
  }
  async load(file: string): Promise<Module | undefined> {
    if (this.modules.has(file)) return this.modules.get(file);
    const whole = await readText(file);
    if (whole === undefined || whole.length > 400_000) {
      this.modules.set(file, undefined);
      return undefined;
    }
    // Vue and Svelte files hold their code in <script>. The markup is read on its own.
    const text = template.test(file)
      ? [...whole.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(found => found[1]).join("\n")
      : whole;
    const source = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      /x$/.test(file) ? ts.ScriptKind.TSX : /\.js$/.test(file) ? ts.ScriptKind.JSX : ts.ScriptKind.TS,
    );
    const module: Module = {
      file,
      source,
      imports: new Map(),
      ...(template.test(file) ? { markup: whole.replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, "") } : {}),
    };
    this.modules.set(file, module);
    const link = async (specifier: string, names: string[]) => {
      const target = await this.resolve(file, specifier);
      if (target) for (const name of names) module.imports.set(name, target);
    };
    const waiting: Promise<void>[] = [];
    const walk = (node: ts.Node) => {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const names: string[] = [];
        if (node.importClause?.name) names.push(node.importClause.name.text);
        const bindings = node.importClause?.namedBindings;
        if (bindings)
          names.push(
            ...(ts.isNamespaceImport(bindings) ? [bindings.name.text] : bindings.elements.map(item => item.name.text)),
          );
        waiting.push(link(node.moduleSpecifier.text, names));
      }
      if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier))
        waiting.push(
          link(
            node.moduleSpecifier.text,
            node.exportClause && ts.isNamedExports(node.exportClause)
              ? node.exportClause.elements.map(item => item.name.text)
              : [`* ${node.moduleSpecifier.text}`],
          ),
        );
      // { path: "/people", component: () => import("./People.vue") }
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0])
      )
        waiting.push(link(node.arguments[0].text, [`import ${node.arguments[0].text}`]));
      // const Page = lazy(() => import("./Page"))
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        const name = node.name.text;
        const find = (inner: ts.Node) => {
          if (
            ts.isCallExpression(inner) &&
            inner.expression.kind === ts.SyntaxKind.ImportKeyword &&
            inner.arguments[0] &&
            ts.isStringLiteral(inner.arguments[0])
          )
            waiting.push(link(inner.arguments[0].text, [name]));
          ts.forEachChild(inner, find);
        };
        if (/import\(/.test(node.initializer.getText(source)) && node.initializer.getText(source).length < 600)
          find(node.initializer);
      }
      ts.forEachChild(node, walk);
    };
    walk(source);
    await Promise.all(waiting);
    return module;
  }
  /** Translation keys become the English words people see. */
  async words_(all: string[]) {
    if (this.words) return this.words;
    this.words = {};
    const flatten = (value: unknown, prefix = "") => {
      if (typeof value === "string") {
        this.words![prefix] ??= value;
        return;
      }
      if (value && typeof value === "object")
        for (const [key, inner] of Object.entries(value)) flatten(inner, prefix ? `${prefix}.${key}` : key);
    };
    const find = async (folder: string, depth: number): Promise<void> => {
      for (const entry of await fs.readdir(folder, { withFileTypes: true }).catch(() => [])) {
        if (entry.name.startsWith(".") || ["node_modules", "dist", "build"].includes(entry.name)) continue;
        const target = path.join(folder, entry.name);
        if (entry.isDirectory()) {
          if (depth < 6) await find(target, depth + 1);
        } else if (
          /^en([-_]us)?\.json$/i.test(entry.name) ||
          /(^|\/)en([-_]us)?\/[\w-]+\.json$/i.test(target.replaceAll(path.sep, "/"))
        ) {
          const text = await readText(target);
          if (text && text.length < 1_000_000)
            try {
              flatten(JSON.parse(text));
            } catch {
              /* Not translations. */
            }
        }
      }
    };
    await find(this.root, 0);
    void all;
    return this.words;
  }
}

/** Reads the source on this machine and returns labels and paths. No code leaves this function. */
export async function scan(root: string): Promise<SiteMap> {
  const project = new Project(root);
  await project.setup();
  const all = await files(root);
  const words = await project.words_(all);
  const routes = new Map<string, { path: string; file?: string; name?: string; component?: string }>();
  const add = (route: string, detail: { file?: string; name?: string; component?: string } = {}) => {
    const target = clean(route);
    if (/[*(]/.test(target) || target.startsWith("/api/") || /^\/https?:/.test(target)) return;
    const known = routes.get(target);
    if (!known || (!known.file && detail.file)) routes.set(target, { path: target, ...known, ...detail });
  };

  const isNuxt = /"nuxt"\s*:/.test((await readText(path.join(root, "package.json"))) ?? "");
  for (const file of all) {
    const relative = path.relative(root, file).replaceAll(path.sep, "/");
    const app = relative.match(/^(?:.*\/)?app\/(?:(.*)\/)?page\.[jt]sx?$/);
    if (app) {
      const parts = (app[1] ?? "").split("/").filter(part => part && !/^\(.*\)$/.test(part) && !part.startsWith("@"));
      if (!parts.some(part => part.startsWith("_") || part.startsWith("(.)"))) add(parts.join("/"), { file });
    }
    const pages = relative.match(/^(?:src\/)?pages\/(.+)\.[jt]sx?$/);
    if (
      pages &&
      !/^(_app|_document|_error|api\/|404|500)/.test(pages[1]) &&
      (await readText(path.join(root, "package.json")).then(text => /"next"\s*:/.test(text ?? "")))
    )
      add(pages[1].replace(/(^|\/)index$/, ""), { file });
    // SvelteKit and Nuxt keep one file per screen.
    const kit = relative.match(/^src\/routes\/(?:(.*)\/)?\+page\.svelte$/);
    if (kit)
      add(
        (kit[1] ?? "")
          .split("/")
          .filter(part => part && !/^\(.*\)$/.test(part))
          .join("/")
          .replace(/\[(\w+)=\w+\]/g, "[$1]"),
        { file },
      );
    const nuxt = relative.match(/^(?:app\/|src\/)?pages\/(.+)\.vue$/);
    if (nuxt && isNuxt)
      add(
        nuxt[1]
          .split("/")
          .filter(part => !/^\(.*\)$/.test(part))
          .join("/")
          .replace(/(^|\/)index$/, ""),
        { file },
      );
    if (template.test(file)) continue;
    const text = await readText(file);
    if (
      !text ||
      !/<Route\b|<Resource\b|createBrowserRouter|createHashRouter|useRoutes|createRouter|RouteRecordRaw|RouteObject|createFileRoute|createRoute\b/.test(
        text,
      )
    )
      continue;
    const module = await project.load(file);
    if (!module) continue;
    const { source } = module;
    const component = (expression: ts.Node | undefined): string | undefined => {
      // The page is usually the innermost component: <RequireAuth><Contacts /></RequireAuth>
      let name: string | undefined;
      const walk = (node: ts.Node) => {
        if (
          (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) &&
          /^[A-Z]/.test(node.tagName.getText(source)) &&
          !/^(Suspense|Navigate|Outlet)$/.test(node.tagName.getText(source))
        )
          name = node.tagName.getText(source).split(".")[0];
        ts.forEachChild(node, walk);
      };
      if (expression) {
        walk(expression);
        const lazy = expression.getText(source).match(/^(?:async\s*)?\(\)\s*=>\s*import\(\s*["']([^"']+)["']/)?.[1];
        name ??= lazy ? `import ${lazy}` : expression.getText(source).match(/^\{?\s*([A-Z]\w*)/)?.[1];
      }
      return name;
    };
    const redirects = (expression: ts.Node | undefined) => /<Navigate\b/.test(expression?.getText(source) ?? "");
    const statics = new Map<string, string>();
    const literal = (node: ts.Node | undefined): string | undefined =>
      !node
        ? undefined
        : ts.isStringLiteralLike(node)
          ? node.text
          : ts.isJsxExpression(node)
            ? literal(node.expression)
            : statics.get(node.getText(source));
    const join = (parent: string, child: string) => (child.startsWith("/") ? child : `${parent}/${child}`);
    // <Route path={SettingsPage.path}> and <Resource {...contacts}> keep their details in the imported file.
    const bundles = new Map<string, Map<string, string>>();
    for (const [name, target] of module.imports) {
      if (new RegExp(`\\{\\.\\.\\.${name}\\}`).test(text)) {
        const other = await project.load(target),
          parts = new Map<string, string>();
        for (const [, kind, value] of other?.source.text.matchAll(/\b(list|create|edit|show)\s*:\s*(\w+)/g) ?? [])
          parts.set(kind, other!.imports.get(value) ?? target);
        bundles.set(target, parts);
      }
      if (text.includes(`{${name}.path}`)) {
        const route = (await project.load(target))?.source.text.match(
          new RegExp(`${name}\\.path\\s*=\\s*["'\`]([^"'\`]+)`),
        )?.[1];
        if (route) statics.set(`${name}.path`, route);
      }
    }
    const walk = (node: ts.Node, parent: string) => {
      let base = parent;
      if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
        const opening = ts.isJsxElement(node) ? node.openingElement : node;
        const tag = opening.tagName.getText(source);
        const attributes = new Map(
          opening.attributes.properties
            .filter(ts.isJsxAttribute)
            .map(item => [item.name.getText(source), item.initializer as ts.Node | undefined]),
        );
        if (/Route$/.test(tag)) {
          const own = literal(attributes.get("path"));
          const element = attributes.get("element") ?? attributes.get("component") ?? attributes.get("Component");
          if (own !== undefined) base = join(parent, own.replace(/\/\*$/, ""));
          if ((own !== undefined || attributes.has("index")) && element && !redirects(element) && own !== "*") {
            const name = component(element);
            add(base || "/", { component: name, file: (name && module.imports.get(name)) || file });
          }
        }
        if (tag === "Resource") {
          const name = literal(attributes.get("name"));
          if (name) {
            const spread = opening.attributes.properties.find(ts.isJsxSpreadAttribute)?.expression.getText(source);
            const bundle = spread ? bundles.get(module.imports.get(spread) ?? "") : undefined;
            const page = (kind: string) => {
              const value = component(attributes.get(kind));
              return value ? { component: value, file: module.imports.get(value) } : { file: bundle?.get(kind) };
            };
            const has = (kind: string) => attributes.has(kind) || !!bundle?.has(kind);
            base = `/${name}`;
            if (has("list")) add(name, { ...page("list"), name: human(name) });
            if (has("create"))
              add(`${name}/create`, {
                ...page("create"),
                name: `New ${human(name).toLowerCase().replace(/ies$/, "y").replace(/s$/, "")}`,
              });
            if (has("edit")) add(`${name}/:id`, { ...page("edit"), name: `${human(name)} edit` });
            if (has("show")) add(`${name}/:id/show`, { ...page("show"), name: `${human(name)} details` });
          }
        }
      } else if (ts.isObjectLiteralExpression(node)) {
        const props = new Map(
          node.properties.flatMap(item =>
            ts.isPropertyAssignment(item)
              ? [[item.name.getText(source).replace(/['"]/g, ""), item.initializer] as const]
              : [],
          ),
        );
        const own = literal(props.get("path"));
        const element = props.get("element") ?? props.get("Component") ?? props.get("lazy") ?? props.get("component");
        if (own !== undefined && (element || props.has("children"))) base = join(parent, own.replace(/\/\*$/, ""));
        if ((own !== undefined || props.has("index")) && element && !redirects(element) && own !== "*") {
          const name = component(element);
          add(base || "/", { component: name, file: (name && module.imports.get(name)) || file });
        }
      } else if (
        ts.isCallExpression(node) &&
        ts.isCallExpression(node.expression) &&
        node.expression.expression.getText(source) === "createFileRoute"
      ) {
        const own = literal(node.expression.arguments[0]);
        if (own !== undefined)
          add(
            own
              .split("/")
              .filter(part => !part.startsWith("_") && !/^\(.*\)$/.test(part))
              .join("/"),
            { file },
          );
      }
      ts.forEachChild(node, child => walk(child, base));
    };
    walk(source, "");
  }

  const text = (raw: string) => raw.replace(/&\w+;/g, " ").replace(/\s+/g, " ").trim();
  const say = (node: ts.Node | undefined, source: ts.SourceFile): string => {
    if (!node) return "";
    if (ts.isJsxText(node)) return text(node.text);
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isJsxExpression(node)) return say(node.expression, source);
    if (ts.isConditionalExpression(node)) return say(node.whenTrue, source) || say(node.whenFalse, source);
    if (ts.isBinaryExpression(node)) return say(node.right, source);
    if (ts.isJsxElement(node))
      return node.children
        .map(child => say(child, source))
        .filter(Boolean)
        .join(" ");
    if (ts.isJsxFragment(node))
      return node.children
        .map(child => say(child, source))
        .filter(Boolean)
        .join(" ");
    // t("contacts.new"), formatMessage(labels.save)
    if (ts.isCallExpression(node) && /(^|\.)(t|translate|_|formatMessage)$/.test(node.expression.getText(source))) {
      const argument = node.arguments[0];
      const key =
        argument && ts.isStringLiteralLike(argument)
          ? argument.text
          : argument && ts.isPropertyAccessExpression(argument)
            ? argument.getText(source)
            : "";
      if (!key) return "";
      const fallback = node.arguments
        .map(item => item.getText(source))
        .join(" ")
        .match(/(?:_|defaultValue|defaultMessage)\s*:\s*["'`]([^"'`]+)/)?.[1];
      const found =
        words[key] ?? Object.entries(words).find(([name]) => name.endsWith(`.${key.split(".").at(-1)}`))?.[1];
      return (fallback ?? found ?? human(key.split(".").at(-1) ?? ""))
        .replace(/\s*\|\|\|\|.*$/, "")
        .replace(/%?\{+\w+\}+/g, "")
        .trim();
    }
    return "";
  };
  const describe = async (file: string) => {
    const headings = new Set<string>(),
      links = new Set<string>();
    const controls = new Map<string, { kind: string; name: string; risky?: boolean }>();
    const seen = new Set<string>();
    const visit = async (target: string, depth: number) => {
      if (seen.has(target) || depth > 3 || seen.size > 60) return;
      seen.add(target);
      const module = await project.load(target);
      if (!module) return;
      const used = new Set<string>();
      const { source } = module;
      const keep = (value: string) =>
        value.length > 1 && value.length <= 80 && /\p{L}/u.test(value) && !/[`{}<>;]|=>|\w\.\w+\.\w/.test(value);
      const control = (kind: string, name: string) => {
        if (keep(name) && !controls.has(name))
          controls.set(name, {
            kind,
            name,
            ...(kind === "button" && risk({ kind: "button", name }) ? { risky: true } : {}),
          });
      };
      if (module.markup) {
        const plain = (raw: string) => text(raw.replace(/\{\{[\s\S]*?\}\}|\{[^{}]*\}/g, " ").replace(/<[^>]*>/g, " "));
        const attribute = (tag: string, ...names: string[]) => {
          for (const name of names) {
            const value = tag.match(new RegExp(`\\s${name}=["']([^"'{}]+)["']`))?.[1];
            if (value) return text(value);
          }
          return "";
        };
        for (const [, , inner] of module.markup.matchAll(/<(h1|h2|h3|legend)\b[^>]*>([\s\S]*?)<\/\1>/g))
          if (keep(plain(inner))) headings.add(plain(inner));
        for (const [tag, , inner] of module.markup.matchAll(
          /<(button|summary|\w*Button)\b(?:=>|[^>])*>([\s\S]*?)<\/\1>/g,
        ))
          control("button", plain(inner) || attribute(tag, "aria-label", "title", "label"));
        for (const [, inner] of module.markup.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g))
          control("field", plain(inner));
        for (const [tag] of module.markup.matchAll(/<(?:input|textarea|select|\w*Input)\b(?:=>|[^>])*>/g))
          control("field", attribute(tag, "aria-label", "label", "placeholder"));
        for (const [, href] of module.markup.matchAll(/\s(?:href|to)=["'](\/(?!\/)[^"'{}]*)["']/g))
          links.add(clean(href.split(/[?#]/)[0]));
        for (const [, name] of module.markup.matchAll(/<([A-Z]\w*)/g)) used.add(name);
      }
      const walk = (node: ts.Node) => {
        // Columns, tabs and menus are often lists of { label: "To do" }.
        if (
          ts.isPropertyAssignment(node) &&
          /^["']?(label|title|heading)["']?$/.test(node.name.getText(source)) &&
          ts.isStringLiteralLike(node.initializer) &&
          node.initializer.text.length < 40 &&
          /\p{L}{2}/u.test(node.initializer.text) &&
          !controls.has(node.initializer.text)
        )
          controls.set(node.initializer.text, { kind: "label", name: node.initializer.text });
        if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
          const opening = ts.isJsxElement(node) ? node.openingElement : node;
          const tag = opening.tagName.getText(source);
          used.add(tag.split(".")[0]);
          const attribute = (...names: string[]) => {
            for (const item of opening.attributes.properties)
              if (ts.isJsxAttribute(item) && names.includes(item.name.getText(source))) {
                const value = say(item.initializer, source);
                if (value) return value;
              }
            return "";
          };
          const inner = ts.isJsxElement(node)
            ? text(
                node.children
                  .map(child => say(child, source))
                  .filter(Boolean)
                  .join(" "),
              )
            : "";
          if (/^(h1|h2|h3|legend|CardTitle|DialogTitle|SheetTitle|PageHeader|Title|Heading)$/.test(tag)) {
            const value = inner || attribute("title", "children");
            if (keep(value)) headings.add(value);
          }
          const href = attribute("href", "to");
          if (/^\/(?!\/)/.test(href)) links.add(clean(href.split(/[?#]/)[0]));
          const kind = /(Button|^button|MenuItem|DropdownMenuItem|TabsTrigger|^summary)$/.test(tag)
            ? "button"
            : /^(input|textarea|select)$|(Input|Textarea|Field|Select|Picker|Combobox)$/.test(tag)
              ? "field"
              : /(Switch|Checkbox|Toggle|Radio)$/.test(tag)
                ? "toggle"
                : /^(label|Label|FormLabel|FieldLabel)$/.test(tag)
                  ? "field"
                  : "";
          if (kind) {
            const value =
              kind === "button"
                ? inner || attribute("aria-label", "label", "title")
                : attribute("aria-label", "label") ||
                  inner ||
                  attribute("placeholder") ||
                  (/Input|Field/.test(tag) ? human(attribute("source")) : "");
            control(kind, value);
          }
        }
        ts.forEachChild(node, walk);
      };
      walk(source);
      for (const [name, next] of module.imports)
        if (used.has(name) || name.startsWith("* ") || /index\.[jt]sx?$/.test(target)) await visit(next, depth + 1);
    };
    await visit(file, 0);
    return {
      headings: [...headings].slice(0, 6),
      controls: [...controls.values()].slice(0, 30),
      links: [...links].slice(0, 20),
    };
  };
  const screens: MapScreen[] = [];
  const order = [...routes.values()]
    .sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path))
    .slice(0, 200);
  for (const route of order) {
    const detail = route.file ? await describe(route.file) : undefined;
    screens.push({
      id: `s${screens.length + 1}`,
      path: route.path,
      name: route.name ?? nameFor(route.path),
      ...(detail?.headings.length ? { headings: detail.headings } : {}),
      ...(detail?.controls.length ? { controls: detail.controls } : {}),
      ...(detail?.links.length ? { links: detail.links } : {}),
    });
  }
  return { version: 1, screens };
}

type Overrides = Record<string, Partial<Omit<MapScreen, "id" | "path">> | false>;
/** The scan, plus what the developer changed by hand and their notes about the site. */
export async function buildMap(root: string): Promise<SiteMap> {
  const map = await scan(root);
  const overrides = JSON.parse((await readText(path.join(root, "voice.overrides.json"))) ?? "{}") as Overrides;
  for (const [route, change] of Object.entries(overrides)) {
    const index = map.screens.findIndex(screen => screen.path === route);
    if (change === false) {
      if (index >= 0) map.screens.splice(index, 1);
    } else if (index >= 0) map.screens[index] = { ...map.screens[index], ...change };
    else map.screens.push({ id: "", path: route, name: nameFor(route), ...change });
  }
  map.screens.forEach((screen, i) => {
    screen.id = `s${i + 1}`;
  });
  const notes = await readText(path.join(root, "voice.notes.md"));
  const knowledge = (notes ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .split(/\n\s*\n|\n(?=#{1,3} )/)
    .map(part =>
      part
        .replace(/^#+\s*/gm, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(part => part.length > 2)
    .slice(0, 40)
    .map((part, i) => ({ id: `k${i + 1}`, text: part.slice(0, 900) }));
  return { ...map, ...(knowledge.length ? { knowledge } : {}) };
}
export async function writeMap(root: string, file = "voice.map.json") {
  const map = await buildMap(root);
  const next = JSON.stringify(map, null, 2) + "\n";
  // Leave the file alone when nothing changed, so watchers don't loop.
  if ((await readText(path.join(root, file))) !== next) await fs.writeFile(path.join(root, file), next);
  return map;
}
