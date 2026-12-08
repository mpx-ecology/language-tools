import type * as ts from 'typescript'
import type { MpxCompilerOptions, TextRange } from '../types'
import { parseBindingRanges } from './scriptSetupRanges'
import { getStartEnd } from '../utils/shared'

export interface ScriptRanges extends ReturnType<typeof parseScriptRanges> {}

type DefaultExportRange = TextRange & {
  kind:
    | 'assignment'
    | 'modifier'
    | 'anonymousName'
    | 'exportName'
    | 'shorthand'
    | 'aliasStart'
    | 'aliasEnd'
}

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

  return {
    createComponentObj,
    bindings,
    // Leave conflicting user defaults intact for TypeScript to diagnose.
    defaultExport: conflictingDefaults ? undefined : defaultExport,
  }

  function _getStartEnd(node: ts.Node) {
    return getStartEnd(ts, node, ast)
  }

  function recordDefaultExport(localName?: string, typeOnly = false) {
    if (!defaultExport) defaultExport = { ranges: [], localName, typeOnly }
    else if (!localName || localName !== defaultExport.localName)
      conflictingDefaults = true
    return defaultExport.ranges
  }

  function collectDefaultExport(node: ts.Node) {
    if (ts.isExportAssignment(node) && !node.isExportEquals) {
      const keyword = node
        .getChildren(ast)
        .find(n => n.kind === ts.SyntaxKind.DefaultKeyword)!
      const ranges = recordDefaultExport()
      const id = node.expression
      if (ts.isIdentifier(id) && mayBeTypeBinding(id.text)) {
        // A default reference can re-export a type as well as a value.
        ranges.push(
          { ..._getStartEnd(keyword), kind: 'aliasStart' },
          { start: id.end, end: id.end, kind: 'aliasEnd' },
        )
      } else {
        ranges.push({ ..._getStartEnd(keyword), kind: 'assignment' })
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
      if (!keyword || !exported) return
      const ranges = recordDefaultExport(
        node.name?.text,
        ts.isInterfaceDeclaration(node),
      )
      if (node.name) {
        // Keep the original declaration and its overloads in module scope.
        ranges.push({ ..._getStartEnd(exported), kind: 'modifier' })
      }
      ranges.push({ ..._getStartEnd(keyword), kind: 'modifier' })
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
          })
        }
      }
    }
  }

  function mayBeTypeBinding(name: string) {
    return ast.statements.some(statement => {
      if (
        ts.isInterfaceDeclaration(statement) ||
        ts.isTypeAliasDeclaration(statement) ||
        ts.isImportEqualsDeclaration(statement)
      )
        return statement.name.text === name
      if (!ts.isImportDeclaration(statement) || !statement.importClause)
        return false
      const { name: defaultName, namedBindings } = statement.importClause
      if (defaultName?.text === name) return true
      if (!namedBindings) return false
      return ts.isNamedImports(namedBindings)
        ? namedBindings.elements.some(specifier => specifier.name.text === name)
        : namedBindings.name.text === name
    })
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
