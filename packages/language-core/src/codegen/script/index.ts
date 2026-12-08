import type * as ts from 'typescript'
import type { ScriptRanges } from '../../parsers/scriptRanges'
import type { ScriptSetupRanges } from '../../parsers/scriptSetupRanges'
import type { Code, MpxCompilerOptions, Sfc } from '../../types'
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

const userDefaultExport = '__MPX_VLS_exportDefault'
const defaultExportReplacements = {
  assignment: `const ${userDefaultExport} =`,
  modifier: '',
  anonymousName: ` ${userDefaultExport}`,
  exportName: userDefaultExport,
  shorthand: ` as ${userDefaultExport}`,
  aliasStart: '{',
  aliasEnd: ` as ${userDefaultExport} }`,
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
    if (defaultExport?.localName) {
      yield `export${defaultExport.typeOnly ? ' type' : ''} { ${defaultExport.localName} as ${userDefaultExport} }${endOfLine}`
    }
    const isCreateComponentRawObject =
      createComponentObj &&
      script.content[createComponentObj.expression.start] === '{'
    if (options.sfc.scriptSetup && options.scriptSetupRanges) {
      if (createComponentObj) {
        yield* generateScriptBlockSection(
          script,
          defaultExport,
          0,
          createComponentObj.expression.start,
        )
        yield* generateScriptSetup(
          options,
          ctx,
          options.sfc.scriptSetup,
          options.scriptSetupRanges,
        )
        yield* generateScriptBlockSection(
          script,
          defaultExport,
          createComponentObj.expression.end,
        )
        yield newLine
      } else {
        yield* generateScriptBlockSection(script, defaultExport)
        yield* generateScriptSectionPartiallyEnding(
          script.name,
          script.content.length,
          '#3632/both',
        )
        yield* generateScriptSetup(
          options,
          ctx,
          options.sfc.scriptSetup,
          options.scriptSetupRanges,
        )
      }
    } else if (createComponentObj && isCreateComponentRawObject) {
      // raw script
      yield* generateScriptBlockSection(script, defaultExport)
      yield newLine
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
    } else {
      yield* generateScriptBlockSection(script, defaultExport)
      yield* generateScriptSectionPartiallyEnding(
        script.name,
        script.content.length,
        '#3632/script',
      )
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
  start = 0,
  end = script.content.length,
): Generator<Code> {
  for (const range of defaultExport?.ranges ?? []) {
    if (range.start < start || range.end > end) continue
    yield generateSfcBlockSection(script, start, range.start, codeFeatures.all)
    yield defaultExportReplacements[range.kind]
    start = range.end
  }
  yield generateSfcBlockSection(script, start, end, codeFeatures.all)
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
