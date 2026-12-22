import type { CodeInformation } from '@volar/language-core'
import type * as CompilerDOM from '@vue/compiler-dom'
import type { SFCParseResult } from '@vue/compiler-sfc'
import type { Segment } from 'muggle-string'
import type * as ts from 'typescript'
import type { MpxEmbeddedCode } from './virtualFile/embeddedFile'

export type { SFCParseResult } from '@vue/compiler-sfc'
export type RawMpxCompilerOptions = Partial<
  Omit<MpxCompilerOptions, 'plugins'>
> & {
  strictTemplates?: boolean
  plugins?: string[]
}
export { MpxEmbeddedCode }

export interface MpxCodeInformation extends CodeInformation {
  __combineOffset?: number
  __linkedToken?: symbol
}

export type Code = Segment<MpxCodeInformation>

export interface MpxCompilerOptions {
  lib: string
  extensions: string[]
  petiteMpxExtensions: string[]
  strictSlotChildren: boolean
  strictWxModel: boolean
  checkUnknownProps: boolean
  checkUnknownEvents: boolean
  checkUnknownDirectives: boolean
  checkUnknownComponents: boolean
  inferComponentDollarEl: boolean
  inferComponentDollarRefs: boolean
  inferTemplateDollarRefs: boolean
  inferTemplateDollarSlots: boolean
  skipTemplateCheck: boolean
  fallthroughAttributes: boolean
  fallthroughComponentNames: string[]
  dataAttributes: string[]
  htmlAttributes: string[]
  optionsWrapper: [string, string] | []
  optionsComponentCtor: string[]
  optionsPageCtor: string[]
  reactHooks: string[]
  templateGlobalDefs: string[]
  macros: {
    defineProps: string[]
    defineSlots: string[]
    defineExpose: string[]
    defineModel: string[]
    defineOptions: string[]
    withDefaults: string[]
  }
  composables: {
    useTemplateRef: string[]
  }
  plugins: MpxLanguagePlugin[]

  // experimental
  experimentalDefinePropProposal: false
  experimentalResolveStyleCssClasses: 'scoped' | 'always' | 'never'
  experimentalModelPropName: Record<
    string,
    Record<string, boolean | Record<string, string> | Record<string, string>[]>
  >

  // internal
  __setupedGlobalTypes?:
    | true
    | {
        absolutePath: string
      }
}

export type MpxLanguagePluginReturn = {
  name?: string
  order?: number
  requiredCompilerOptions?: string[]
  getLanguageId?(fileName: string): string | undefined
  isValidFile?(fileName: string, languageId: string): boolean
  parseSFC?(
    fileName: string,
    languageId: string,
    content: string,
  ): SFCParseResult | undefined
  updateSFC?(
    oldResult: SFCParseResult,
    textChange: { start: number; end: number; newText: string },
  ): SFCParseResult | undefined
  resolveTemplateCompilerOptions?(
    options: CompilerDOM.CompilerOptions,
  ): CompilerDOM.CompilerOptions
  compileSFCScript?(lang: string, script: string): ts.SourceFile | undefined
  compileSFCTemplate?(
    lang: string,
    template: string,
    options: CompilerDOM.CompilerOptions,
  ): CompilerDOM.CodegenResult | undefined
  updateSFCTemplate?(
    oldResult: CompilerDOM.CodegenResult,
    textChange: { start: number; end: number; newText: string },
  ): CompilerDOM.CodegenResult | undefined
  compileSFCJson?(lang: string, json: string): ts.SourceFile | undefined
  getEmbeddedCodes?(fileName: string, sfc: Sfc): { id: string; lang: string }[]
  resolveEmbeddedCode?(
    fileName: string,
    sfc: Sfc,
    embeddedFile: MpxEmbeddedCode,
  ): void
  getExternalDependencyVersion?(fileName: string): number
  /** Release per-file state when its owning virtual file is removed. */
  disposeFile?(fileName: string): void
  /** Release project resources, including projects without dependency watching. */
  dispose?(): void
  resolveUsingComponentsPath?(
    usingComponentsPath: SfcJsonBlockUsingComponents,
    uri: string,
  ): SfcJsonBlockResolvedUsingComponents
  resolvePagesPath?(
    pagesPath: SfcJsonBlockPages,
    uri: string,
  ): SfcJsonBlockResolvedPages
}

