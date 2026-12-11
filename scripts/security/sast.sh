#!/bin/sh
set -eu
node --input-type=module <<'JS'
import ts from "typescript";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const errors = [];
let files = 0;
const routeNames = new Set(["Get", "Post", "Patch", "Put", "Delete", "All"]);
function scan(path) {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  files++;
  const report = (node, rule) => {
    const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    errors.push(path + ":" + line + " " + rule);
  };
  function visit(node) {
    if (
      (ts.isCallExpression(node) || ts.isNewExpression(node)) &&
      ts.isIdentifier(node.expression) &&
      ["eval", "Function"].includes(node.expression.text)
    )
      report(node, "dynamic code execution");
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText(source).replace(/['"]/g, "") ===
        "rejectUnauthorized" &&
      node.initializer.kind === ts.SyntaxKind.FalseKeyword
    )
      report(node, "TLS verification disabled");
    if (
      ts.isBinaryExpression(node) &&
      node.left.getText(source).includes("NODE_TLS_REJECT_UNAUTHORIZED") &&
      node.right.getText(source).replace(/['"]/g, "") === "0"
    )
      report(node, "TLS verification disabled");
    if (
      path.startsWith("apps/api/") &&
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "query" &&
      node.arguments.length &&
      !ts.isStringLiteralLike(node.arguments[0])
    )
      report(node, "nonliteral SQL in API");
    if (ts.isMethodDeclaration(node)) {
      const names = (ts.getDecorators(node) ?? []).map((d) =>
        ts.isCallExpression(d.expression)
          ? d.expression.expression.getText(source)
          : d.expression.getText(source),
      );
      if (
        names.some((name) => routeNames.has(name)) &&
        names.filter((name) =>
          ["PublicRoute", "ProtectedRoute"].includes(name),
        ).length !== 1
      )
        report(node, "route missing exactly one authorization annotation");
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
function walk(dir, source = false) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", ".next"].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, source || entry.name === "src");
    if (source && entry.isFile() && /\.tsx?$/.test(entry.name)) scan(path);
  }
}
walk("apps");
walk("packages");
if (files === 0) throw new Error("No source files analyzed");
for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;
else console.log("Security AST rules passed for " + files + " source files");
JS
