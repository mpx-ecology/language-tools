/// <reference types="@volar/typescript" />

import type * as ts from 'typescript'
import type {
  MpxCompilerOptions,
  MpxLanguagePlugin,
  MpxLanguagePluginReturn,
} from './types'
import * as CompilerDOM from '@vue/compiler-dom'
import * as path from 'path-browserify'
import { resolveApplication } from './utils/resolveApplication'
import { createUsingComponentsPathResolver } from './utils/formatUsingComponentsPath'
import {
  FileMap,
  LanguagePlugin,
  forEachEmbeddedCode,
} from '@volar/language-core'
import { MpxVirtualCode } from './virtualFile/mpxFile'
import { createPlugins } from './plugins'

const fileRegistries: {
  key: string
  caseSensitive: boolean
  plugins: MpxLanguagePlugin[]
  files: Map<string, MpxVirtualCode>
}[] = []

function getMpxFileRegistry(
  key: string,
  plugins: MpxLanguagePlugin[],
  caseSensitive: boolean,
) {
  let fileRegistry = fileRegistries.find(
    r =>
      r.key === key &&
      r.caseSensitive === caseSensitive &&
      r.plugins.length === plugins.length &&
      r.plugins.every(plugin => plugins.includes(plugin)),
  )?.files
  if (!fileRegistry) {
    fileRegistry = new FileMap<MpxVirtualCode>(caseSensitive)
    fileRegistries.push({
      key: key,
      caseSensitive,
      plugins: plugins,
      files: fileRegistry,
    })
  }
  return fileRegistry
}

function getFileRegistryKey(
  compilerOptions: ts.CompilerOptions,
  mpxCompilerOptions: MpxCompilerOptions,
  plugins: MpxLanguagePluginReturn[],
) {
  const values = [
    ...Object.keys(mpxCompilerOptions)
      .sort()
      .filter(key => key !== 'plugins')
      .map(key => [key, mpxCompilerOptions[key as keyof MpxCompilerOptions]]),
    [
      ...new Set(
        plugins.map(plugin => plugin.requiredCompilerOptions ?? []).flat(),
      ),
    ]
      .sort()
      .map(key => [key, compilerOptions[key as keyof ts.CompilerOptions]]),
  ]
  return JSON.stringify(values)
}

