import type * as ts from 'typescript'
import type { MpxCompilerOptions, TextRange } from '../types'
import { parseBindingRanges } from './scriptSetupRanges'
import { getStartEnd } from '../utils/shared'

export interface ScriptRanges extends ReturnType<typeof parseScriptRanges> {}

type DefaultExportRange = TextRange &
  (
    | { kind: 'assignment'; expression: TextRange }
    | { kind: 'defaultModifier'; localName: string }
    | { kind: 'modifier'; functionName?: string }
    | {
        kind: 'exportName'
        statement: TextRange
      }
    | {
        kind: 'anonymousName' | 'shorthand' | 'aliasStart' | 'aliasReference'
      }
  )

export function parseScriptRanges(
  ts: typeof import('typescript'),
  ast: ts.SourceFile,
  hasScriptSetup: boolean,
  withNode: boolean,
  mpxCompilerOptions: MpxCompilerOptions,
) {
  let createComponentObj:
    | (TextRange & {
        expression: TextRange
        args: TextRange
        argsNode: ts.ObjectLiteralExpression | undefined
        ctor: 'Component' | 'Page'
      })
    | undefined

  const bindings = hasScriptSetup ? parseBindingRanges(ts, ast) : []
  let defaultExport:
    | { ranges: DefaultExportRange[]; localName?: string; typeOnly?: boolean }
    | undefined
  let conflictingDefaults = false
  let valueDeclaration: ts.FunctionDeclaration | ts.ClassDeclaration | undefined
  let nonDefaultFunctionNames: Set<string> | undefined

  ts.forEachChild(ast, raw => {
    collectDefaultExport(raw)
    const { node, ctor } = getCreateComponentExpression(raw)
    if (node) {
      let obj: ts.ObjectLiteralExpression | undefined
      if (node.arguments.length) {
        const arg0 = node.arguments[0]
        if (ts.isObjectLiteralExpression(arg0)) {
          obj = arg0
        }
      }
      if (obj) {
        createComponentObj = {
          ..._getStartEnd(raw),
          expression: _getStartEnd(obj),
          args: _getStartEnd(obj),
          argsNode: withNode ? obj : undefined,
          ctor,
        }
      }
    }
  })

  if (defaultExport && !conflictingDefaults && nonDefaultFunctionNames) {
    // Keep `export` on default-exported function overloads whenever the
    // overload set contains non-default signatures or implementations,
    // preserving valid mixed `export`/`export default` sets and TS2383 on
    // genuinely inconsistent sets.
    defaultExport.ranges = defaultExport.ranges.filter(
      range =>
        range.kind !== 'modifier' ||
        !range.functionName ||
        !nonDefaultFunctionNames!.has(range.functionName),
    )
  }

  return {
    createComponentObj,
    bindings,
    // Leave conflicting user defaults intact for TypeScript to diagnose.
    defaultExport: conflictingDefaults ? undefined : defaultExport,
    conflictingDefaults,
  }

  function _getStartEnd(node: ts.Node) {
    return getStartEnd(ts, node, ast)
  }

  function recordDefaultExport(localName?: string, typeOnly = false) {
    if (!defaultExport) defaultExport = { ranges: [], localName, typeOnly }
    else if (!localName || localName !== defaultExport.localName)
      conflictingDefaults = true
    else if (!typeOnly) defaultExport.typeOnly = false
    return defaultExport.ranges
  }

  function collectDefaultExport(node: ts.Node) {
    if (ts.isExportAssignment(node) && !node.isExportEquals) {
      const keyword = node
        .getChildren(ast)
        .find(n => n.kind === ts.SyntaxKind.DefaultKeyword)!
      const ranges = recordDefaultExport()
      const id = node.expression
      if (ts.isIdentifier(id) && id.text.length > 0 && !ts.getJSDocType(node)) {
        // Bare default references can name either a value or a type.
        ranges.push(
          { ..._getStartEnd(keyword), kind: 'aliasStart' },
          { ..._getStartEnd(id), kind: 'aliasReference' },
        )
      } else {
        ranges.push({
          ..._getStartEnd(keyword),
          kind: 'assignment',
          expression: _getStartEnd(id),
        })
      }
    } else if (
      ts.isFunctionDeclaration(node) ||
      ts.isClassDeclaration(node) ||
      ts.isInterfaceDeclaration(node)
    ) {
      const keyword = node.modifiers?.find(
        m => m.kind === ts.SyntaxKind.DefaultKeyword,
      )
      const exported = node.modifiers?.find(
        m => m.kind === ts.SyntaxKind.ExportKeyword,
      )
      if (!keyword || !exported) {
        if (ts.isFunctionDeclaration(node) && node.name) {
          ;(nonDefaultFunctionNames ??= new Set()).add(node.name.text)
        }
        return
      }
      if (!ts.isInterfaceDeclaration(node)) {
        // A function overload sequence may have a single, final implementation.
        // Interfaces can merge with a function, class or another interface.
        if (
          valueDeclaration &&
          !(
            ts.isFunctionDeclaration(valueDeclaration) &&
            ts.isFunctionDeclaration(node) &&
            !valueDeclaration.body
          )
        )
          conflictingDefaults = true
        valueDeclaration = node
      }
      const ranges = recordDefaultExport(
        node.name?.text,
        ts.isInterfaceDeclaration(node),
      )
      if (node.name) {
        // Keep the original declaration and its overloads in module scope.
        ranges.push({
          ..._getStartEnd(exported),
          kind: 'modifier',
          functionName: ts.isFunctionDeclaration(node)
            ? node.name.text
            : undefined,
        })
      }
      ranges.push(
        node.name
          ? {
              ..._getStartEnd(keyword),
              kind: 'defaultModifier',
              localName: node.name.text,
            }
          : { ..._getStartEnd(keyword), kind: 'modifier' },
      )
      if (!node.name) {
        const token =
          (ts.isFunctionDeclaration(node) && node.asteriskToken) ||
          node
            .getChildren(ast)
            .find(
              n =>
                n.kind === ts.SyntaxKind.FunctionKeyword ||
                n.kind === ts.SyntaxKind.ClassKeyword,
            )!
        ranges.push({
          start: token.end,
          end: token.end,
          kind: 'anonymousName',
        })
      }
    } else if (ts.isExportDeclaration(node) && node.exportClause) {
      const entries = ts.isNamedExports(node.exportClause)
        ? node.exportClause.elements
        : [node.exportClause]
      for (const entry of entries) {
        if (entry.name.text !== 'default') continue
        const ranges = recordDefaultExport()
        if (ts.isExportSpecifier(entry) && !entry.propertyName) {
          ranges.push({
            start: entry.name.end,
            end: entry.name.end,
            kind: 'shorthand',
          })
        } else {
          ranges.push({
            ..._getStartEnd(entry.name),
            kind: 'exportName',
            statement: _getStartEnd(node),
          })
        }
      }
    }
  }

  function getCreateComponentExpression(node: ts.Node): {
    node: ts.CallExpression | null
    ctor: 'Component' | 'Page'
  } {
    const { optionsComponentCtor, optionsPageCtor } = mpxCompilerOptions
    if (ts.isExpressionStatement(node)) {
      const res = node.expression
      if (ts.isCallExpression(res)) {
        const expression = res.expression
        if (ts.isIdentifier(expression)) {
          if (optionsComponentCtor.includes(expression.escapedText as string)) {
            return { node: res, ctor: 'Component' }
          } else if (
            optionsPageCtor.includes(expression.escapedText as string)
          ) {
            return { node: res, ctor: 'Page' }
          }
        }
      }
    }
    return {
      node: null,
      ctor: 'Component',
    }
  }
}
