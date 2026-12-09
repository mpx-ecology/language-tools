import type * as ts from 'typescript'
import { collectIdentifiers } from '../codegen/utils'
import type { MpxCompilerOptions, TextRange } from '../types'
import { getNodeText, getStartEnd } from '../utils/shared'

const tsCheckReg = /^\/\/\s*@ts-(?:no)?check($|\s)/
const tsLineDirectiveReg = /^\/\/\/?\s*@ts-(?:ignore|expect-error)/
const tsBlockDirectiveReg = /^[/*]*\s*@ts-(?:ignore|expect-error)/

type CallExpressionRange = {
  callExp: TextRange
  exp: TextRange
  arg?: TextRange
  typeArg?: TextRange
}

type DefineProp = {
  localName?: TextRange
  name?: TextRange
  type?: TextRange
  modifierType?: TextRange
  runtimeType?: TextRange
  defaultValue?: TextRange
  required?: boolean
  isModel?: boolean
  comments?: TextRange
  // used by component-meta
  argNode?: ts.Expression
}

type DefineProps = CallExpressionRange & {
  name?: string
  destructured?: Map<string, ts.Expression | undefined>
  destructuredRest?: string
  statement: TextRange
  // used by component-meta
  argNode?: ts.Expression
}

type WithDefaults = Omit<CallExpressionRange, 'typeArg'> & {
  // used by component-meta
  argNode?: ts.Expression
  propsRange?: TextRange
  defaultedProps: string[]
}

type DefineSlots = CallExpressionRange & {
  name?: string
  statement: TextRange
}

type DefineExpose = CallExpressionRange & {
  argNode?: ts.Expression
}

type DefineOptions = CallExpressionRange

type OnReactHooksExec = CallExpressionRange & {
  declarationStart: number
  beforeTrailingDirective: boolean
}

type UseTemplateRef = CallExpressionRange & {
  name?: string
}

export interface ScriptSetupRanges
  extends ReturnType<typeof parseScriptSetupRanges> {}

export function parseScriptSetupRanges(
  ts: typeof import('typescript'),
  ast: ts.SourceFile,
  mpxCompilerOptions: MpxCompilerOptions,
) {
  // Reuse this walk for instance-field diagnostics, including aliases and
  // conditional registrations that are not part of template code generation.
  const instanceFieldCalls: {
    node: ts.CallExpression
    conditional: boolean
  }[] = []
  const instanceFieldAliases = new Set<string>()
  const defineProp: DefineProp[] = []
  let defineProps: DefineProps | undefined
  let withDefaults: WithDefaults | undefined
  let defineSlots: DefineSlots | undefined
  let defineExpose: DefineExpose | undefined
  let defineOptions: DefineOptions | undefined
  let onReactHooksExec: OnReactHooksExec | undefined
  const useTemplateRef: UseTemplateRef[] = []
  const useContext: CallExpressionRange[] = []
  const text = ast.text

  const leadingCommentRanges =
    ts.getLeadingCommentRanges(text, 0)?.reverse() ?? []
  const leadingCommentEndOffset =
    leadingCommentRanges.find(range =>
      tsCheckReg.test(text.slice(range.pos, range.end)),
    )?.end ?? 0

  let bindings = parseBindingRanges(ts, ast)
  let localBindingNames: Set<string> | undefined
  let foundNonImportExportNode = false
  let importSectionEndOffset = 0

  ts.forEachChild(ast, node => {
    const isTypeExport =
      (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) &&
      node.modifiers?.some(mod => mod.kind === ts.SyntaxKind.ExportKeyword)
    if (
      !foundNonImportExportNode &&
      !ts.isImportDeclaration(node) &&
      !isTypeExport &&
      !ts.isEmptyStatement(node) &&
      !ts.isImportEqualsDeclaration(node)
    ) {
      const commentRanges = ts.getLeadingCommentRanges(text, node.pos)
      if (commentRanges?.length) {
        const commentRange = commentRanges.sort((a, b) => a.pos - b.pos)[0]
        importSectionEndOffset = commentRange.pos
      } else {
        importSectionEndOffset = getStartEnd(ts, node, ast).start
      }
      foundNonImportExportNode = true
    }
  })
  const setupBodyStart = Math.max(
    importSectionEndOffset,
    leadingCommentEndOffset,
  )
  ts.forEachChild(ast, node => visitNode(node, [ast]))
  // Keep a directive on the last import with the call in the setup body.
  if (onReactHooksExec?.beforeTrailingDirective) {
    importSectionEndOffset = Math.min(
      importSectionEndOffset,
      onReactHooksExec.declarationStart,
    )
  }
  collectUseContext(ast)

  const templateRefNames = new Set(useTemplateRef.map(ref => ref.name))
  bindings = bindings.filter(({ range }) => {
    const name = text.slice(range.start, range.end)
    return !templateRefNames.has(name)
  })

  return {
    leadingCommentEndOffset,
    importSectionEndOffset,
    instanceFieldCalls,
    instanceFieldAliases,
    bindings,
    defineProp,
    defineProps,
    withDefaults,
    defineSlots,
    defineExpose,
    defineOptions,
    onReactHooksExec,
    useTemplateRef,
    useContext,
  }

  function visitNode(node: ts.Node, parents: ts.Node[]) {
    const parent = parents[parents.length - 1]
    if (ts.isCallExpression(node) && !parents.some(ts.isClassLike)) {
      instanceFieldCalls.push({
        node,
        conditional: parents.some(
          parent =>
            ts.isIfStatement(parent) ||
            ts.isSwitchStatement(parent) ||
            ts.isTryStatement(parent) ||
            ts.isIterationStatement(parent, false) ||
            ts.isConditionalExpression(parent) ||
            (ts.isBinaryExpression(parent) &&
              [
                ts.SyntaxKind.AmpersandAmpersandToken,
                ts.SyntaxKind.BarBarToken,
                ts.SyntaxKind.QuestionQuestionToken,
              ].includes(parent.operatorToken.kind)),
        ),
      })
    }
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      ts.isVariableDeclarationList(parent) &&
      parent.flags & ts.NodeFlags.Const &&
      node.initializer &&
      (ts.isIdentifier(node.initializer) ||
        ts.isPropertyAccessExpression(node.initializer))
    ) {
      instanceFieldAliases.add(node.name.text)
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const callText = _getNodeText(node.expression)
      const isDefineModel =
        mpxCompilerOptions.macros.defineModel.includes(callText)
      if (isDefineModel || callText === 'defineProp') {
        let localName: TextRange | undefined
        let propName: ts.Expression | undefined
        let options: ts.Expression | undefined
        let type: TextRange | undefined
        let modifierType: TextRange | undefined
        let runtimeType: TextRange | undefined
        let defaultValue: TextRange | undefined
        let required = false

        if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
          localName = _getStartEnd(parent.name)
        }

        if (node.typeArguments) {
          if (node.typeArguments.length >= 1) {
            type = _getStartEnd(node.typeArguments[0])
          }
          if (node.typeArguments.length >= 2) {
            modifierType = _getStartEnd(node.typeArguments[1])
          }
        }

        if (isDefineModel) {
          if (node.arguments.length >= 2) {
            propName = node.arguments[0]
            options = node.arguments[1]
          } else if (node.arguments.length >= 1) {
            if (ts.isStringLiteralLike(node.arguments[0])) {
              propName = node.arguments[0]
            } else {
              options = node.arguments[0]
            }
          }
        }

        if (options && ts.isObjectLiteralExpression(options)) {
          for (const property of options.properties) {
            if (
              !ts.isPropertyAssignment(property) ||
              !ts.isIdentifier(property.name)
            ) {
              continue
            }
            const text = _getNodeText(property.name)
            if (text === 'type') {
              runtimeType = _getStartEnd(property.initializer)
            } else if (text === 'default') {
              defaultValue = _getStartEnd(property.initializer)
            } else if (
              text === 'required' &&
              property.initializer.kind === ts.SyntaxKind.TrueKeyword
            ) {
              required = true
            }
          }
        }

        let name: TextRange | undefined
        if (propName && ts.isStringLiteralLike(propName)) {
          name = _getStartEnd(propName)
        }

        defineProp.push({
          localName,
          name,
          type,
          modifierType,
          runtimeType,
          defaultValue,
          required,
          isModel: isDefineModel,
          comments: getClosestMultiLineCommentRange(ts, node, parents, ast),
          argNode: options,
        })
      } else if (isPropsMacro('defineProps', callText)) {
        defineProps = {
          ...parseCallExpressionAssignment(node, parent),
          statement: getStatementRange(ts, parents, node, ast),
          argNode: node.arguments[0],
        }
        if (
          ts.isVariableDeclaration(parent) &&
          ts.isObjectBindingPattern(parent.name)
        ) {
          defineProps.destructured = new Map()
          const identifiers = collectIdentifiers(ts, parent.name, [])
          for (const { id, isRest, initializer } of identifiers) {
            const name = _getNodeText(id)
            if (isRest) {
              defineProps.destructuredRest = name
            } else {
              defineProps.destructured.set(name, initializer)
            }
          }
        } else if (
          ts.isCallExpression(parent) &&
          isPropsMacro('withDefaults', _getNodeText(parent.expression))
        ) {
          const grand = parents.at(-2)
          if (grand && ts.isVariableDeclaration(grand)) {
            defineProps.name = _getNodeText(grand.name)
          }
        }
      } else if (isPropsMacro('withDefaults', callText)) {
        const [props, arg] = node.arguments
        const unwrappedProps = unwrapParentheses(props)
        withDefaults = {
          callExp: _getStartEnd(node),
          exp: _getStartEnd(node.expression),
          arg: arg ? _getStartEnd(arg) : undefined,
          argNode: arg,
          propsRange: unwrappedProps ? _getStartEnd(unwrappedProps) : undefined,
          defaultedProps: getDefaultedProps(arg),
        }
      } else if (mpxCompilerOptions.macros.defineSlots.includes(callText)) {
        defineSlots = {
          ...parseCallExpressionAssignment(node, parent),
          statement: getStatementRange(ts, parents, node, ast),
        }
      } else if (mpxCompilerOptions.macros.defineExpose.includes(callText)) {
        defineExpose = {
          ...parseCallExpression(node),
          argNode: node.arguments[0],
        }
      } else if (
        mpxCompilerOptions.macros.defineOptions.includes(callText) &&
        node.arguments.length
        // ts.isObjectLiteralExpression(node.arguments[0])
      ) {
        defineOptions = parseCallExpression(node)
      } else if (
        mpxCompilerOptions.composables.useTemplateRef.includes(callText) &&
        !node.typeArguments?.length
      ) {
        useTemplateRef.push(parseCallExpressionAssignment(node, parent))
      } else if (
        mpxCompilerOptions.reactHooks.includes(callText) &&
        node.arguments.length
        // ts.isArrowFunction(node.arguments[0])
      ) {
        const res = parseCallExpression(node)
        if (res.arg) {
          const isTopLevelStatement =
            parents.length === 2 && ts.isExpressionStatement(parent)
          const statementStart = parent.getFullStart()
          const trailingDirective =
            isTopLevelStatement && statementStart > 0
              ? getTrailingDiagnosticDirective(statementStart)
              : undefined
          const leadingComment = isTopLevelStatement
            ? ts
                .getLeadingCommentRanges(text, statementStart)
                ?.find(range => range.pos >= setupBodyStart)
            : undefined
          // Keep TypeScript directives immediately before the registration.
          onReactHooksExec = {
            ...res,
            declarationStart:
              trailingDirective?.pos ??
              leadingComment?.pos ??
              res.callExp.start,
            beforeTrailingDirective: !!trailingDirective,
          }
        }
      }
    }

    ts.forEachChild(node, child => {
      if (ts.isFunctionLike(node)) {
        return
      }
      parents.push(node)
      visitNode(child, parents)
      parents.pop()
    })
  }

  function getDefaultedProps(arg: ts.Expression | undefined) {
    const defaults = unwrapParentheses(arg)
    if (!defaults || !ts.isObjectLiteralExpression(defaults)) return []

    const names: string[] = []
    for (const property of defaults.properties) {
      // Mpx only emits defaults from identifier assignments in a static object.
      if (ts.isMethodDeclaration(property) || ts.isAccessor(property)) continue
      if (
        (!ts.isPropertyAssignment(property) &&
          !ts.isShorthandPropertyAssignment(property)) ||
        ts.isComputedPropertyName(property.name)
      ) {
        return []
      }
      if (ts.isIdentifier(property.name)) names.push(property.name.text)
    }
    return names
  }

  function unwrapParentheses(expression: ts.Expression | undefined) {
    while (expression && ts.isParenthesizedExpression(expression)) {
      expression = expression.expression
    }
    return expression
  }

  function getTrailingDiagnosticDirective(start: number) {
    return ts
      .getTrailingCommentRanges(text, start)
      ?.find(({ pos, end, kind }) => {
        const comment = text.slice(pos, end)
        if (kind === ts.SyntaxKind.SingleLineCommentTrivia) {
          return tsLineDirectiveReg.test(comment)
        }
        // TypeScript reads directives on the last line of a block comment.
        const lastLine = comment.split(/\r\n?|\n|\u2028|\u2029/).at(-1)!
        return tsBlockDirectiveReg.test(lastLine.trimStart())
      })
  }

  function parseCallExpression(node: ts.CallExpression) {
    return {
      callExp: _getStartEnd(node),
      exp: _getStartEnd(node.expression),
      arg: node.arguments.length ? _getStartEnd(node.arguments[0]) : undefined,
      typeArg: node.typeArguments?.length
        ? _getStartEnd(node.typeArguments[0])
        : undefined,
    }
  }

  function collectUseContext(node: ts.Node, shadowed = false) {
    if (ts.isBlock(node)) {
      shadowed ||= node.statements.some(declaresUseContext)
    } else if (ts.isFunctionLike(node)) {
      shadowed ||= node.parameters.some(parameter =>
        bindsUseContext(parameter.name),
      )
      shadowed ||=
        (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) &&
        !!node.name &&
        ts.isIdentifier(node.name) &&
        node.name.text === 'useContext'
      shadowed ||= hasHoistedUseContext(node)
    } else if (ts.isCatchClause(node)) {
      shadowed ||=
        !!node.variableDeclaration &&
        bindsUseContext(node.variableDeclaration.name)
    } else if (
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node)
    ) {
      shadowed ||=
        !!node.initializer &&
        ts.isVariableDeclarationList(node.initializer) &&
        node.initializer.declarations.some(declaration =>
          bindsUseContext(declaration.name),
        )
    } else if (ts.isCaseBlock(node)) {
      shadowed ||= node.clauses.some(clause =>
        clause.statements.some(declaresUseContext),
      )
    }
    if (
      !shadowed &&
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'useContext'
    ) {
      useContext.push(parseCallExpression(node))
    }
    ts.forEachChild(node, child => collectUseContext(child, shadowed))
  }

  function bindsUseContext(name: ts.BindingName): boolean {
    return ts.isIdentifier(name)
      ? name.text === 'useContext'
      : name.elements.some(
          element =>
            ts.isBindingElement(element) && bindsUseContext(element.name),
        )
  }

  function declaresUseContext(node: ts.Node): boolean {
    if (ts.isVariableStatement(node)) {
      return node.declarationList.declarations.some(declaration =>
        bindsUseContext(declaration.name),
      )
    }
    return (
      (ts.isFunctionDeclaration(node) ||
        ts.isClassDeclaration(node) ||
        ts.isEnumDeclaration(node)) &&
      node.name?.text === 'useContext'
    )
  }

  function hasHoistedUseContext(scope: ts.Node): boolean {
    let found = false
    ts.forEachChild(scope, visit)
    return found
    function visit(node: ts.Node) {
      if (
        found ||
        ts.isFunctionLike(node) ||
        ts.isClassLike(node) ||
        ts.isModuleDeclaration(node)
      )
        return
      if (
        ts.isVariableDeclarationList(node) &&
        !(node.flags & ts.NodeFlags.BlockScoped)
      ) {
        found ||= node.declarations.some(declaration =>
          bindsUseContext(declaration.name),
        )
      }
      ts.forEachChild(node, visit)
    }
  }

  function isPropsMacro(macro: 'defineProps' | 'withDefaults', name: string) {
    // Mpx reserves the canonical names. A configured alias with a local runtime
    // or type-only binding is an ordinary symbol, not component props metadata.
    if (!mpxCompilerOptions.macros[macro].includes(name)) return false
    if (name === macro) return true
    localBindingNames ??= new Set(
      parseBindingRanges(ts, ast, true).map(({ range }) =>
        text.slice(range.start, range.end),
      ),
    )
    return !localBindingNames.has(name)
  }

  function parseCallExpressionAssignment(
    node: ts.CallExpression,
    parent: ts.Node,
  ) {
    return {
      name: ts.isVariableDeclaration(parent)
        ? _getNodeText(parent.name)
        : undefined,
      ...parseCallExpression(node),
    }
  }

  function _getStartEnd(node: ts.Node) {
    return getStartEnd(ts, node, ast)
  }

  function _getNodeText(node: ts.Node) {
    return getNodeText(ts, node, ast)
  }
}

export function parseBindingRanges(
  ts: typeof import('typescript'),
  ast: ts.SourceFile,
  includeTypeOnlyImports = false,
) {
  const bindings: {
    range: TextRange
    moduleName?: string
    isDefaultImport?: boolean
    isNamespace?: boolean
  }[] = []

  ts.forEachChild(ast, node => {
    if (ts.isVariableStatement(node)) {
      for (const decl of node.declarationList.declarations) {
        const vars = _findBindingVars(decl.name)
        bindings.push(...vars.map(range => ({ range })))
      }
    } else if (ts.isFunctionDeclaration(node)) {
      if (node.name && ts.isIdentifier(node.name)) {
        bindings.push({
          range: _getStartEnd(node.name),
        })
      }
    } else if (ts.isClassDeclaration(node)) {
      if (node.name) {
        bindings.push({
          range: _getStartEnd(node.name),
        })
      }
    } else if (ts.isEnumDeclaration(node)) {
      bindings.push({
        range: _getStartEnd(node.name),
      })
    } else if (
      (ts.isModuleDeclaration(node) && ts.isIdentifier(node.name)) ||
      (ts.isImportEqualsDeclaration(node) &&
        (includeTypeOnlyImports || !node.isTypeOnly))
    ) {
      bindings.push({ range: _getStartEnd(node.name) })
    }

    if (ts.isImportDeclaration(node)) {
      const moduleName = _getNodeText(node.moduleSpecifier).slice(1, -1)

      if (
        node.importClause &&
        (includeTypeOnlyImports || !node.importClause.isTypeOnly)
      ) {
        const { name, namedBindings } = node.importClause

        if (name) {
          bindings.push({
            range: _getStartEnd(name),
            moduleName,
            isDefaultImport: true,
          })
        }
        if (namedBindings) {
          if (ts.isNamedImports(namedBindings)) {
            for (const element of namedBindings.elements) {
              if (element.isTypeOnly && !includeTypeOnlyImports) {
                continue
              }
              bindings.push({
                range: _getStartEnd(element.name),
                moduleName,
                isDefaultImport: element.propertyName?.text === 'default',
              })
            }
          } else {
            bindings.push({
              range: _getStartEnd(namedBindings.name),
              moduleName,
              isNamespace: true,
            })
          }
        }
      }
    }
    if (!ts.isVariableStatement(node)) {
      collectHoistedBindings(node)
    }
  })

  return bindings

  function _getStartEnd(node: ts.Node) {
    return getStartEnd(ts, node, ast)
  }

  function _getNodeText(node: ts.Node) {
    return getNodeText(ts, node, ast)
  }

  function _findBindingVars(left: ts.BindingName) {
    return findBindingVars(ts, left, ast)
  }

  function collectHoistedBindings(node: ts.Node) {
    // var escapes statement blocks, but functions, classes (including static
    // blocks), and namespaces have their own scopes.
    if (
      ts.isFunctionLike(node) ||
      ts.isClassLike(node) ||
      ts.isModuleDeclaration(node)
    ) {
      return
    }
    if (
      ts.isVariableDeclarationList(node) &&
      !(node.flags & ts.NodeFlags.BlockScoped)
    ) {
      for (const declaration of node.declarations) {
        bindings.push(
          ..._findBindingVars(declaration.name).map(range => ({ range })),
        )
      }
      return
    }
    ts.forEachChild(node, collectHoistedBindings)
  }
}

function findBindingVars(
  ts: typeof import('typescript'),
  left: ts.BindingName,
  ast: ts.SourceFile,
) {
  const vars: TextRange[] = []
  worker(left)
  return vars
  function worker(node: ts.Node) {
    if (ts.isIdentifier(node)) {
      vars.push(getStartEnd(ts, node, ast))
    }
    // { ? } = ...
    // [ ? ] = ...
    else if (
      ts.isObjectBindingPattern(node) ||
      ts.isArrayBindingPattern(node)
    ) {
      for (const property of node.elements) {
        if (ts.isBindingElement(property)) {
          worker(property.name)
        }
      }
    }
    // { foo: ? } = ...
    else if (ts.isPropertyAssignment(node)) {
      worker(node.initializer)
    }
    // { foo } = ...
    else if (ts.isShorthandPropertyAssignment(node)) {
      vars.push(getStartEnd(ts, node.name, ast))
    }
    // { ...? } = ...
    // [ ...? ] = ...
    else if (ts.isSpreadAssignment(node) || ts.isSpreadElement(node)) {
      worker(node.expression)
    }
  }
}

function getStatementRange(
  ts: typeof import('typescript'),
  parents: ts.Node[],
  node: ts.Node,
  ast: ts.SourceFile,
) {
  let statementRange: TextRange | undefined
  for (let i = parents.length - 1; i >= 0; i--) {
    if (ts.isStatement(parents[i])) {
      const statement = parents[i]
      ts.forEachChild(statement, child => {
        const range = getStartEnd(ts, child, ast)
        statementRange ??= range
        statementRange.end = range.end
      })
      break
    }
  }
  if (!statementRange) {
    statementRange = getStartEnd(ts, node, ast)
  }
  return statementRange
}

function getClosestMultiLineCommentRange(
  ts: typeof import('typescript'),
  node: ts.Node,
  parents: ts.Node[],
  ast: ts.SourceFile,
) {
  for (let i = parents.length - 1; i >= 0; i--) {
    if (ts.isStatement(node)) {
      break
    }
    node = parents[i]
  }
  const comment = ts
    .getLeadingCommentRanges(ast.text, node.pos)
    ?.reverse()
    .find(
      range =>
        range.kind === (3 satisfies ts.SyntaxKind.MultiLineCommentTrivia),
    )

  if (comment) {
    return {
      start: comment.pos,
      end: comment.end,
    }
  }
}