export function createMpxLanguagePlugin<T>(
  ts: typeof import('typescript'),
  compilerOptions: ts.CompilerOptions,
  mpxCompilerOptions: MpxCompilerOptions,
  asFileName: (scriptId: T) => string,
  asScriptId?: (fileName: string) => T,
  watchExternalDependencies = false,
  options?: {
    serviceScriptOnly?: boolean
    isFileOpen?: (fileName: string) => boolean
    maxHydratedClosedFiles?: number
    shouldDetachHostSnapshot?: () => boolean
  },
): LanguagePlugin<T, MpxVirtualCode> & {
  getExternalFilesVersion(
    fileName?: string,
    onChange?: (fileName: string) => void,
  ): string
  getApplicationDependencies(fileName: string): readonly string[]
  getMissingApplicationDependencies(fileName: string): readonly string[]
  getTrackedApplications(): readonly string[]
  getVirtualCodeFileNames(): readonly string[]
  getVirtualCode(fileName: string): MpxVirtualCode | undefined
  hasVirtualCode(fileName: string): boolean
  isApplicationDirty(fileName: string): boolean
  invalidateApplicationDependents(appFileName: string): void
  trimHydratedVirtualCodes(): void
  dispose(): void
  withComponentFileStats<R>(run: () => R): R
} {
  let componentFileStats:
    | Map<string, import('node:fs').Stats | undefined>
    | undefined
  let missingAssociatedFiles: Set<string> | undefined
  const getComponentFileStats = () => componentFileStats
  const changedFiles = new Set<string>()
  let externalProjectVersion = 0
  let externalProjectDirty = false
  const applicationDependencies = new Map<string, Set<string>>()
  const existingApplicationDependencies = new Map<string, Set<string>>()
  const applicationDependents = new Map<string, Set<string>>()
  const consumerApplicationVersions = new Map<string, number>()
  const seenApplicationVersions = new Map<string, number>()
  function markChangedFile(fileName: string) {
    changedFiles.add(fileName)
    externalProjectDirty = true
  }
  const pluginContext: Parameters<MpxLanguagePlugin>[0] = {
    modules: {
      '@vue/compiler-dom': CompilerDOM,
      typescript: ts,
    },
    compilerOptions,
    mpxCompilerOptions,
    serviceScriptOnly:
      options?.serviceScriptOnly === true && !mpxCompilerOptions.plugins.length,
    getComponentFileStats,
    onExternalDependencyChange: watchExternalDependencies
      ? fileName => markChangedFile(fileName)
      : undefined,
  }
  const plugins = createPlugins(pluginContext)
  const applicationLookups = new Map<string, Map<string, Set<string>>>()
  const applicationConsumers = new Map<string, Set<string>>()
  const resolveComponent = createUsingComponentsPathResolver(
    compilerOptions,
    watchExternalDependencies
      ? importer => {
          for (const page of applicationConsumers.get(importer) ?? [])
            markChangedFile(page)
        }
      : undefined,
    getComponentFileStats,
  )
  // Lifecycle-sensitive code and plugins must belong to their creating project.
  const ownsFileRegistry =
    watchExternalDependencies ||
    pluginContext.serviceScriptOnly ||
    mpxCompilerOptions.plugins.length > 0 ||
    !mpxCompilerOptions.__setupedGlobalTypes
  const caseSensitive = ts.sys?.useCaseSensitiveFileNames ?? true
  const fileRegistry = ownsFileRegistry
    ? new FileMap<MpxVirtualCode>(caseSensitive)
    : getMpxFileRegistry(
        getFileRegistryKey(compilerOptions, mpxCompilerOptions, plugins),
        mpxCompilerOptions.plugins,
        caseSensitive,
      )
  const lazyServiceScript =
    pluginContext.serviceScriptOnly === true &&
    !mpxCompilerOptions.plugins.length
  const maxHydratedClosedFiles = Math.max(
    0,
    options?.maxHydratedClosedFiles ?? 32,
  )
  const hydratedFiles = new Set<MpxVirtualCode>()
  const hydratedClosedLru = new Set<MpxVirtualCode>()
  const activeApplicationFiles = new Set<string>()
  const shouldKeepHydrated = (fileName: string) =>
    !!options?.isFileOpen?.(fileName) ||
    !!applicationDependents.get(fileName)?.size ||
    activeApplicationFiles.has(fileName)
  const resolveApplicationForFile = (appFileName: string) => {
    const appCode = fileRegistry.get(appFileName)
    return appCode?.sfc.json
      ? { fileName: appFileName, json: appCode.sfc.json }
      : undefined
  }
  const promoteHydratedClosed = (code: MpxVirtualCode) => {
    hydratedClosedLru.delete(code)
    hydratedClosedLru.add(code)
    while (hydratedClosedLru.size > maxHydratedClosedFiles) {
      const victim = hydratedClosedLru.values().next().value
      if (!victim) break
      hydratedClosedLru.delete(victim)
      if (victim === code || shouldKeepHydrated(victim.fileName)) continue
      hydratedFiles.delete(victim)
      victim.dehydrate()
    }
  }
  const onHydrate = (code: MpxVirtualCode) => {
    hydratedFiles.add(code)
    if (shouldKeepHydrated(code.fileName)) {
      hydratedClosedLru.delete(code)
      return
    }
    promoteHydratedClosed(code)
  }
  const lifecycleOptions = lazyServiceScript
    ? {
        lazyServiceScript: true,
        shouldKeepHydrated,
        resolveApplication: resolveApplicationForFile,
        onHydrate,
        shouldDetachHostSnapshot: options?.shouldDetachHostSnapshot,
      }
    : undefined

  return {
    withComponentFileStats(run) {
      if (componentFileStats) return run()
      componentFileStats = new Map()
      if (!mpxCompilerOptions.plugins.length) missingAssociatedFiles = new Set()
      try {
        return run()
      } finally {
        componentFileStats = undefined
        missingAssociatedFiles = undefined
      }
    },
    getExternalFilesVersion(fileName, onChange) {
      if (!fileName && watchExternalDependencies) {
        // A clean project has no pending paths. Drain changes once before
        // TypeScript consults the project version or reuses its current graph.
        if (changedFiles.size || externalProjectDirty) {
          const pending = [...changedFiles]
          changedFiles.clear()
          externalProjectDirty = false
          externalProjectVersion++
          for (const changed of pending) onChange?.(changed)
        }
        return String(externalProjectVersion)
      }
      const file = fileName ? fileRegistry.get(fileName) : undefined
      if (fileName && !file) return ''
      const files = file ? [file] : [...fileRegistry.values()]
      if (file) {
        const seen = new Set([file.fileName])
        const appFiles: MpxVirtualCode[] = []
        // Global registrations and package ownership affect the consumer's
        // generated imports. Refresh all existing candidates first.
        for (const appFile of existingApplicationDependencies.get(
          file.fileName,
        ) ?? []) {
          if (seen.has(appFile)) continue
          seen.add(appFile)
          const appCode = fileRegistry.get(appFile)
          if (appCode) appFiles.push(appCode)
        }
        if (appFiles.length) files.unshift(...appFiles)
      }
      return files
        .map(code => {
          const version = code.getExternalDependencyVersion()
          const appVersion = consumerApplicationVersions.get(code.fileName) ?? 0
          if (
            code.externalDependencyVersion !== version ||
            appVersion !== (seenApplicationVersions.get(code.fileName) ?? 0)
          ) {
            onChange?.(code.fileName)
          }
          return `${version}:${appVersion}`
        })
        .join(';')
    },
    getApplicationDependencies(fileName) {
      return [...(existingApplicationDependencies.get(fileName) ?? [])]
    },
    getMissingApplicationDependencies(fileName) {
      const existing = existingApplicationDependencies.get(fileName)
      const result: string[] = []
      for (const appFile of applicationDependencies.get(fileName) ?? []) {
        if (!existing?.has(appFile)) result.push(appFile)
      }
      return result
    },
    getTrackedApplications() {
      return [...applicationDependents.keys()]
    },
    getVirtualCodeFileNames() {
      return [...fileRegistry.keys()]
    },
    getVirtualCode(fileName) {
      return fileRegistry.get(fileName)
    },
    hasVirtualCode(fileName) {
      return fileRegistry.has(fileName)
    },
    isApplicationDirty(fileName) {
      return (
        (consumerApplicationVersions.get(fileName) ?? 0) !==
        (seenApplicationVersions.get(fileName) ?? 0)
      )
    },
    invalidateApplicationDependents(appFileName) {
      notifyApplicationDependents(appFileName)
    },
    trimHydratedVirtualCodes() {
      if (!lazyServiceScript || !hydratedFiles.size) return
      for (const code of [...hydratedFiles]) {
        if (!code.isHydrated) {
          hydratedFiles.delete(code)
          hydratedClosedLru.delete(code)
          continue
        }
        if (shouldKeepHydrated(code.fileName)) {
          hydratedClosedLru.delete(code)
        } else if (!hydratedClosedLru.has(code)) {
          hydratedClosedLru.add(code)
        }
      }
      while (hydratedClosedLru.size > maxHydratedClosedFiles) {
        const victim = hydratedClosedLru.values().next().value
        if (!victim) break
        hydratedClosedLru.delete(victim)
        if (shouldKeepHydrated(victim.fileName)) continue
        hydratedFiles.delete(victim)
        victim.dehydrate()
      }
    },
    dispose() {
      resolveComponent.dispose()
      applicationLookups.clear()
      applicationConsumers.clear()
      applicationDependencies.clear()
      existingApplicationDependencies.clear()
      applicationDependents.clear()
      consumerApplicationVersions.clear()
      seenApplicationVersions.clear()
      changedFiles.clear()
      hydratedFiles.clear()
      hydratedClosedLru.clear()
      activeApplicationFiles.clear()
      externalProjectDirty = false
      if (ownsFileRegistry) {
        for (const code of fileRegistry.values()) code.dispose()
        for (const plugin of plugins) plugin.dispose?.()
        fileRegistry.clear()
      }
    },
    getLanguageId(scriptId) {
      const fileName = asFileName(scriptId)
      for (const plugin of plugins) {
        const languageId = plugin.getLanguageId?.(fileName)
        if (languageId) {
          return languageId
        }
      }
    },
    createVirtualCode(scriptId, languageId, snapshot, ctx) {
      const fileName = asFileName(scriptId)
      if (plugins.some(plugin => plugin.isValidFile?.(fileName, languageId))) {
        const hasDependents = !!applicationDependents.get(fileName)?.size
        const code = fileRegistry.get(fileName)
        if (code) {
          code.update(snapshot)
          updateApplication(scriptId, code, ctx)
          if (hasDependents) notifyApplicationDependents(fileName)
          return code
        } else {
          const code = new MpxVirtualCode(
            fileName,
            languageId,
            snapshot,
            mpxCompilerOptions,
            plugins,
            ts,
            lifecycleOptions,
          )
          fileRegistry.set(fileName, code)
          updateApplication(scriptId, code, ctx)
          if (hasDependents) notifyApplicationDependents(fileName)
          return code
        }
      }
    },
    disposeVirtualCode(_scriptId, code) {
      const { fileName } = code
      hydratedFiles.delete(code)
      hydratedClosedLru.delete(code)
      activeApplicationFiles.delete(fileName)
      updateApplicationDependencies(fileName)
      seenApplicationVersions.delete(fileName)
      consumerApplicationVersions.delete(fileName)
      notifyApplicationDependents(fileName)
      changedFiles.delete(fileName)
      if (!ownsFileRegistry) return
      if (fileRegistry.get(fileName) !== code) return
      code.dispose()
      fileRegistry.delete(fileName)
      updateApplicationLookups(fileName)
      for (const plugin of plugins) plugin.disposeFile?.(fileName)
      resolveComponent.forget(fileName)
    },
    updateVirtualCode(scriptId, code, snapshot, ctx) {
      const hasDependents = !!applicationDependents.get(code.fileName)?.size
      const prevJson = hasDependents ? getJsonBlockKey(code) : undefined
      const prevExternalVersion = hasDependents
        ? code.externalDependencyVersion
        : undefined
      code.update(snapshot)
      updateApplication(scriptId, code, ctx)
      if (
        hasDependents &&
        (prevJson !== getJsonBlockKey(code) ||
          prevExternalVersion !== code.externalDependencyVersion)
      ) {
        notifyApplicationDependents(code.fileName)
      }
      return code
    },
    typescript: {
      extraFileExtensions: getAllExtensions(
        mpxCompilerOptions,
      ).map<ts.FileExtensionInfo>(ext => ({
        extension: ext.slice(1),
        isMixedContent: true,
        scriptKind: 7 satisfies ts.ScriptKind.Deferred,
      })),
      getServiceScript(root) {
        for (const code of forEachEmbeddedCode(root)) {
          if (/script_(js|ts)/.test(code.id)) {
            const lang = code.id.slice('script_'.length)
            return {
              code,
              preventLeadingOffset: pluginContext.serviceScriptOnly,
              extension: '.' + lang,
              scriptKind: lang === 'js' ? ts.ScriptKind.JS : ts.ScriptKind.TS,
            }
          }
        }
      },
    },
  }
  function updateApplication(
    scriptId: T,
    code: MpxVirtualCode,
    ctx: import('@volar/language-core').CodegenContext<T>,
  ) {
    const toId =
      asScriptId ??
      (typeof scriptId === 'string'
        ? (fileName: string) => fileName as T
        : undefined)
    if (!toId) return
    const configPath = compilerOptions.configFilePath
    let lookups: Map<string, Set<string>> | undefined
    const probedApps = new Set<string>()
    const existingApps = new Set<string>()
    const resolvedApplication = resolveApplication(
      ts,
      code.fileName,
      typeof configPath === 'string' ? path.dirname(configPath) : undefined,
      fileName => {
        probedApps.add(fileName)
        if (missingAssociatedFiles?.has(fileName)) return
        const source = ctx.getAssociatedScript(toId(fileName))
        if (!source) {
          missingAssociatedFiles?.add(fileName)
          return
        }
        existingApps.add(fileName)
        // Only snapshot-sync via Volar; do not leave targetIds edges on
        // app.mpx, otherwise TS requests for app.mpx get routed to pages.
        if (source.targetIds && !source.targetIds.delete(scriptId)) {
          for (const targetId of source.targetIds) {
            if (asFileName(targetId) === code.fileName) {
              source.targetIds.delete(targetId)
            }
          }
        }
        return source.generated?.root instanceof MpxVirtualCode
          ? source.generated.root.sfc
          : undefined
      },
      (request, importer) => {
        if (!watchExternalDependencies)
          return resolveComponent(request, importer)
        lookups ??= new Map()
        let requests = lookups.get(importer)
        if (!requests) lookups.set(importer, (requests = new Set()))
        requests.add(request)
        return resolveComponent(request, importer, code.fileName)
      },
    )
    if (resolvedApplication?.fileName) {
      activeApplicationFiles.add(resolvedApplication.fileName)
      const appCode = fileRegistry.get(resolvedApplication.fileName)
      if (appCode) hydratedClosedLru.delete(appCode)
    }
    code.setApplication(resolvedApplication)
    updateApplicationLookups(code.fileName, lookups)
    updateApplicationDependencies(code.fileName, probedApps, existingApps)
    seenApplicationVersions.set(
      code.fileName,
      consumerApplicationVersions.get(code.fileName) ?? 0,
    )
    changedFiles.delete(code.fileName)
  }

  function getJsonBlockKey(code: MpxVirtualCode) {
    const json = code.sfc.json
    return json ? `${json.lang}\0${json.content}` : undefined
  }

  function notifyApplicationDependents(appFileName: string) {
    const dependents = applicationDependents.get(appFileName)
    if (!dependents?.size) return
    for (const consumer of dependents) {
      consumerApplicationVersions.set(
        consumer,
        (consumerApplicationVersions.get(consumer) ?? 0) + 1,
      )
      markChangedFile(consumer)
    }
  }

  function updateApplicationDependencies(
    consumer: string,
    probed?: Set<string>,
    existing?: Set<string>,
  ) {
    for (const appFile of applicationDependencies.get(consumer) ?? []) {
      const dependents = applicationDependents.get(appFile)
      if (!dependents) continue
      dependents.delete(consumer)
      if (!dependents.size) applicationDependents.delete(appFile)
    }
    applicationDependencies.delete(consumer)
    existingApplicationDependencies.delete(consumer)
    if (existing?.size) existingApplicationDependencies.set(consumer, existing)
    if (!probed?.size) return
    applicationDependencies.set(consumer, probed)
    for (const appFile of probed) {
      let dependents = applicationDependents.get(appFile)
      if (!dependents)
        applicationDependents.set(appFile, (dependents = new Set()))
      dependents.add(consumer)
    }
  }

  /** Retain package lookups only while a page consumes their application scope. */
  function updateApplicationLookups(
    fileName: string,
    next?: Map<string, Set<string>>,
  ) {
    for (const importer of applicationLookups.get(fileName)?.keys() ?? []) {
      resolveComponent.retain(importer, fileName, next?.get(importer) ?? [])
      const consumers = applicationConsumers.get(importer)!
      consumers.delete(fileName)
      if (!consumers.size) applicationConsumers.delete(importer)
    }
    applicationLookups.delete(fileName)
    for (const importer of next?.keys() ?? []) {
      let consumers = applicationConsumers.get(importer)
      if (!consumers)
        applicationConsumers.set(importer, (consumers = new Set()))
      consumers.add(fileName)
    }
    if (next?.size) applicationLookups.set(fileName, next)
  }
}

