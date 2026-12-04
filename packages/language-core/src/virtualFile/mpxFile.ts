import type * as ts from 'typescript'
import type { VirtualCode } from '@volar/language-core'
import type { MpxCompilerOptions, MpxLanguagePluginReturn, Sfc } from '../types'
import { computed, signal } from 'alien-signals'
import { allCodeFeatures } from '../plugins'
import { computedSfc, detachSfc } from './computedSfc'
import { computedMpxSfc } from './computedMpxSfc'
import { computedEmbeddedCodes } from './computedEmbeddedCodes'

export class MpxVirtualCode implements VirtualCode {
  id = 'main'

  private _externalDependencyVersion = signal('')
  private _outline = signal(false)
  private _disposed = false

  private _snapshot = signal<ts.IScriptSnapshot>(undefined!)
  private _application = signal<Sfc['application']>(undefined)

  private _mpxSfc = computedMpxSfc(
    this.plugins,
    this.fileName,
    this.languageId,
    this._snapshot,
  )
  private _sfc = computedSfc(
    this.ts,
    this.plugins,
    this.fileName,
    this._snapshot,
    this._mpxSfc,
    this._application,
    this._externalDependencyVersion,
    this._outline,
    () => this._disposed,
  )
  private _embeddedCodes = computedEmbeddedCodes(
    this.plugins,
    this.fileName,
    this._sfc,
  )
  private _mappings = computed(() => {
    const snapshot = this._snapshot()
    return [
      {
        sourceOffsets: [0],
        generatedOffsets: [0],
        lengths: [snapshot.getLength()],
        data: allCodeFeatures,
      },
    ]
  })

  get snapshot() {
    return this._snapshot()
  }
  get mpxSfc() {
    return this._mpxSfc()
  }
  get sfc() {
    return this._sfc
  }
  get embeddedCodes() {
    return this._embeddedCodes()
  }
  get mappings() {
    return this._mappings()
  }
  get outline() {
    return this._outline()
  }

  constructor(
    public fileName: string,
    public languageId: string,
    initSnapshot: ts.IScriptSnapshot,
    public mpxCompilerOptions: MpxCompilerOptions,
    public plugins: MpxLanguagePluginReturn[],
    public ts: typeof import('typescript'),
    outline = false,
  ) {
    this._outline(outline)
    this._snapshot(initSnapshot)
    this._externalDependencyVersion(this.getExternalDependencyVersion())
  }

  get externalDependencyVersion() {
    return this._externalDependencyVersion()
  }

  getExternalDependencyVersion() {
    return this.plugins
      .map(plugin => plugin.getExternalDependencyVersion?.(this.fileName) ?? 0)
      .join(',')
  }

  setOutline(outline: boolean) {
    this._outline(outline)
  }

  setApplication(application: Sfc['application']) {
    this._application(application)
  }

  update(newSnapshot: ts.IScriptSnapshot) {
    // Change embedded identities only while Volar re-registers their mappings.
    this._externalDependencyVersion(this.getExternalDependencyVersion())
    this._snapshot(newSnapshot)
  }

  dispose() {
    if (this._disposed) return
    this._disposed = true
    this._application(undefined)
    detachSfc(this._sfc)
  }
}
