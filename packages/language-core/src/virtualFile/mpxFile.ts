import type * as ts from 'typescript'
import type { Mapping, VirtualCode } from '@volar/language-core'
import type {
  MpxCodeInformation,
  MpxCompilerOptions,
  MpxLanguagePluginReturn,
  Sfc,
} from '../types'
import { computed, signal } from 'alien-signals'
import { allCodeFeatures } from '../plugins'
import { computedSfc, detachSfc } from './computedSfc'
import { computedMpxSfc } from './computedMpxSfc'
import {
  computedEmbeddedCodes,
  createEmbeddedSnapshot,
} from './computedEmbeddedCodes'

export interface MpxVirtualCodeLifecycleOptions {
  lazyServiceScript?: boolean
  shouldKeepHydrated?: (fileName: string) => boolean
  resolveApplication?: (fileName: string) => Sfc['application']
  onHydrate?: (code: MpxVirtualCode) => void
  shouldDetachHostSnapshot?: () => boolean
}

interface MpxVirtualCodeRuntime {
  snapshot: ReturnType<typeof signal<ts.IScriptSnapshot>>
  application: ReturnType<typeof signal<Sfc['application']>>
  externalDependencyVersion: ReturnType<typeof signal<string>>
  mpxSfc: ReturnType<typeof computedMpxSfc>
  sfc: Sfc
  embeddedCodes: ReturnType<typeof computedEmbeddedCodes>
  mappings?: ReturnType<typeof computed<Mapping<MpxCodeInformation>[]>>
  dispose(): void
}

export class MpxVirtualCode implements VirtualCode {
  id = 'main'
  declare _sfc: Sfc

  private _disposed = false
  private _lazyServiceScript = !!this._lifecycle?.lazyServiceScript
  private _hydrated = false
  private _currentSnapshot: ts.IScriptSnapshot
  private _currentExternalDependencyVersion: string
  private _currentApplication: Sfc['application'] = undefined
  private _applicationFileName: string | undefined
  private _runtime: MpxVirtualCodeRuntime | undefined

  private _serviceDirty = true
  private _serviceLang: string | undefined
  private _serviceText: string | undefined
  private _serviceSnapshot: ts.IScriptSnapshot | undefined
  private _seenSourceSnapshots: WeakSet<ts.IScriptSnapshot> | undefined
  private _serviceMappings: Mapping<MpxCodeInformation>[] | undefined
  private _serviceLinkedCodeMappings: Mapping[] | undefined
  private _serviceShell: VirtualCode | undefined

  get isHydrated() {
    return this._hydrated
  }
  get snapshot() {
    return this._runtime ? this._runtime.snapshot() : this._currentSnapshot
  }
  get mpxSfc() {
    return this._ensureHydrated().mpxSfc()
  }
  get sfc() {
    return this._ensureHydrated().sfc
  }
  get embeddedCodes() {
    if (!this._lazyServiceScript) {
      return this._ensureHydrated().embeddedCodes()
    }
    const shell = this._ensureServiceShell(false)
    return shell ? [shell] : []
  }
  get mappings() {
    if (!this._lazyServiceScript) {
      return this._ensureHydrated().mappings!()
    }
    return [
      {
        sourceOffsets: [0],
        generatedOffsets: [0],
        lengths: [this._currentSnapshot.getLength()],
        data: allCodeFeatures,
      },
    ]
  }

  constructor(
    public fileName: string,
    public languageId: string,
    public initSnapshot: ts.IScriptSnapshot,
    public mpxCompilerOptions: MpxCompilerOptions,
    public plugins: MpxLanguagePluginReturn[],
    public ts: typeof import('typescript'),
    private _lifecycle?: MpxVirtualCodeLifecycleOptions,
  ) {
    this._currentSnapshot = initSnapshot
    this._currentExternalDependencyVersion = this.getExternalDependencyVersion()
    if (!this._lazyServiceScript) {
      this._runtime = this._createRuntime(true)
      this._hydrated = true
    }
  }

  get externalDependencyVersion() {
    return this._runtime
      ? this._runtime.externalDependencyVersion()
      : this._currentExternalDependencyVersion
  }

