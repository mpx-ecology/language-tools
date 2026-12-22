import type { SfcJsonBlockPages } from '../types'
import type * as ts from 'typescript'
import {
  createBindingResolver,
  isObjectAssignCall,
} from './parseJsonUsingComponents'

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
    ? collectPages(ts, sourceFile, first.expression)
    : []
}

export function parsePagesWithJs(
  ts: typeof import('typescript'),
  sourceFile: ts.SourceFile,
): SfcJsonBlockPages {
  return collectPages(ts, sourceFile)
}

const pageFields = [
  'pages',
  'subPackages',
  'subpackages',
  'root',
  'tarRoot',
  'srcRoot',
]
type Fields = Record<string, ts.Expression | undefined>
type Write = { key?: string; value: ts.Expression }

function collectPages(
  ts: typeof import('typescript'),
  sourceFile: ts.SourceFile,
  json?: ts.Expression,
): SfcJsonBlockPages {
  const pages: SfcJsonBlockPages = []
  const resolveBinding = createBindingResolver(ts, sourceFile)
  const active = new Set<ts.Expression>()
  const seen = new Set<string>()
  const writes = new Map<ReturnType<typeof resolveBinding>, Write[]>()
  const exportWrites: Write[] = []
  const configs: ts.Expression[] = json ? [json] : []

  function isModuleExports(expr: ts.Expression) {
    return (
      ts.isPropertyAccessExpression(expr) &&
      ts.isIdentifier(expr.expression) &&
      expr.expression.text === 'module' &&
      expr.name.text === 'exports' &&
      resolveBinding(expr.expression).unbound
    )
  }
  function isAssign(expr: ts.Expression): expr is ts.CallExpression {
    return (
      isObjectAssignCall(ts, expr) &&
      resolveBinding(expr.expression.expression).unbound === true
    )
  }

  // Index only direct writes. They become visible when their target is
  // reached through an export, never just because a property is named pages.
  function record(target: ts.Expression, write: Write) {
    if (isModuleExports(target)) {
      exportWrites.push(write)
    } else if (ts.isIdentifier(target)) {
      const binding = resolveBinding(target)
      if (target.text === 'exports' && binding.unbound) {
        if (!configs.length) exportWrites.push(write)
        return
      }
      const list = writes.get(binding) ?? []
      list.push(write)
      writes.set(binding, list)
    }
  }

  function indexWrites(node: ts.Node) {
    if (ts.isFunctionLike(node)) return
    if (ts.isExportAssignment(node)) {
      configs.push(node.expression)
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken
    ) {
      const { left, right } = node
      if (isModuleExports(left)) {
        configs.push(right)
        exportWrites.length = 0
      } else if (
        ts.isPropertyAccessExpression(left) ||
        ts.isElementAccessExpression(left)
      ) {
        const key = ts.isPropertyAccessExpression(left)
          ? left.name.text
          : ts.isStringLiteral(left.argumentExpression)
            ? left.argumentExpression.text
            : undefined
        if (key && pageFields.includes(key))
          record(left.expression, { key, value: right })
      }
    } else if (ts.isExpressionStatement(node) && isAssign(node.expression)) {
      const [target, ...sources] = node.expression.arguments
      for (const value of sources) record(target, { value })
    }
    ts.forEachChild(node, indexWrites)
  }
  if (!json) indexWrites(sourceFile)

  // Only follow expressions reached from a configuration field. A binding can
  // occur in several packages, so guard recursion on the current path only.
  function visitArray(
    expr: ts.Expression | undefined,
    consume: (value: ts.Expression) => void,
  ) {
    if (!expr || active.has(expr)) return
    active.add(expr)
    if (ts.isIdentifier(expr)) {
      const binding = resolveBinding(expr)
      if (writes.has(binding)) consume(expr)
      else visitArray(binding.initializer, consume)
    } else if (ts.isParenthesizedExpression(expr) || ts.isSpreadElement(expr)) {
      visitArray(expr.expression, consume)
    } else if (ts.isConditionalExpression(expr)) {
      visitArray(expr.whenTrue, consume)
      visitArray(expr.whenFalse, consume)
    } else if (
      ts.isBinaryExpression(expr) &&
      expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
    ) {
      visitArray(expr.right, consume)
    } else if (ts.isArrayLiteralExpression(expr)) {
      for (const element of expr.elements) visitArray(element, consume)
    } else if (
      ts.isCallExpression(expr) &&
      ts.isPropertyAccessExpression(expr.expression) &&
      expr.expression.name.text === 'concat'
    ) {
      visitArray(expr.expression.expression, consume)
      for (const arg of expr.arguments) visitArray(arg, consume)
    } else {
      consume(expr)
    }
    active.delete(expr)
  }

  // Keep conditional spreads separate so each pages array stays paired
  // with its own root. Later fields replace earlier ones in each branch.
  const objects = new Set<ts.Expression>()
  function fields(expr: ts.Expression | undefined, input: Fields[]): Fields[] {
    if (!expr || objects.has(expr)) return input
    objects.add(expr)
    let result = input
    if (ts.isParenthesizedExpression(expr)) {
      result = fields(expr.expression, input)
    } else if (ts.isIdentifier(expr)) {
      const binding = resolveBinding(expr)
      result = applyWrites(
        fields(binding.initializer, input),
        writes.get(binding),
      )
    } else if (
      ts.isConditionalExpression(expr) ||
      (ts.isBinaryExpression(expr) &&
        expr.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)
    ) {
      const branches = ts.isConditionalExpression(expr)
        ? [...fields(expr.whenTrue, input), ...fields(expr.whenFalse, input)]
        : [...input, ...fields(expr.right, input)]
      // Equivalent branches (including unrelated spreads) must not multiply.
      const unique = new Map<string, Fields>()
      for (const branch of branches)
        unique.set(pageFields.map(key => branch[key]?.pos).join(','), branch)
      result = [...unique.values()]
    } else if (isAssign(expr)) {
      for (const arg of expr.arguments) result = fields(arg, result)
    } else if (ts.isObjectLiteralExpression(expr)) {
      for (const prop of expr.properties) {
        if (ts.isSpreadAssignment(prop)) {
          result = fields(prop.expression, result)
        } else if (
          (ts.isShorthandPropertyAssignment(prop) ||
            ts.isPropertyAssignment(prop)) &&
          (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) &&
          pageFields.includes(prop.name.text)
        ) {
          const key = prop.name.text
          const value = ts.isShorthandPropertyAssignment(prop)
            ? prop.name
            : prop.initializer
          result = result.map(item => ({ ...item, [key]: value }))
        }
      }
    }
    objects.delete(expr)
    return result
  }

  function applyWrites(result: Fields[], changes?: Write[]) {
    for (const { key, value } of changes ?? []) {
      result = key
        ? result.map(item => ({ ...item, [key]: value }))
        : fields(value, result)
    }
    return result
  }

  function addPages(expr: ts.Expression | undefined, pathPrefix = '') {
    visitArray(expr, value => {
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
      if (pathPrefix && !(pathPrefix === './' && /^\.{1,2}\//.test(value.text)))
        page.pathPrefix = pathPrefix
      // Escapes occupy more source characters than their decoded path.
      if (value.end - offset !== value.text.length + 2)
        page.sourceRange = [
          offset + 1,
          value.end - (value.isUnterminated ? 0 : 1),
        ]
      pages.push(page)
    })
  }

  // Unknown branches must not be dropped like an absent or falsy srcRoot.
  function readRoot(
    expr: ts.Expression | undefined,
    fallback = '',
  ): string | undefined {
    if (
      !expr ||
      expr.kind === ts.SyntaxKind.NullKeyword ||
      expr.kind === ts.SyntaxKind.FalseKeyword ||
      ts.isVoidExpression(expr) ||
      (ts.isNumericLiteral(expr) && Number(expr.text) === 0)
    )
      return fallback
    if (ts.isStringLiteralLike(expr)) return expr.text || fallback
    if (ts.isParenthesizedExpression(expr))
      return readRoot(expr.expression, fallback)
    if (ts.isIdentifier(expr)) {
      const binding = resolveBinding(expr)
      if (expr.text === 'undefined' && binding.unbound) return fallback
      if (!binding.initializer || active.has(expr)) return
      active.add(expr)
      const result = readRoot(binding.initializer, fallback)
      active.delete(expr)
      return result
    }
    if (ts.isConditionalExpression(expr)) {
      const left = readRoot(expr.whenTrue, fallback)
      if (left === readRoot(expr.whenFalse, fallback)) return left
    }
  }

  function addPackage(props: Fields) {
    const root = readRoot(props.root)
    // Match processSubPackage: root is a target name, srcRoot a source directory.
    if (root === undefined || root.startsWith('.')) return
    if (!root && !readRoot(props.tarRoot)) return
    const srcRoot = readRoot(props.srcRoot, root)
    if (srcRoot === undefined) return
    const directory = srcRoot.replace(/^\.\//, '').replace(/\/+$/, '')
    addPages(
      props.pages,
      directory && directory !== '.' ? `./${directory}/` : './',
    )
  }

  const variants = configs.length
    ? configs.flatMap(config => fields(config, [{}]))
    : [{}]
  for (const props of applyWrites(variants, exportWrites)) {
    addPages(props.pages)
    const packages = props.subPackages
    const selected =
      !packages ||
      packages.kind === ts.SyntaxKind.NullKeyword ||
      packages.kind === ts.SyntaxKind.FalseKeyword
        ? props.subpackages
        : packages
    visitArray(selected, item => {
      for (const variant of fields(item, [{}])) addPackage(variant)
    })
  }
  return pages
}
