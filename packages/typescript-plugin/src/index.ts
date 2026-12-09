import type * as ts from 'typescript'
import type { RequestContext } from './requests/types'

import { createLanguageServicePlugin } from '@volar/typescript/lib/quickstart/createLanguageServicePlugin'
import * as mpx from '@mpxjs/language-core'
import { proxyLanguageServiceForMpx } from './common'
import { collectExtractProps } from './requests/collectExtractProps'
import { getComponentDirectives } from './requests/getComponentDirectives'
import { getComponentEvents } from './requests/getComponentEvents'
import { getComponentNames } from './requests/getComponentNames'
import { getComponentProps } from './requests/getComponentProps'
import { getElementAttrs } from './requests/getElementAttrs'
import { getElementNames } from './requests/getElementNames'
import { getImportPathForFile } from './requests/getImportPathForFile'
import { getPropertiesAtLocation } from './requests/getPropertiesAtLocation'
import { getCompletionAtPostion } from './requests/getCompletion'
import { tsServerDiagnosticSources } from './utils/diagnostics'
import { createProjectGraphScope } from './utils/projectGraph'

const windowsPathReg = /\\/g
const identity = (fileName: string) => fileName
const project2Service = new WeakMap<
  ts.server.Project,
  [mpx.Language, ts.LanguageServiceHost, ts.LanguageService]
>()

const canonicalExternalFilesCache = new WeakMap<string[], string[]>()
const projectMpxExtensions = new WeakMap<ts.server.Project, string[]>()