  getExternalDependencyVersion() {
    return this.plugins
      .map(plugin => plugin.getExternalDependencyVersion?.(this.fileName) ?? 0)
      .join(',')
  }

  setApplication(application: Sfc['application']) {
    const prevFileName = this._applicationFileName
    this._applicationFileName = application?.fileName
    if (
      this._lazyServiceScript &&
      (prevFileName !== application?.fileName ||
        this._currentApplication !== application)
    ) {
      this._serviceDirty = true
      this._serviceMappings = undefined
      this._serviceLinkedCodeMappings = undefined
    }
    this._currentApplication = application
    if (this._runtime) {
      this._runtime.application(application)
    }
  }

  update(newSnapshot: ts.IScriptSnapshot) {
    // Change embedded identities only while Volar re-registers their mappings.
    this._currentExternalDependencyVersion = this.getExternalDependencyVersion()
    this._currentSnapshot = newSnapshot
    if (this._lazyServiceScript) {
      this._serviceDirty = true
      this._serviceMappings = undefined
      this._serviceLinkedCodeMappings = undefined
    }
    if (this._runtime) {
      this._runtime.externalDependencyVersion(
        this._currentExternalDependencyVersion,
      )
      this._runtime.snapshot(newSnapshot)
    }
  }

  dehydrate() {
    if (!this._lazyServiceScript || !this._hydrated) return
    this._runtime?.dispose()
    this._runtime = undefined
    if (this._lifecycle?.resolveApplication) {
      this._currentApplication = undefined
    }
    this._serviceMappings = undefined
    this._serviceLinkedCodeMappings = undefined
    // Rotate snapshot identity so Volar WeakMap caches can release old maps.
    if (this._serviceText !== undefined) {
      this._serviceSnapshot = createEmbeddedSnapshot(this._serviceText)
    }
    this._hydrated = false
  }

  dispose() {
    if (this._disposed) return
    this._disposed = true
    this._runtime?.dispose()
    if (this._lazyServiceScript) this._runtime = undefined
    this._hydrated = false
    this._currentApplication = undefined
    this._applicationFileName = undefined
    this._serviceMappings = undefined
    this._serviceLinkedCodeMappings = undefined
    this._serviceSnapshot = undefined
    this._serviceText = undefined
    this._seenSourceSnapshots = undefined
    this._serviceShell = undefined
  }

  private _resolveRuntimeApplication() {
    return (
      this._currentApplication ??
      (this._applicationFileName
        ? this._lifecycle?.resolveApplication?.(this._applicationFileName)
        : undefined)
    )
  }

  private _createRuntime(buildMappings: boolean): MpxVirtualCodeRuntime {
    let runtimeDisposed = false
    const _snapshot = signal(this._currentSnapshot)
    const _application = signal<Sfc['application']>(
      this._resolveRuntimeApplication(),
    )
    const _externalDependencyVersion = signal(
      this._currentExternalDependencyVersion,
    )
    const _mpxSfc = computedMpxSfc(
      this.plugins,
      this.fileName,
      this.languageId,
      _snapshot,
    )
    const _sfc = computedSfc(
      this.ts,
      this.plugins,
      this.fileName,
      _snapshot,
      _mpxSfc,
      _application,
      _externalDependencyVersion,
      () => this._disposed || runtimeDisposed,
    )
    const _embeddedCodes = computedEmbeddedCodes(
      this.plugins,
      this.fileName,
      _sfc,
      _snapshot,
      buildMappings ? undefined : () => false,
    )
    const _mappings = this._lazyServiceScript
      ? undefined
      : computed(() => {
          const snapshot = _snapshot()
          return [
            {
              sourceOffsets: [0],
              generatedOffsets: [0],
              lengths: [snapshot.getLength()],
              data: allCodeFeatures,
            },
          ]
        })
    return {
      snapshot: _snapshot,
      application: _application,
      externalDependencyVersion: _externalDependencyVersion,
      mpxSfc: _mpxSfc,
      sfc: _sfc,
      embeddedCodes: _embeddedCodes,
      mappings: _mappings,
      dispose() {
        if (runtimeDisposed) return
        runtimeDisposed = true
        _application(undefined)
        detachSfc(_sfc)
      },
    }
  }

