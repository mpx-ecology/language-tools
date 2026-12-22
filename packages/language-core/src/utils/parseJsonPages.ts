import type { SfcJsonBlockPages } from '../types'
import type * as ts from 'typescript'
import { createBindingResolver } from './parseJsonUsingComponents'

export function parsePages(
  ts: typeof import('typescript'),
  sourceFile: ts.SourceFile,
  lang: string,
) {
  return lang === 'js'
    ? parsePagesWithJs(ts, sourceFile)
    : parsePagesWithJson(ts, sourceFile)
}

export function parsePagesWithJson(
  ts: typeof import('typescript'),
  sourceFile: ts.SourceFile,
): SfcJsonBlockPages {
  const first = sourceFile.statements[0]
  return first && ts.isExpressionStatement(first)
    ? collectPages(ts, sourceFile, [first.expression])
    : []
}

export function parsePagesWithJs(
  ts: typeof import('typescript'),
  sourceFile: ts.SourceFile,
): SfcJsonBlockPages {
  const configs: ts.Expression[] = []
  function visit(node: ts.Node) {
    if (ts.isExportAssignment(node)) {
      configs.push(node.expression)
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      ts.isIdentifier(node.left.expression) &&
      node.left.expression.text === 'module' &&
      node.left.name.text === 'exports'
    ) {
      configs.push(node.right)
    } else if (!ts.isFunctionLike(node)) {
      ts.forEachChild(node, visit)
    }
  }
  visit(sourceFile)
  return collectPages(ts, sourceFile, configs)
}

function collectPages(
  ts: typeof import('typescript'),
  sourceFile: ts.SourceFile,
  configs: ts.Expression[],
): SfcJsonBlockPages {
  const pages: SfcJsonBlockPages = []
  const resolveBinding = createBindingResolver(ts, sourceFile)
  const active = new Set<ts.Expression>()
  const seen = new Set<string>()

  // Only follow expressions reached from a configuration field. A binding can
  // occur in several packages, so guard recursion on the current path only.
  function visit(
    expr: ts.Expression | undefined,
    consume: (value: ts.Expression) => void,
    array = false,
  ) {
    if (!expr || active.has(expr)) return
    active.add(expr)
    if (ts.isIdentifier(expr)) {
      visit(resolveBinding(expr).initializer, consume, array)
    } else if (ts.isParenthesizedExpression(expr) || ts.isSpreadElement(expr)) {
      visit(expr.expression, consume, array)
    } else if (ts.isConditionalExpression(expr)) {
      visit(expr.whenTrue, consume, array)
      visit(expr.whenFalse, consume, array)
    } else if (
      ts.isBinaryExpression(expr) &&
      expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
    ) {
      visit(expr.right, consume, array)
    } else if (array && ts.isArrayLiteralExpression(expr)) {
      for (const element of expr.elements) visit(element, consume, true)
    } else if (
      array &&
      ts.isCallExpression(expr) &&
      ts.isPropertyAccessExpression(expr.expression) &&
      expr.expression.name.text === 'concat'
    ) {
      visit(expr.expression.expression, consume, true)
      for (const arg of expr.arguments) visit(arg, consume, true)
    } else {
      consume(expr)
    }
    active.delete(expr)
  }

  function fields(object: ts.ObjectLiteralExpression) {
    const result = new Map<string, ts.Expression>()
    function add(value: ts.Expression) {
      if (!ts.isObjectLiteralExpression(value)) return
      for (const prop of value.properties) {
        if (ts.isSpreadAssignment(prop)) {
          visit(prop.expression, add)
        } else if (ts.isShorthandPropertyAssignment(prop)) {
          result.set(prop.name.text, prop.name)
        } else if (
          ts.isPropertyAssignment(prop) &&
          (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name))
        ) {
          result.set(prop.name.text, prop.initializer)
        }
      }
    }
    add(object)
    return result
  }

  function addPages(expr: ts.Expression | undefined, pathPrefix = '') {
    visit(
      expr,
      value => {
        if (!ts.isStringLiteral(value)) return
        const offset = value.getStart(sourceFile)
        const key = offset + ':' + pathPrefix
        if (seen.has(key)) return
        seen.add(key)
        const page: SfcJsonBlockPages[number] = {
          text: value.text,
          offset,
          nameOffset: offset,
        }
        if (pathPrefix) page.pathPrefix = pathPrefix
        // Escapes occupy more source characters than their decoded path.
        if (value.end - offset !== value.text.length + 2)
          page.sourceRange = [
            offset + 1,
            value.end - (value.isUnterminated ? 0 : 1),
          ]
        pages.push(page)
      },
      true,
    )
  }

  function readRoot(expr: ts.Expression | undefined) {
    if (!expr || expr.kind === ts.SyntaxKind.NullKeyword) return ''
    const values = new Set<string>()
    visit(expr, value => {
      if (ts.isStringLiteralLike(value)) values.add(value.text)
    })
    return values.size === 1 ? values.values().next().value : undefined
  }

  function addPackage(value: ts.Expression) {
    if (!ts.isObjectLiteralExpression(value)) return
    const props = fields(value)
    const root = readRoot(props.get('root'))
    // Match processSubPackage: root is a target name, srcRoot a source directory.
    if (root === undefined || root.startsWith('.')) return
    if (!root && !readRoot(props.get('tarRoot'))) return
    const srcRoot = readRoot(props.get('srcRoot'))
    if (srcRoot === undefined) return
    const directory = (srcRoot || root).replace(/^\.\//, '').replace(/\/+$/, '')
    addPages(props.get('pages'), directory ? `./${directory}/` : './')
  }

  for (const config of configs) {
    visit(config, value => {
      if (!ts.isObjectLiteralExpression(value)) return
      const props = fields(value)
      addPages(props.get('pages'))
      const packages = props.get('subPackages')
      if (packages) visit(packages, addPackage, true)
      if (
        !packages ||
        packages.kind === ts.SyntaxKind.NullKeyword ||
        packages.kind === ts.SyntaxKind.FalseKeyword
      )
        visit(props.get('subpackages'), addPackage, true)
    })
  }
  return pages
}
