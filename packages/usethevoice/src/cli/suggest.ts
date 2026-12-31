import path from "node:path";
import ts from "typescript";
import { risk } from "../core/safety.js";
import { files, human, readText } from "./scan.js";

interface Field {
  name: string;
  schema: string;
}
export interface Suggestion {
  id: string;
  name: string;
  file: string;
  exported: string;
  call: string;
  fields: Field[];
  risky: boolean;
}

const does =
  /^(create|add|update|delete|remove|send|invite|save|mark|complete|assign|archive|duplicate|rename|publish|cancel|export|start|submit|set|move)[A-Z]/;
/** Database code on the server skips the app's own checks, so only functions the browser already calls count. */
const asks =
  /\bfetch\s*\(|\baxios\b|\.(post|put|patch|delete)\s*(<[^>]*>)?\s*\(|\bmethod:\s*["'](POST|PUT|PATCH|DELETE)/;
const server = /(^|\/)(api|server|routes|prisma|db|database|migrations|queries|scripts|functions|backend|providers)\//;

/** Finds functions that could be offered as actions. Reads the source here, sends it nowhere. */
export async function suggest(root: string): Promise<Suggestion[]> {
  const found: Suggestion[] = [];
  for (const file of await files(root)) {
    const relative = path.relative(root, file).replaceAll(path.sep, "/");
    if (!/\.[jt]sx?$/.test(file) || /\.config\.|voice\.actions/.test(relative)) continue;
    const text = await readText(file);
    if (!text || text.length > 400_000 || !/\bexport\b/.test(text)) continue;
    const action = /^\s*(\/\*[\s\S]*?\*\/|\/\/.*\n|\s)*["']use server["']/.test(text);
    if (
      !action &&
      (!asks.test(text) ||
        (server.test(relative) && !/(^|\/)(lib|services?|client)\//.test(relative) && !/^src\/api\//.test(relative)))
    )
      continue;
    // Next.js puts route handlers here. They answer requests, they don't make them.
    if (/(^|\/)(route|\+server|\+page\.server|\+layout\.server|middleware)\.[jt]s$/.test(relative)) continue;
    const source = ts.createSourceFile(
      file,
      text,
      ts.ScriptTarget.Latest,
      true,
      /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    const types = new Map<string, ts.NodeArray<ts.TypeElement>>();
    for (const node of source.statements) {
      if (ts.isInterfaceDeclaration(node) && !node.heritageClauses) types.set(node.name.text, node.members);
      if (ts.isTypeAliasDeclaration(node) && ts.isTypeLiteralNode(node.type))
        types.set(node.name.text, node.type.members);
    }
    const members = (type: ts.TypeNode | undefined) =>
      !type
        ? undefined
        : ts.isTypeLiteralNode(type)
          ? type.members
          : ts.isTypeReferenceNode(type)
            ? types.get(type.typeName.getText(source))
            : undefined;
    const schema = (type: ts.TypeNode | undefined, optional: boolean): string | undefined => {
      const end = optional ? ".optional()" : "";
      if (!type) return undefined;
      if (type.kind === ts.SyntaxKind.StringKeyword) return `z.string()${end}`;
      if (type.kind === ts.SyntaxKind.NumberKeyword) return `z.number()${end}`;
      if (type.kind === ts.SyntaxKind.BooleanKeyword) return `z.boolean()${end}`;
      if (ts.isUnionTypeNode(type)) {
        const choices = type.types.map(item =>
          ts.isLiteralTypeNode(item) && ts.isStringLiteral(item.literal) ? JSON.stringify(item.literal.text) : "",
        );
        return choices.every(Boolean) ? `z.enum([${choices.join(", ")}])${end}` : undefined;
      }
      return undefined;
    };
    const consider = (
      name: string,
      exported: string,
      access: string,
      run: ts.SignatureDeclaration & { body?: ts.Node },
    ) => {
      if (
        !does.test(name) ||
        !run.body ||
        run.parameters.length > 4 ||
        (!action && !asks.test(run.body.getText(source)))
      )
        return;
      const fields: Field[] = [],
        values: string[] = [];
      for (const parameter of run.parameters) {
        const optional = !!parameter.questionToken || !!parameter.initializer,
          inner = members(parameter.type);
        const one = ts.isIdentifier(parameter.name) ? schema(parameter.type, optional) : undefined;
        if (one) {
          const key = parameter.name.getText(source);
          fields.push({ name: key, schema: one });
          values.push(key);
          continue;
        }
        // Anything we can't describe exactly is left for a person, unless the call works without it.
        if (!inner) {
          if (optional) break;
          return;
        }
        const keys: string[] = [];
        for (const member of inner) {
          const known =
            ts.isPropertySignature(member) && ts.isIdentifier(member.name)
              ? schema(member.type, !!member.questionToken)
              : undefined;
          if (!known) {
            if (member.questionToken) continue;
            return;
          }
          const key = (member.name as ts.Identifier).text;
          if (fields.some(field => field.name === key)) return;
          fields.push({ name: key, schema: known });
          keys.push(key);
        }
        values.push(`{ ${keys.join(", ")} }`);
      }
      const label = human(name);
      if (found.some(item => item.id === name)) return;
      found.push({
        id: name,
        name: label,
        file: relative,
        exported,
        call: `${access}(${values.join(", ")})`,
        fields,
        risky: !!risk({ kind: "action", name: label }),
      });
    };
    for (const node of source.statements) {
      if (!ts.canHaveModifiers(node) || !ts.getModifiers(node)?.some(item => item.kind === ts.SyntaxKind.ExportKeyword))
        continue;
      if (
        ts.isFunctionDeclaration(node) &&
        node.name &&
        !ts.getModifiers(node)?.some(item => item.kind === ts.SyntaxKind.DefaultKeyword)
      )
        consider(node.name.text, node.name.text, node.name.text, node);
      if (ts.isVariableStatement(node))
        for (const item of node.declarationList.declarations) {
          if (!ts.isIdentifier(item.name) || !item.initializer) continue;
          const name = item.name.text,
            value = item.initializer;
          if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) consider(name, name, name, value);
          // export const api = { createInvoice: async (...) => ... }
          if (ts.isObjectLiteralExpression(value))
            for (const property of value.properties) {
              if (ts.isMethodDeclaration(property) && ts.isIdentifier(property.name))
                consider(property.name.text, name, `${name}.${property.name.text}`, property);
              if (
                ts.isPropertyAssignment(property) &&
                ts.isIdentifier(property.name) &&
                (ts.isArrowFunction(property.initializer) || ts.isFunctionExpression(property.initializer))
              )
                consider(property.name.text, name, `${name}.${property.name.text}`, property.initializer);
            }
        }
    }
  }
  return found.sort((a, b) => a.file.localeCompare(b.file) || a.id.localeCompare(b.id));
}
/** A starting point for a person to edit. Nothing uses it until they pass it to the widget. */
export function draft(items: Suggestion[], typed: boolean): string {
  const imports = new Map<string, Set<string>>();
  for (const item of items) {
    const from = `./${item.file.replace(/\.[jt]sx?$/, "")}`;
    imports.set(from, (imports.get(from) ?? new Set()).add(item.exported));
  }
  return [
    ...(typed ? ['import type { RegisteredAction } from "usethevoice";'] : []),
    'import { z } from "zod";',
    ...[...imports].map(([from, names]) => `import { ${[...names].join(", ")} } from "${from}";`),
    "",
    "// Drafts, from functions you already have. Nothing runs until you pass this list to the widget.",
    "// Keep the ones people would ask for, delete the rest, and check each one refreshes the page.",
    "// They run as the signed-in person, so your server still has to check what they may do.",
    `export const actions${typed ? ": RegisteredAction[]" : ""} = [`,
    ...items.map(item => {
      const names = item.fields.map(field => field.name).join(", ");
      const input = `z.object({ ${item.fields.map(field => `${field.name}: ${field.schema}`).join(", ")} })`.replace(
        "{  }",
        "{}",
      );
      const take = item.fields.length
        ? `const { ${names} } = input${
            typed
              ? ` as { ${item.fields
                  .map(field => {
                    const type =
                      field.schema.match(/z\.(string|number|boolean)/)?.[1] ??
                      field.schema.match(/\[(.*)\]/)![1].replaceAll(", ", " | ");
                    return `${field.name}${field.schema.endsWith(".optional()") ? "?" : ""}: ${type}`;
                  })
                  .join("; ")} }`
              : ""
          }; `
        : "";
      return `  {\n    id: ${JSON.stringify(item.id)}, name: ${JSON.stringify(item.name)}, risky: ${item.risky},\n    input: ${input},\n    run: async ${item.fields.length ? "input" : "()"} => { ${take}await ${item.call}; return "Done: ${item.name.toLowerCase()}."; },\n  },`;
    }),
    "];",
    "",
  ].join("\n");
}