const basePluginFactory = createLanguageServicePlugin((ts, info) => {
  const mpxOptions = getMpxCompilerOptions()
  const mpxExtensions = mpx.getAllExtensions(mpxOptions)
  projectMpxExtensions.set(info.project, mpxExtensions)
  let hostSnapshotDepth = 0
  const isFileOpen = (fileName: string) => {
    const { projectService } = info.project
    return projectService.openFiles.has(projectService.toPath(fileName))
  }
  const languagePlugin = mpx.createMpxLanguagePlugin<string>(
    ts,
    info.languageServiceHost.getCompilationSettings(),
    mpxOptions,
    identity,
    undefined,
    true,
    {
      serviceScriptOnly: true,
      isFileOpen,
      shouldDetachHostSnapshot: () => hostSnapshotDepth > 0,
    },
  )

  // Install before Volar captures filesystem methods for module resolution.
  const withProjectGraphScope = mpxOptions.plugins.length
    ? <T>(run: () => T) => run()
    : createProjectGraphScope(info.languageServiceHost)
  addMpxCommands(
    ts,
    info.session,
    info.project.projectService.logger,
    info.project.projectKind,
  )

  return {
    languagePlugins: [languagePlugin],
    setup: language => {
      tsServerDiagnosticSources.set(language, languagePlugin.getVirtualCode)
      let timer: ReturnType<typeof setInterval> | undefined
      const syncedAppVersions = new Map<string, string | undefined>()
      const markAssociationDirtyIfPresent = (fileName: string) => {
        const code = languagePlugin.getVirtualCode(fileName)
        if (!code) return
        if (
          !info.project.getScriptInfo(fileName) &&
          !info.project.fileExists(fileName)
        ) {
          language.scripts.delete(fileName)
          return
        }
        // Syncing the script here would ask tsserver for the version we are computing.
        const source = language.scripts.fromVirtualCode(code)
        if (source) source.isAssociationDirty = true
      }
      const getAppVersion = (fileName: string) => {
        const scriptInfo = info.project.getScriptInfo(fileName)
        return scriptInfo && !scriptInfo.isOrphan()
          ? scriptInfo.getLatestVersion()
          : undefined
      }
      const recordTrackedApplications = () => {
        const tracked = languagePlugin.getTrackedApplications()
        const trackedSet = new Set(tracked)
        for (const fileName of syncedAppVersions.keys()) {
          if (!trackedSet.has(fileName)) syncedAppVersions.delete(fileName)
        }
        for (const fileName of tracked) {
          if (!syncedAppVersions.has(fileName)) {
            syncedAppVersions.set(fileName, getAppVersion(fileName))
          }
        }
      }
      const syncTrackedApplications = () => {
        const tracked = languagePlugin.getTrackedApplications()
        const trackedSet = new Set(tracked)
        for (const fileName of syncedAppVersions.keys()) {
          if (!trackedSet.has(fileName)) syncedAppVersions.delete(fileName)
        }
        for (const fileName of tracked) {
          const version = getAppVersion(fileName)
          const hadEntry = syncedAppVersions.has(fileName)
          if (hadEntry && syncedAppVersions.get(fileName) === version) continue
          syncedAppVersions.set(fileName, version)
          if (version === undefined) {
            if (hadEntry) language.scripts.delete(fileName)
          } else if (hadEntry || !languagePlugin.hasVirtualCode(fileName)) {
            language.scripts.get(fileName, undefined, true)
          }
        }
      }
      const drainExternalChanges = () => {
        let changed = false
        languagePlugin.getExternalFilesVersion(undefined, fileName => {
          markAssociationDirtyIfPresent(fileName)
          changed = true
        })
        return changed
      }
      const updateGraph = info.project.updateGraph.bind(info.project)
      info.project.updateGraph = () =>
        withProjectGraphScope(() =>
          languagePlugin.withComponentFileStats(() => {
            try {
              return updateGraph()
            } finally {
              recordTrackedApplications()
              languagePlugin.trimHydratedVirtualCodes()
            }
          }),
        )
      const close = info.project.close.bind(info.project)
      info.project.close = () => {
        try {
          close()
        } finally {
          if (timer) {
            clearInterval(timer)
            timer = undefined
          }
          if (info.project['program']?.__mpx__) {
            delete info.project['program'].__mpx__
          }
          syncedAppVersions.clear()
          try {
            for (const fileName of languagePlugin.getVirtualCodeFileNames()) {
              language.scripts.delete(fileName)
            }
          } finally {
            languagePlugin.dispose()
            projectMpxExtensions.delete(info.project)
            project2Service.delete(info.project)
          }
        }
      }
      const getLanguageService = info.project.getLanguageService.bind(
        info.project,
      )
      info.project.getLanguageService = ensureSynchronized => {
        if (ensureSynchronized !== false) syncTrackedApplications()
        // tsserver's clean-project fast path bypasses getProjectVersion. A new
        // platform file can sit outside include, so no root-file watcher fires.
        if (drainExternalChanges()) info.project.updateGraph()
        const service = getLanguageService(ensureSynchronized)
        // If updateGraph checked a consumer page before its app.mpx, the
        // resulting invalidation arrives during sync above; apply it once now.
        if (ensureSynchronized !== false && drainExternalChanges()) {
          info.project.updateGraph()
        }
        return service
      }
      const withDetachedHostSnapshot = <T>(run: () => T): T => {
        hostSnapshotDepth++
        try {
          return run()
        } finally {
          hostSnapshotDepth--
        }
      }
      const getScriptSnapshot = info.languageServiceHost.getScriptSnapshot.bind(
        info.languageServiceHost,
      )
      info.languageServiceHost.getScriptSnapshot = fileName =>
        withDetachedHostSnapshot(() => getScriptSnapshot(fileName))
      const getScriptKind = info.languageServiceHost.getScriptKind?.bind(
        info.languageServiceHost,
      )
      if (getScriptKind) {
        info.languageServiceHost.getScriptKind = fileName =>
          withDetachedHostSnapshot(() => getScriptKind(fileName))
      }
      if (mpxExtensions.length) {
        const isMpxExtension = (fileName: string) =>
          mpxExtensions.some(ext => fileName.endsWith(ext))
        const realpath = info.languageServiceHost.realpath?.bind(
          info.languageServiceHost,
        )
        const shouldCanonicalize = (
          redirectedReference: ts.ResolvedProjectReference | undefined,
          options: ts.CompilerOptions,
        ) =>
          !!realpath &&
          !(redirectedReference?.commandLine.options ?? options)
            .preserveSymlinks
        const canonicalizeResolvedModule = <
          T extends ts.ResolvedModule | undefined,
        >(
          resolved: T,
        ): T => {
          if (
            !realpath ||
            !resolved ||
            !isMpxExtension(resolved.resolvedFileName)
          ) {
            return resolved
          }
          let real: string
          try {
            real = realpath(resolved.resolvedFileName).replace(
              windowsPathReg,
              '/',
            )
          } catch {
            return resolved
          }
          if (real && real !== resolved.resolvedFileName) {
            const prev = resolved.resolvedFileName
            resolved.resolvedFileName = real
            if (languagePlugin.hasVirtualCode(prev) && !isFileOpen(prev)) {
              language.scripts.delete(prev)
            }
          }
          return resolved
        }
        const canonicalizeResolvedMpx = <
          R extends ts.ResolvedModuleWithFailedLookupLocations,
        >(
          result: R,
        ): R => {
          canonicalizeResolvedModule(result.resolvedModule)
          return result
        }
        const resolveModuleNameLiterals =
          info.languageServiceHost.resolveModuleNameLiterals?.bind(
            info.languageServiceHost,
          )
        if (resolveModuleNameLiterals) {
          info.languageServiceHost.resolveModuleNameLiterals = (
            moduleLiterals,
            containingFile,
            redirectedReference,
            options,
            containingSourceFile,
            reusedNames,
          ) => {
            const canonicalize = shouldCanonicalize(
              redirectedReference,
              options,
            )
            const nonMpxIndices: number[] = []
            const mpxIndices: number[] = []
            for (let i = 0; i < moduleLiterals.length; i++) {
              if (isMpxExtension(moduleLiterals[i].text)) {
                mpxIndices.push(i)
              } else {
                nonMpxIndices.push(i)
              }
            }
            // Split mixed batches so non-Mpx imports stay on TypeScript's
            // batched resolver instead of falling back per-literal in Volar.
            if (nonMpxIndices.length === 0 || mpxIndices.length === 0) {
              const results = resolveModuleNameLiterals(
                moduleLiterals,
                containingFile,
                redirectedReference,
                options,
                containingSourceFile,
                reusedNames,
              )
              return canonicalize && mpxIndices.length > 0
                ? results.map(canonicalizeResolvedMpx)
                : results
            }
            const nonMpxResults = resolveModuleNameLiterals(
              nonMpxIndices.map(i => moduleLiterals[i]),
              containingFile,
              redirectedReference,
              options,
              containingSourceFile,
              reusedNames,
            )
            const mpxResults = resolveModuleNameLiterals(
              mpxIndices.map(i => moduleLiterals[i]),
              containingFile,
              redirectedReference,
              options,
              containingSourceFile,
              undefined,
            )
            const merged =
              new Array<ts.ResolvedModuleWithFailedLookupLocations>(
                moduleLiterals.length,
              )
            for (let i = 0; i < nonMpxIndices.length; i++) {
              merged[nonMpxIndices[i]] = nonMpxResults[i]
            }
            for (let i = 0; i < mpxIndices.length; i++) {
              const res = mpxResults[i]
              merged[mpxIndices[i]] = canonicalize
                ? canonicalizeResolvedMpx(res)
                : res
            }
            return merged
          }
        }
        const resolveModuleNames =
          info.languageServiceHost.resolveModuleNames?.bind(
            info.languageServiceHost,
          )
        if (resolveModuleNames) {
          info.languageServiceHost.resolveModuleNames = (
            moduleNames,
            containingFile,
            reusedNames,
            redirectedReference,
            options,
            containingSourceFile,
          ) => {
            const results = resolveModuleNames(
              moduleNames,
              containingFile,
              reusedNames,
              redirectedReference,
              options,
              containingSourceFile,
            )
            return shouldCanonicalize(redirectedReference, options)
              ? results.map(canonicalizeResolvedModule)
              : results
          }
        }
      }
      mpx.decorateMpxLanguageServiceHost(
        info.languageServiceHost,
        languagePlugin,
        markAssociationDirtyIfPresent,
      )
      project2Service.set(info.project, [
        language,
        info.languageServiceHost,
        info.languageService,
      ])

      info.languageService = proxyLanguageServiceForMpx(
        ts,
        language,
        info.languageService,
        mpxOptions,
        identity,
      )

      timer = setInterval(() => {
        if (info.project['program']) {
          clearInterval(timer)
          timer = undefined
          info.project['program'].__mpx__ = { language }
        }
      }, 50)
    },
  }

  function getMpxCompilerOptions() {
    // tsserver already computed the project roots; this pass only reads options.
    const configHost = { ...ts.sys, readDirectory: () => [] }
    if (info.project.projectKind === ts.server.ProjectKind.Configured) {
      const tsconfig = info.project.getProjectName()
      return mpx.createParsedCommandLine(
        ts,
        configHost,
        tsconfig.replace(windowsPathReg, '/'),
      ).mpxOptions
    } else {
      return mpx.createParsedCommandLineByJson(
        ts,
        configHost,
        info.languageServiceHost.getCurrentDirectory(),
        {},
      ).mpxOptions
    }
  }
})