  private _ensureHydrated(): MpxVirtualCodeRuntime {
    if (this._disposed) {
      return (this._runtime ??= this._createRuntime(false))
    }
    if (this._lazyServiceScript && !this._hydrated) {
      this._ensureServiceShell(true)
    }
    return this._runtime!
  }

  private _ensureServiceShell(
    hydrateMappings: boolean,
  ): VirtualCode | undefined {
    if (this._disposed) return this._serviceShell
    const nextExternalDependencyVersion = this.getExternalDependencyVersion()
    if (
      nextExternalDependencyVersion !== this._currentExternalDependencyVersion
    ) {
      this._currentExternalDependencyVersion = nextExternalDependencyVersion
      this._runtime?.externalDependencyVersion(nextExternalDependencyVersion)
      this._serviceDirty = true
      this._serviceMappings = undefined
      this._serviceLinkedCodeMappings = undefined
    }
    if (
      !this._serviceDirty &&
      this._serviceShell &&
      (!hydrateMappings || this._serviceMappings !== undefined)
    ) {
      return this._serviceShell
    }

    const keepHydrated =
      hydrateMappings ||
      this._hydrated ||
      !!this._lifecycle?.shouldKeepHydrated?.(this.fileName)
    let runtime: MpxVirtualCodeRuntime
    if (keepHydrated) {
      this._runtime ??= this._createRuntime(true)
      runtime = this._runtime
    } else {
      runtime = this._createRuntime(false)
    }

    const scriptCode = runtime
      .embeddedCodes()
      .find(code => /script_(js|ts)/.test(code.id))
    if (!scriptCode) {
      if (!keepHydrated) {
        runtime.dispose()
        if (this._lifecycle?.resolveApplication) {
          this._currentApplication = undefined
        }
      }
      this._serviceDirty = false
      this._serviceShell = undefined
      return undefined
    }

    const lang = scriptCode.id.slice('script_'.length)
    const newText = scriptCode.snapshot.getText(
      0,
      scriptCode.snapshot.getLength(),
    )
    if (this._serviceDirty) {
      if (
        this._serviceSnapshot &&
        this._serviceText === newText &&
        this._seenSourceSnapshots &&
        !this._seenSourceSnapshots.has(this._currentSnapshot)
      ) {
        this._seenSourceSnapshots.add(this._currentSnapshot)
      } else {
        this._serviceText = newText
        this._serviceSnapshot = createEmbeddedSnapshot(newText)
        this._seenSourceSnapshots = new WeakSet([this._currentSnapshot])
      }
      this._serviceDirty = false
    } else if (!this._serviceSnapshot || this._serviceText !== newText) {
      this._serviceText = newText
      this._serviceSnapshot = createEmbeddedSnapshot(newText)
      this._seenSourceSnapshots = new WeakSet([this._currentSnapshot])
    }

    if (keepHydrated) {
      this._serviceMappings = scriptCode.mappings
      this._serviceLinkedCodeMappings = scriptCode.linkedCodeMappings
      this._hydrated = true
      this._lifecycle?.onHydrate?.(this)
    } else {
      runtime.dispose()
      if (this._lifecycle?.resolveApplication) {
        this._currentApplication = undefined
      }
      this._serviceMappings = undefined
      this._serviceLinkedCodeMappings = undefined
    }

    if (!this._serviceShell || this._serviceLang !== lang) {
      this._serviceLang = lang
      const getSnapshot = () => {
        this._ensureServiceShell(false)
        if (
          this._lifecycle?.shouldDetachHostSnapshot?.() &&
          this._serviceText !== undefined
        ) {
          return createEmbeddedSnapshot(this._serviceText)
        }
        return this._serviceSnapshot!
      }
      const getMappings = () => {
        this._ensureServiceShell(true)
        return this._serviceMappings ?? []
      }
      const getLinkedCodeMappings = () => {
        this._ensureServiceShell(true)
        return this._serviceLinkedCodeMappings ?? []
      }
      this._serviceShell = {
        id: scriptCode.id,
        languageId: scriptCode.languageId,
        embeddedCodes: [],
        get snapshot() {
          return getSnapshot()
        },
        get mappings() {
          return getMappings()
        },
        get linkedCodeMappings() {
          return getLinkedCodeMappings()
        },
      }
    }
    return this._serviceShell
  }
}
