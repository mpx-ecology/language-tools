import type * as ts from 'typescript'
import type { ScriptRanges } from '../../parsers/scriptRanges'
import type { ScriptSetupRanges } from '../../parsers/scriptSetupRanges'
import type {
  Code,
  MpxCodeInformation,
  MpxCompilerOptions,
  Sfc,
} from '../../types'
import type { TemplateCodegenContext } from '../template/context'

import * as path from 'path-browserify'
import { generateSrc } from './src'
import { generateTemplate } from './template'
import { codeFeatures } from '../codeFeatures'
import { generateComponentSelf } from './componentSelf'
import { generateTemplateRefs } from './templateRefs'
import { generateJsonComponents } from './jsonUsingComponents'
import {
  endOfLine,
  generateDefineComponent,
  generateSfcBlockSection,
  newLine,
  wrapWith,
} from '../utils'
import { generateGlobalTypes, getGlobalTypesFileName } from '../globalTypes'
import { ScriptCodegenContext, createScriptCodegenContext } from './context'
import { generateScriptSetup, generateScriptSetupImports } from './scriptSetup'

export interface ScriptCodegenOptions {
  ts: typeof ts
  compilerOptions: ts.CompilerOptions
  mpxCompilerOptions: MpxCompilerOptions
  sfc: Sfc
  fileName: string
  lang: string
  scriptRanges: ScriptRanges | undefined
  scriptSetupRanges: ScriptSetupRanges | undefined
  scriptSetupImportComponentNames: Set<string>
  templateCodegen: (TemplateCodegenContext & { codes: Code[] }) | undefined
  destructuredPropNames: Set<string>
  templateRefNames: Set<string>
  appendGlobalTypes: boolean
}

const OptionsComponentCtor = {
  Component: 'DefineComponent',
  Page: 'DefinePage',
} as const

const defaultReferenceFeatures: MpxCodeInformation = {
  ...codeFeatures.all,
  verification: {
    // Only a named export list forbids globals (2661) and JS typedefs
    // (18043). Both are valid as the source's bare default export.
    shouldReport: (_source, code) =>
      Number(code) !== 2661 && Number(code) !== 18043,
  },
}

const defaultTokenFeatures: MpxCodeInformation = {
  semantic: true,
  ...codeFeatures.navigationWithoutRename,
}

const defaultValueReadFeatures: MpxCodeInformation = {
  verification: {
    // An export list doesn't read a value. Check the original evaluation
    // point for uninitialized variables, classes and enums.
    shouldReport: (_source, code) =>
      [2448, 2449, 2450, 2454].includes(Number(code)),
  },
}

const defaultExportCheckFeatures: MpxCodeInformation = {
  verification: {
    // Preserve verbatimModuleSyntax/isolatedModules diagnostics for bare
    // default export references while suppressing TS2528 against __VLS_self.
    shouldReport: (_source, code) => [1284, 1285, 1292].includes(Number(code)),
  },
}

function getUnusedScriptName(options: ScriptCodegenOptions, name: string) {
  const used = new Set<string>()
  for (const block of [options.sfc.script, options.sfc.scriptSetup]) {
    if (block && (block.content.includes(name) || block.content.includes('\\')))
      visit(block.ast)
  }
  while (used.has(name)) name += '_'
  return name
  function visit(node: ts.Node) {
    if (options.ts.isIdentifier(node) || options.ts.isStringLiteralLike(node))
      used.add(node.text)
    else options.ts.forEachChild(node, visit)
  }
}