const pluginFactory: ts.server.PluginModuleFactory = modules => {
  const pluginModule = basePluginFactory(modules)
  const getExternalFiles = pluginModule.getExternalFiles
  if (!getExternalFiles) {
    return pluginModule
  }
  return {
    ...pluginModule,
    getExternalFiles(project, updateLevel) {
      const files = getExternalFiles(project, updateLevel)
      const mpxExtensions = projectMpxExtensions.get(project)
      if (
        !mpxExtensions?.length ||
        project.getCompilationSettings().preserveSymlinks ||
        !project.realpath
      ) {
        return files
      }
      const cached = canonicalExternalFilesCache.get(files)
      if (cached) {
        return cached
      }
      const isMpxExtension = (fileName: string) =>
        mpxExtensions.some(ext => fileName.endsWith(ext))
      const result: string[] = []
      const seen = new Set<string>()
      for (const file of files) {
        let canonical = file
        if (isMpxExtension(file)) {
          try {
            canonical = project.realpath(file).replace(windowsPathReg, '/')
          } catch {
            // Keep unresolved entries intact.
          }
        }
        if (!seen.has(canonical)) {
          seen.add(canonical)
          result.push(canonical)
        }
      }
      canonicalExternalFilesCache.set(files, result)
      return result
    },
  }
}