export function getAllExtensions(options: MpxCompilerOptions) {
  const result = new Set<string>()
  for (const key in options) {
    if (key === 'extensions' || key.endsWith('Extensions')) {
      const value = options[key as keyof MpxCompilerOptions]
      if (Array.isArray(value) && value.every(v => typeof v === 'string')) {
        for (const ext of value) {
          result.add(ext)
        }
      }
    }
  }
  return [...result]
}

/** Enable standalone JSON JS scripts only in hosts that support extra scripts.
 * The IDE tsserver plugin must keep using the default single service script.
 */
export function withMpxJsonServiceScripts<T>(
  plugin: LanguagePlugin<T, MpxVirtualCode>,
  jsonOnly = false,
): LanguagePlugin<T, MpxVirtualCode> {
  return {
    ...plugin,
    typescript: {
      ...plugin.typescript!,
      // JSON roots are added on demand. Keep them out of Volar's config glob.
      extraFileExtensions: jsonOnly
        ? []
        : plugin.typescript!.extraFileExtensions,
      getServiceScript: jsonOnly
        ? () => undefined
        : plugin.typescript!.getServiceScript,
      getExtraServiceScripts(fileName, root) {
        for (const code of forEachEmbeddedCode(root)) {
          if (code.id === 'json_service') {
            return [
              {
                fileName: `${fileName}.__json.cjs`,
                code,
                extension: '.cjs',
                scriptKind: 1 satisfies ts.ScriptKind.JS,
              },
            ]
          }
        }
        return []
      },
    },
  }
}

/** Keep Volar/TypeScript snapshot caches in step with file resolution changes. */
export function decorateMpxLanguageServiceHost(
  host: Pick<ts.LanguageServiceHost, 'getScriptVersion' | 'getProjectVersion'>,
  plugin: {
    getExternalFilesVersion(
      fileName?: string,
      onChange?: (fileName: string) => void,
    ): string
  },
  onDependencyChange?: (fileName: string) => void,
) {
  const getScriptVersion = host.getScriptVersion.bind(host)
  const pendingVersions = new Set<string>()
  host.getScriptVersion = fileName => {
    if (pendingVersions.has(fileName)) return getScriptVersion(fileName)
    pendingVersions.add(fileName)
    try {
      return `${getScriptVersion(fileName)}:${plugin.getExternalFilesVersion(fileName, onDependencyChange)}`
    } finally {
      pendingVersions.delete(fileName)
    }
  }
  const getProjectVersion = host.getProjectVersion?.bind(host)
  if (getProjectVersion) {
    host.getProjectVersion = () =>
      `${getProjectVersion()}:${plugin.getExternalFilesVersion(undefined, onDependencyChange)}`
  }
}