export function* generateScript(
  options: ScriptCodegenOptions,
): Generator<Code, ScriptCodegenContext> {
  const ctx = createScriptCodegenContext(options)

  if (options.mpxCompilerOptions.__setupedGlobalTypes) {
    const globalTypes = options.mpxCompilerOptions.__setupedGlobalTypes
    if (typeof globalTypes === 'object') {
      let relativePath = path.relative(
        path.dirname(options.fileName),
        globalTypes.absolutePath,
      )
      if (
        relativePath !== globalTypes.absolutePath &&
        !relativePath.startsWith('./') &&
        !relativePath.startsWith('../')
      ) {
        relativePath = './' + relativePath
      }
      yield `/// <reference path="${relativePath}" />${newLine}`
    } else {
      yield `/// <reference path=".mpx-global-types/${getGlobalTypesFileName(options.mpxCompilerOptions)}" />${newLine}`
    }
  } else {
    yield `/* mpx_reference_placeholder */${newLine}`
  }

  yield `/// <reference types="miniprogram-api-typings" />${newLine}`

  if (options.sfc.script?.src) {
    yield* generateSrc(options.sfc.script.src)
  }
  if (options.sfc.scriptSetup && options.scriptSetupRanges) {
    yield* generateScriptSetupImports(
      options.sfc.scriptSetup,
      options.scriptSetupRanges,
    )
  }
  // Keep JSON path completion imports near the real import section so the
  // generated script layout stays close to vue-language-tools.
  yield* generateJsonComponents(options)
  yield* generateTemplateRefs(options)
  if (options.sfc.script && options.scriptRanges) {
    const script = options.sfc.script
    const { createComponentObj, defaultExport } = options.scriptRanges
    const userDefaultExport = defaultExport
      ? getUnusedScriptName(options, '__MPX_VLS_exportDefault')
      : ''
    const section = (start = 0, end = script.content.length) =>
      generateScriptBlockSection(
        script,
        defaultExport,
        userDefaultExport,
        start,
        end,
      )
    if (defaultExport)
      yield* generateDefaultExportTokenViews(
        script,
        defaultExport,
        options.fileName,
      )
    if (defaultExport?.localName) {
      yield `export${defaultExport.typeOnly ? ' type' : ''} { ${defaultExport.localName} as ${userDefaultExport} }${endOfLine}`
    }
    const isCreateComponentRawObject =
      createComponentObj &&
      script.content[createComponentObj.expression.start] === '{'
    const setup =
      options.sfc.scriptSetup && options.scriptSetupRanges
        ? generateScriptSetup(
            options,
            ctx,
            options.sfc.scriptSetup,
            options.scriptSetupRanges,
          )
        : undefined
    const setupResult = setup
      ? getUnusedScriptName(options, '__VLS_setupResult')
      : ''
    if (setup && createComponentObj) {
      // An empty argument spread captures setup without changing the constructor's
      // arguments or the contextual type of the original options literal.
      yield `let ${setupResult}${endOfLine}`
      yield* section(0, createComponentObj.expression.end)
      yield `, ...(${setupResult} = `
      yield* setup
      yield options.lang === 'js'
        ? ', /** @type {[]} */ ([]))'
        : ', [] as const)'
      yield* section(createComponentObj.expression.end)
    } else {
      yield* section()
    }
    yield* generateScriptSectionPartiallyEnding(
      script.name,
      script.content.length,
      setup ? '#3632/both' : '#3632/script',
    )
    if (setup) {
      if (!createComponentObj) {
        yield `const ${setupResult} = `
        yield* setup
        yield endOfLine
      }
      yield `const __VLS_self = {} as Awaited<typeof ${setupResult}>${endOfLine}`
    } else if (createComponentObj && isCreateComponentRawObject) {
      // Capture the source options before applying Mpx's constrained inference.
      // This keeps IDE metadata available if the strict instance collapses.
      yield `const __VLS_rawOptions = __MPX_VLS_CaptureOptions(`
      yield* generateDefineComponent(
        script,
        createComponentObj.expression.start,
        createComponentObj.expression.end,
        {
          ...codeFeatures.all,
          verification: false, // 避免重复报错
          semantic: false, // 避免同一源码区间产生两套语义信息
        },
      )
      yield `)${endOfLine}`
      yield `const __VLS_defineComponent = ${OptionsComponentCtor[createComponentObj.ctor]}(__VLS_rawOptions)${endOfLine}`
      yield `const __VLS_rawProperties = __MPX_VLS_GetRawProperties(__VLS_rawOptions)${endOfLine}`
      yield `const __VLS_templateContext = __MPX_VLS_GetTemplateContext(__VLS_rawOptions)${endOfLine}`
    }
  } else if (options.sfc.scriptSetup && options.scriptSetupRanges) {
    yield* generateScriptSetup(
      options,
      ctx,
      options.sfc.scriptSetup,
      options.scriptSetupRanges,
    )
  }

  if (options.sfc.scriptSetup) {
    yield* generateScriptSectionPartiallyEnding(
      options.sfc.scriptSetup.name,
      options.sfc.scriptSetup.content.length,
      '#4569/main',
      ';',
    )
  }

  if (!ctx.generatedTemplate) {
    yield* generateTemplate(options, ctx)
    yield* generateComponentSelf(options)
  }
  if (!options.scriptRanges?.conflictingDefaults) {
    yield `export default __VLS_self${endOfLine}`
    if (
      options.sfc.script &&
      options.scriptRanges?.defaultExport &&
      (options.compilerOptions.verbatimModuleSyntax ||
        options.compilerOptions.isolatedModules)
    ) {
      for (const range of options.scriptRanges.defaultExport.ranges) {
        if (
          range.kind !== 'aliasReference' ||
          hasPrecedingCommentDirective(options.sfc.script.ast, range.start)
        )
          continue
        yield 'export default '
        yield generateSfcBlockSection(
          options.sfc.script,
          range.start,
          range.end,
          defaultExportCheckFeatures,
        )
        yield endOfLine
      }
    }
  }

  yield* ctx.localTypes.generate([...ctx.localTypes.getUsedNames()])
  if (options.appendGlobalTypes) {
    yield generateGlobalTypes(options.mpxCompilerOptions)
  }

  if (options.sfc.scriptSetup) {
    yield [
      '',
      'scriptSetup',
      options.sfc.scriptSetup.content.length,
      codeFeatures.verification,
    ]
  }

  return ctx
}