export = pluginFactory

// Registered once per tsserver Session without capturing any per-project state.
function addMpxCommands(
  ts: typeof import('typescript'),
  session: ts.server.Session | undefined,
  logger: ts.server.Logger,
  projectKind: ts.server.ProjectKind,
) {
  logger.info('Mpx: called handler processing ' + projectKind)

  if (session == undefined) {
    logger.info('Mpx: there is no session in info.')
    return
  }
  if (session.addProtocolHandler == undefined) {
    // addProtocolHandler was introduced in TS 4.4 or 4.5 in 2021, see https://github.com/microsoft/TypeScript/issues/43893
    logger.info('Mpx: there is no addProtocolHandler method.')
    return
  }

  if ((session as any).handlers.has('_mpx:projectInfo')) {
    return
  }

  registerMpxProtocolHandlers(ts, session)

  logger.info('Mpx specific commands are successfully added.')
}

function registerMpxProtocolHandlers(
  ts: typeof import('typescript'),
  session: ts.server.Session,
) {
  session.addProtocolHandler('_mpx:fileReferences', ({ arguments: args }) => {
    return (session as any).handlers.get('fileReferences')?.({
      arguments: args,
    })
  })

  session.addProtocolHandler('_mpx:projectInfo', ({ arguments: args }) => {
    return (session as any).handlers.get('projectInfo')?.({ arguments: args })
  })

  session.addProtocolHandler(
    '_mpx:collectExtractProps',
    ({ arguments: args }) => {
      return {
        response: collectExtractProps.apply(
          getRequestContext(ts, session, args[0]),
          args,
        ),
      }
    },
  )
  session.addProtocolHandler(
    '_mpx:documentHighlights-full',
    ({ arguments: args }) => {
      return (session as any).handlers.get('documentHighlights-full')?.({
        arguments: args,
      })
    },
  )
  session.addProtocolHandler('_mpx:quickinfo', ({ arguments: args }) => {
    return (session as any).handlers.get('quickinfo')?.({ arguments: args })
  })
  session.addProtocolHandler(
    '_mpx:getImportPathForFile',
    ({ arguments: args }) => {
      return {
        response: getImportPathForFile.apply(
          getRequestContext(ts, session, args[0]),
          args,
        ),
      }
    },
  )
  session.addProtocolHandler('_mpx:getCompletion', ({ arguments: args }) => {
    return {
      response: getCompletionAtPostion.apply(
        getRequestContext(ts, session, args[0]),
        args,
      ),
    }
  })
  session.addProtocolHandler(
    '_mpx:getPropertiesAtLocation',
    ({ arguments: args }) => {
      return {
        response: getPropertiesAtLocation.apply(
          getRequestContext(ts, session, args[0]),
          args,
        ),
      }
    },
  )
  session.addProtocolHandler(
    '_mpx:getComponentNames',
    ({ arguments: args }) => {
      return {
        response:
          getComponentNames.apply(
            getRequestContext(ts, session, args[0]),
            args,
          ) ?? [],
      }
    },
  )
  session.addProtocolHandler(
    '_mpx:getComponentProps',
    ({ arguments: args }) => {
      return {
        response: getComponentProps.apply(
          getRequestContext(ts, session, args[0]),
          args,
        ),
      }
    },
  )
  session.addProtocolHandler(
    '_mpx:getComponentEvents',
    ({ arguments: args }) => {
      return {
        response: getComponentEvents.apply(
          getRequestContext(ts, session, args[0]),
          args,
        ),
      }
    },
  )
  session.addProtocolHandler(
    '_mpx:getComponentDirectives',
    ({ arguments: args }) => {
      return {
        response: getComponentDirectives.apply(
          getRequestContext(ts, session, args[0]),
          args,
        ),
      }
    },
  )
  session.addProtocolHandler('_mpx:getElementAttrs', ({ arguments: args }) => {
    return {
      response: getElementAttrs.apply(
        getRequestContext(ts, session, args[0]),
        args,
      ),
    }
  })
  session.addProtocolHandler('_mpx:getElementNames', ({ arguments: args }) => {
    return {
      response: getElementNames.apply(
        getRequestContext(ts, session, args[0]),
        args,
      ),
    }
  })
}

function getRequestContext(
  ts: typeof import('typescript'),
  session: ts.server.Session,
  fileName: string,
): RequestContext {
  const fileAndProject = (session as any).getFileAndProject({
    file: fileName,
    projectFileName: undefined,
  }) as {
    file: ts.server.NormalizedPath
    project: ts.server.Project
  }
  fileAndProject.project.getLanguageService()
  const service = project2Service.get(fileAndProject.project)
  if (!service) {
    throw 'No RequestContext'
  }
  return {
    typescript: ts,
    languageService: service[2],
    languageServiceHost: service[1],
    language: service[0],
    isTsPlugin: true,
    getFileId: (fileName: string) => fileName,
  }
}
