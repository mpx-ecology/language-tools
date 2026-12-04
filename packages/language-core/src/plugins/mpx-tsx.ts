import type { Code, MpxLanguagePlugin, Sfc } from '../types'
import * as path from 'path-browserify'
import { camelize, capitalize } from '@mpxjs/language-shared'
import { computed, signal } from 'alien-signals'
import { appendCode } from '../codegen/utils'
import { generateScript } from '../codegen/script'
import { generateTemplate } from '../codegen/template'
import { isRnMode } from '../codegen/template/tagIdentity'
import { parseScriptRanges } from '../parsers/scriptRanges'
import { parseScriptSetupRanges } from '../parsers/scriptSetupRanges'
import { parseMpxCompilerOptions } from '../parsers/mpxCompilerOptions'
import { computedSet } from '../utils/signals'
import { CompilerOptionsResolver } from '../utils/ts'

export const tsCodegen = new WeakMap<Sfc, ReturnType<typeof createTsx>>()

const validLangs = new Set(['js', 'ts'])
const returnFalse = () => false

const plugin: MpxLanguagePlugin = ctx => {
  const fallbackFiles = new Map<string, ReturnType<typeof signal<boolean>>>()
  let globalTypesOwner: string | undefined
  let globalTypesVersion = 0

  return {
    name: 'mpx-tsx',

    getExternalDependencyVersion(fileName) {
      return !ctx.mpxCompilerOptions.__setupedGlobalTypes &&
        globalTypesOwner === fileName
        ? globalTypesVersion
        : 0
    },
    disposeFile(fileName) {
      if (!fallbackFiles.delete(fileName) || globalTypesOwner !== fileName)
        return
      const nextEntry = fallbackFiles.entries().next().value
      globalTypesVersion++
      if (nextEntry) {
        const [next, setNextOwner] = nextEntry
        globalTypesOwner = next
        setNextOwner(true)
        ctx.onExternalDependencyChange?.(next)
      } else {
        globalTypesOwner = undefined
      }
    },
    dispose() {
      fallbackFiles.clear()
      globalTypesOwner = undefined
    },

    requiredCompilerOptions: [
      'noPropertyAccessFromIndexSignature',
      'exactOptionalPropertyTypes',
    ],

    getEmbeddedCodes(fileName, sfc) {
      const codegen = useCodegen(fileName, sfc)
      return [
        {
          id: 'script_' + codegen.getLang(),
          lang: codegen.getLang(),
        },
      ]
    },

    resolveEmbeddedCode(fileName, sfc, embeddedFile) {
      if (/script_(js|ts)/.test(embeddedFile.id)) {
        const codegen = useCodegen(fileName, sfc)
        const tsx = codegen.getGeneratedScript()
        if (tsx) {
          embeddedFile.content = ctx.serviceScriptOnly
            ? tsx.codes
            : [...tsx.codes]
        }
      }
    },
  }

  function useCodegen(fileName: string, sfc: Sfc) {
    if (!tsCodegen.has(sfc)) {
      let appendGlobalTypes: () => boolean
      if (ctx.mpxCompilerOptions.__setupedGlobalTypes) {
        appendGlobalTypes = returnFalse
      } else {
        const isOwner = !globalTypesOwner || globalTypesOwner === fileName
        if (isOwner) globalTypesOwner = fileName
        const ownerSignal = signal(isOwner)
        fallbackFiles.set(fileName, ownerSignal)
        appendGlobalTypes = ownerSignal
      }
      tsCodegen.set(sfc, createTsx(fileName, sfc, ctx, appendGlobalTypes))
    }
    return tsCodegen.get(sfc)!
  }
}

export default plugin