export type MpxLanguagePlugin = (ctx: {
  modules: {
    typescript: typeof ts
    '@vue/compiler-dom': typeof CompilerDOM
  }
  compilerOptions: ts.CompilerOptions
  mpxCompilerOptions: MpxCompilerOptions
  serviceScriptOnly?: boolean
  onExternalDependencyChange?: (fileName: string) => void
  getComponentFileStats?():
    | Map<string, import('node:fs').Stats | undefined>
    | undefined
}) => MpxLanguagePluginReturn | MpxLanguagePluginReturn[]

export interface SfcBlock {
  name: string
  start: number
  end: number
  startTagEnd: number
  endTagStart: number
  lang: string
  content: string
  attrs: Record<string, string | true>
}

export type SfcBlockAttr =
  | true
  | {
      text: string
      offset: number
      quotes: boolean
    }

export interface UsingComponentInfo {
  text: string
  // Legacy node start (the opening quote for a statically resolved string).
  offset: number
  nameOffset: number
  // Exact source span for unquoted expressions; do not apply quote padding.
  sourceRange?: [start: number, end: number]
}
export interface ResolvedUsingComponentInfo extends UsingComponentInfo {
  realFilename?: string
  /** Platform suffix of the actual candidate file; not an active IDE platform. */
  mode?: string
}
export type SfcJsonBlockUsingComponents = Map<string, UsingComponentInfo[]>
export type SfcJsonBlockResolvedUsingComponents = {
  result: Map<string, ResolvedUsingComponentInfo[]>
  errors: UsingComponentInfo[]
}

export type SfcJsonBlockPages = (UsingComponentInfo & {
  /** App-relative subpackage directory, outside the source literal. */
  pathPrefix?: string
})[]
export type SfcJsonBlockResolvedPages = {
  result: ResolvedUsingComponentInfo[]
  errors: UsingComponentInfo[]
  /** External page imports use a module directory or '' for the original specifier. */
  completionPrefixes?: Map<SfcJsonBlockPages[number], string>
}

export interface Sfc {
  /** Registered JSON components visible to this file; local entries override application entries. */
  usingComponents?: SfcJsonBlockUsingComponents
  resolvedUsingComponents?: SfcJsonBlockResolvedUsingComponents
  application?: { fileName: string; json: NonNullable<Sfc['json']> }
  content: string
  comments: string[]
  template:
    | (SfcBlock & {
        ast: CompilerDOM.RootNode | undefined
        errors: CompilerDOM.CompilerError[]
        warnings: CompilerDOM.CompilerError[]
      })
    | undefined
  script:
    | (SfcBlock & {
        src: SfcBlockAttr | undefined
        ast: ts.SourceFile
      })
    | undefined
  scriptSetup:
    | (SfcBlock & {
        ast: ts.SourceFile
      })
    | undefined
  styles: readonly (SfcBlock & {
    scoped: boolean
    module?: SfcBlockAttr | undefined
    classNames: {
      text: string
      offset: number
    }[]
  })[]
  json:
    | (SfcBlock & {
        ast: ts.SourceFile
        usingComponents: SfcJsonBlockUsingComponents | undefined
        resolvedUsingComponents: SfcJsonBlockResolvedUsingComponents | undefined
        pages: SfcJsonBlockPages | undefined
        resolvedPages: SfcJsonBlockResolvedPages | undefined
      })
    | undefined
  customBlocks: readonly (SfcBlock & {
    type: string
  })[]
}

declare module '@vue/compiler-sfc' {
  interface SFCBlock {
    __src?:
      | true
      | (Exclude<SfcBlockAttr, true> & {
          /** Raw value span relative to loc.start.offset, which moves on incremental edits. */
          rangeFromContentStart?: [number, number]
        })
  }

  interface SFCScriptBlock {}

  interface SFCStyleBlock {
    __module?: SfcBlockAttr
  }

  interface SFCJsonBlock extends SFCBlock {
    type: 'json'
    usingComponents?: Promise<
      Map<
        string,
        { configPath: string; absolutePath: string; relativePath: string }[]
      >
    >
  }

  interface SFCDescriptor {
    json?: SFCJsonBlock
  }
}

export interface TextRange {
  start: number
  end: number
}

declare module '@vue/compiler-dom' {
  export interface ForParseResult {
    mpx?: boolean
    defaultValue?: boolean
    defaultIndex?: boolean
  }

  export interface IfBranchNode {
    mpxCondition?: 'if' | 'elif' | 'else'
  }
}