// Only the export syntax changes. The expression, declaration and other
// specifiers retain the same source mappings as the rest of the user script.
function* generateScriptBlockSection(
  script: NonNullable<Sfc['script']>,
  defaultExport: ScriptRanges['defaultExport'],
  name: string,
  start = 0,
  end = script.content.length,
): Generator<Code> {
  for (const range of defaultExport?.ranges ?? []) {
    if (range.start < start || range.end > end) continue
    yield generateSfcBlockSection(script, start, range.start, codeFeatures.all)
    switch (range.kind) {
      case 'assignment':
        yield 'const '
        // checkJs attaches an export's JSDoc assignment error to this name.
        yield* wrapWith(
          range.expression.start,
          range.expression.end,
          script.name,
          codeFeatures.verification,
          name,
        )
        yield ' ='
        break
      case 'anonymousName':
        yield ` ${name}`
        break
      case 'exportName':
        yield ' '
        yield* wrapWith(
          range.start,
          range.end,
          script.name,
          codeFeatures.verification,
          name,
        )
        yield ' '
        break
      case 'defaultModifier':
      case 'modifier':
        yield ' '
        break
      case 'shorthand':
        yield ` as ${name}`
        break
      case 'aliasStart':
        yield '{'
        break
      case 'aliasReference':
        yield ' '
        yield generateSfcBlockSection(
          script,
          range.start,
          range.end,
          defaultReferenceFeatures,
        )
        yield ` as ${name} }; void `
        yield generateSfcBlockSection(
          script,
          range.start,
          range.end,
          defaultValueReadFeatures,
        )
        yield ';'
        break
    }
    start = range.end
  }
  yield generateSfcBlockSection(script, start, end, codeFeatures.all)
}

function* generateDefaultExportTokenViews(
  script: NonNullable<Sfc['script']>,
  defaultExport: NonNullable<ScriptRanges['defaultExport']>,
  fileName: string,
): Generator<Code> {
  for (const range of defaultExport.ranges) {
    if (range.kind !== 'exportName' && range.kind !== 'defaultModifier')
      continue
    // The editor needs a real default alias to display its source name and
    // follow the target. This private ambient module is never imported.
    yield `// @ts-ignore: editor-only module has no physical module to augment${newLine}`
    const moduleName =
      './' + path.basename(fileName) + '?script-export=' + range.start
    yield `declare module ${JSON.stringify(moduleName)} {${newLine}`
    if (range.kind === 'exportName') {
      yield script.content.slice(range.statement.start, range.start)
      yield generateSfcBlockSection(
        script,
        range.start,
        range.end,
        defaultTokenFeatures,
      )
      yield script.content.slice(range.end, range.statement.end)
    } else {
      yield `export${defaultExport.typeOnly ? ' type' : ''} { ${range.localName} as `
      yield generateSfcBlockSection(script, range.start, range.end, {
        ...defaultTokenFeatures,
        // The declaration's default modifier is a keyword, not an alias token.
        semantic: { shouldHighlight: () => false },
      })
      yield ' }'
    }
    yield `${endOfLine}}${newLine}`
  }
}

/**
 * 用 debuggger 作为 script 部分的默认分隔符
 * 可以正常拦截非正常结束部分的报错
 * eg:
 * <script>
 * const a =
 *       ^ Expression expected.ts-plugin(1109)
 * </script>
 */
export function* generateScriptSectionPartiallyEnding(
  source: string,
  end: number,
  mark: string,
  delimiter = 'debugger',
): Generator<Code> {
  yield newLine
  yield ['', source, end, codeFeatures.verification]
  yield delimiter
  yield ['', source, end, codeFeatures.verification]
  yield `/* PartiallyEnd: ${mark} */${newLine}`
}

function hasPrecedingCommentDirective(ast: ts.SourceFile, pos: number) {
  const directives = (
    ast as ts.SourceFile & {
      commentDirectives?: readonly { range: ts.TextRange }[]
    }
  ).commentDirectives
  if (!directives?.length) return false
  const directiveLines = new Set(
    directives.map(d => ast.getLineAndCharacterOfPosition(d.range.end).line),
  )
  let line = ast.getLineAndCharacterOfPosition(pos).line - 1
  while (line >= 0) {
    if (directiveLines.has(line)) return true
    const lineStart = ast.getPositionOfLineAndCharacter(line, 0)
    const lineEnd = ast.getPositionOfLineAndCharacter(line + 1, 0)
    const lineText = ast.text.slice(lineStart, lineEnd).trim()
    if (lineText !== '' && !lineText.startsWith('//')) return false
    line--
  }
  return false
}