function createTsx(
  fileName: string,
  sfc: Sfc,
  ctx: Parameters<MpxLanguagePlugin>[0],
  appendGlobalTypes: () => boolean,
) {
  const ts = ctx.modules.typescript

  const getRawLang = computed(() => {
    if (sfc.script && sfc.scriptSetup) {
      if (sfc.scriptSetup.lang !== 'js') {
        return sfc.scriptSetup.lang
      } else {
        return sfc.script.lang
      }
    }
    return sfc.scriptSetup?.lang ?? sfc.script?.lang
  })

  const getLang = computed(() => {
    const rawLang = getRawLang()
    if (rawLang && validLangs.has(rawLang)) {
      return rawLang
    }
    return 'ts'
  })

  const getResolvedOptions = computed(() => {
    const options = parseMpxCompilerOptions(sfc.comments)
    if (options) {
      const resolver = new CompilerOptionsResolver()
      resolver.addConfig(options, path.dirname(fileName))
      return resolver.build(ctx.mpxCompilerOptions)
    }
    return ctx.mpxCompilerOptions
  })

  const getScriptRanges = computed(() =>
    sfc.script && validLangs.has(sfc.script.lang)
      ? parseScriptRanges(
          ts,
          sfc.script.ast,
          !!sfc.scriptSetup,
          false,
          getResolvedOptions(),
        )
      : undefined,
  )

  const getScriptSetupRanges = computed(() =>
    sfc.scriptSetup && validLangs.has(sfc.scriptSetup.lang)
      ? parseScriptSetupRanges(ts, sfc.scriptSetup.ast, getResolvedOptions())
      : undefined,
  )

  const getSetupBindingNames = computedSet(() => {
    const newNames = new Set<string>()
    const bindings = getScriptSetupRanges()?.bindings
    if (sfc.scriptSetup && bindings) {
      for (const { range } of bindings) {
        newNames.add(sfc.scriptSetup.content.slice(range.start, range.end))
      }
    }
    return newNames
  })

  const getSetupImportComponentNames = computedSet(() => {
    const newNames = new Set<string>()
    const bindings = getScriptSetupRanges()?.bindings
    if (sfc.scriptSetup && bindings) {
      for (const {
        range,
        moduleName,
        isDefaultImport,
        isNamespace,
      } of bindings) {
        if (
          moduleName &&
          isDefaultImport &&
          !isNamespace &&
          ctx.mpxCompilerOptions.extensions.some(ext =>
            moduleName.endsWith(ext),
          )
        ) {
          newNames.add(sfc.scriptSetup.content.slice(range.start, range.end))
        }
      }
    }
    return newNames
  })

  const getSetupDestructuredPropNames = computedSet(() => {
    const newNames = new Set(
      getScriptSetupRanges()?.defineProps?.destructured?.keys(),
    )
    const rest = getScriptSetupRanges()?.defineProps?.destructuredRest
    if (rest) {
      newNames.add(rest)
    }
    return newNames
  })

  const getSetupTemplateRefNames = computedSet(() => {
    const newNames = new Set(
      getScriptSetupRanges()
        ?.useTemplateRef.map(({ name }) => name)
        .filter(name => name !== undefined),
    )
    return newNames
  })

  const setupHasDefineSlots = computed(
    () => !!getScriptSetupRanges()?.defineSlots,
  )

  const getSetupSlotsAssignName = computed(
    () => getScriptSetupRanges()?.defineSlots?.name,
  )

  const getSetupPropsAssignName = computed(
    () => getScriptSetupRanges()?.defineProps?.name,
  )

  const getSelfComponentName = computed(() => {
    const baseName = path.basename(fileName)
    return capitalize(camelize(baseName.slice(0, baseName.lastIndexOf('.'))))
  })

  const buildGeneratedTemplate = () => {
    if (getResolvedOptions().skipTemplateCheck || !sfc.template) {
      return
    }

    const codes: Code[] = []
    const codegen = generateTemplate(
      {
        ts,
        compilerOptions: ctx.compilerOptions,
        mpxCompilerOptions: getResolvedOptions(),
        template: sfc.template,
        rnTemplate: isRnMode(
          /\.([^.]+)\.mpx$/.exec(path.basename(fileName))?.[1],
        ),
        usingComponents: sfc.usingComponents,
        scriptSetupBindingNames: getSetupBindingNames(),
        scriptSetupImportComponentNames: getSetupImportComponentNames(),
        destructuredPropNames: getSetupDestructuredPropNames(),
        templateRefNames: getSetupTemplateRefNames(),
        hasDefineSlots: setupHasDefineSlots(),
        slotsAssignName: getSetupSlotsAssignName(),
        propsAssignName: getSetupPropsAssignName(),
        selfComponentName: getSelfComponentName(),
      },
      codes,
    )

    let current = codegen.next()
    while (!current.done) {
      const code = current.value
      appendCode(codes, code)
      current = codegen.next()
    }

    return {
      ...current.value,
      codes,
    }
  }

  // Service-only hosts already cache the compiled service snapshot in Volar.
  const getGeneratedTemplate = ctx.serviceScriptOnly
    ? buildGeneratedTemplate
    : computed(buildGeneratedTemplate)

  const buildGeneratedScript = () => {
    const codes: Code[] = []
    const codegen = generateScript({
      ts,
      compilerOptions: ctx.compilerOptions,
      mpxCompilerOptions: getResolvedOptions(),
      sfc: sfc,
      fileName,
      lang: getLang(),
      scriptRanges: getScriptRanges(),
      scriptSetupRanges: getScriptSetupRanges(),
      scriptSetupImportComponentNames: getSetupImportComponentNames(),
      templateCodegen: getGeneratedTemplate(),
      destructuredPropNames: getSetupDestructuredPropNames(),
      templateRefNames: getSetupTemplateRefNames(),
      appendGlobalTypes: appendGlobalTypes(),
    })

    let current = codegen.next()
    while (!current.done) {
      const code = current.value
      appendCode(codes, code)
      current = codegen.next()
    }

    return {
      ...current.value,
      codes,
    }
  }

  const getGeneratedScript = ctx.serviceScriptOnly
    ? buildGeneratedScript
    : computed(buildGeneratedScript)

  return {
    getScriptRanges,
    getScriptSetupRanges,
    getLang,
    getGeneratedScript,
    getGeneratedTemplate,
  }
}
