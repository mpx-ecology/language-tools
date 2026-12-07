import type { MpxCompilerOptions } from '../../types'
import { getSlotsPropertyName } from '../../utils/shared'
import { defineComponentTypesContents } from './defineComponentTypes'
import { nativeComponentsTypesFileName } from './nativeComponentsTypes'

export * from './nativeComponentsTypes'

export function getGlobalTypesFileName({
  checkUnknownProps,
  checkUnknownEvents,
  checkUnknownComponents,
}: MpxCompilerOptions) {
  return (
    ['mpx', checkUnknownProps, checkUnknownEvents, checkUnknownComponents]
      .map(v => (typeof v === 'boolean' ? Number(v) : v))
      .join('_') + '.d.ts'
  )
}

export function generateGlobalTypes({
  lib,
  checkUnknownProps,
  checkUnknownEvents,
  checkUnknownComponents,
}: MpxCompilerOptions) {
  const fnPropsType = `(T extends { $props: infer Props } ? Props : T extends { props: infer Props } ? Props : {})${checkUnknownProps ? '' : ' & Record<string, unknown>'}`
  const text =
    `
; declare global {
	const __MPX_VLS_directiveBindingRestFields: { instance: null, oldValue: null, modifiers: any, dir: any };
	const __MPX_VLS_unref: typeof import('${lib}').unref;
	const __MPX_VLS_placeholder: any;

	type __MPX_VLS_NativeElements = __MPX_VLS_SpreadMerge<SVGElementTagNameMap, HTMLElementTagNameMap>;
	type __MPX_VLS_NativeComponents = ${`import('./${nativeComponentsTypesFileName}').MpxNativeComponents;`}
	type __MPX_VLS_Element = ${`import('./${nativeComponentsTypesFileName}').MpxElement;`}
	type __MPX_VLS_GlobalComponents = ${`import('${lib}').GlobalComponents;`}
	type __MPX_VLS_GlobalDirectives = import('${lib}').GlobalDirectives;
	type __MPX_VLS_IsAny<T> = 0 extends 1 & T ? true : false;
	type __MPX_VLS_PickNotAny<A, B> = __MPX_VLS_IsAny<A> extends true ? B : A;
	type __MPX_VLS_MpxPublicInstance<T> = T extends new (...args: any[]) => infer I ? I : unknown;
	type __MPX_VLS_SpreadMerge<A, B> = Omit<A, keyof B> & B;
	type __MPX_VLS_KnownProperties<T> = { [K in keyof T as {} extends { [P in K]: 1 } ? never : K]: T[K] };
	type __MPX_VLS_WithComponent<N0 extends string, LocalComponents, Self> =
		N0 extends keyof LocalComponents ? Pick<LocalComponents, N0> :
		Self extends object ? { [K in N0]: Self } :
		N0 extends keyof __MPX_VLS_GlobalComponents ? Pick<__MPX_VLS_GlobalComponents, N0> :
		${checkUnknownComponents ? '{}' : '{ [K in N0]: unknown }'};
	type __MPX_VLS_FunctionalComponentCtx<T, K> = __MPX_VLS_PickNotAny<'__ctx' extends keyof __MPX_VLS_PickNotAny<K, {}>
		? K extends { __ctx?: infer Ctx } ? NonNullable<Ctx> : never : any
		, T extends (props: any, ctx: infer Ctx) => any ? Ctx : any
	>;
	type __MPX_VLS_FunctionalComponentProps<T, K> = '__ctx' extends keyof __MPX_VLS_PickNotAny<K, {}>
		? K extends { __ctx?: { props?: infer P } } ? NonNullable<P> : never
		: T extends (props: infer P, ...args: any) => any ? P
		: {};
	type __MPX_VLS_FunctionalComponent<T> = (props: ${fnPropsType}, ctx?: any) => __MPX_VLS_Element & {
		__ctx?: {
			attrs?: any,
			slots?: T extends { ${getSlotsPropertyName()}: infer Slots } ? Slots : Record<string, any>,
			emit?: T extends { $emit: infer Emit } ? Emit : {},
			props?: ${fnPropsType},
			expose?: (exposed: T) => void,
		}
	};
	type __MPX_VLS_NormalizeSlotReturns<S, R = NonNullable<S> extends (...args: any) => infer K ? K : any> = R extends any[] ? {
		[K in keyof R]: R[K] extends infer V
			? V extends Element ? V
			: V extends new (...args: any) => infer R ? ReturnType<__MPX_VLS_FunctionalComponent<R>>
			: V extends (...args: any) => infer R ? R
			: any
			: never
	} : R;
	type __MPX_VLS_IsFunction<T, K> = K extends keyof T
		? __MPX_VLS_IsAny<T[K]> extends false
		? unknown extends T[K]
		? false
		: true
		: false
		: false;
	type __MPX_VLS_NormalizeComponentEvent<Props, Emits, onEvent extends keyof Props, Event extends keyof Emits, CamelizedEvent extends keyof Emits> = (
		__MPX_VLS_IsFunction<Props, onEvent> extends true
			? Props
			: __MPX_VLS_IsFunction<Emits, Event> extends true
				? { [K in onEvent]?: Emits[Event] }
				: __MPX_VLS_IsFunction<Emits, CamelizedEvent> extends true
					? { [K in onEvent]?: Emits[CamelizedEvent] }
					: Props
	)${checkUnknownEvents ? '' : ' & Record<string, unknown>'};
	type __MPX_VLS_UnionToIntersection<U> = (U extends unknown ? (arg: U) => unknown : never) extends ((arg: infer P) => unknown) ? P : never;
	type __MPX_VLS_OverloadUnionInner<T, U = unknown> = U & T extends (...args: infer A) => infer R
		? U extends T
		? never
		: __MPX_VLS_OverloadUnionInner<T, Pick<T, keyof T> & U & ((...args: A) => R)> | ((...args: A) => R)
		: never;
	type __MPX_VLS_OverloadUnion<T> = Exclude<
		__MPX_VLS_OverloadUnionInner<(() => never) & T>,
		T extends () => never ? never : () => never
	>;
	type __MPX_VLS_ConstructorOverloads<T> = __MPX_VLS_OverloadUnion<T> extends infer F
		? F extends (event: infer E, ...args: infer A) => any
		? { [K in E & string]: (...args: A) => void; }
		: never
		: never;
	type __MPX_VLS_NormalizeEmits<T> = __MPX_VLS_PrettifyGlobal<
		__MPX_VLS_UnionToIntersection<
			__MPX_VLS_ConstructorOverloads<T> & {
				[K in keyof T]: T[K] extends any[] ? { (...args: T[K]): void } : never
			}
		>
	>;
	type __MPX_VLS_ResolveEmits<
		Comp,
		Emits,
		TypeEmits = ${`Comp extends { __typeEmits?: infer T } ? unknown extends T ? {} : import('${lib}').ShortEmitsToObject<T> : {}`},
		NormalizedEmits = __MPX_VLS_NormalizeEmits<Emits> extends infer E ? string extends keyof E ? {} : E : never,
	> = __MPX_VLS_SpreadMerge<NormalizedEmits, TypeEmits>;
	type __MPX_VLS_ResolveDirectives<T> = {
		[K in Exclude<keyof T, keyof __MPX_VLS_GlobalDirectives> & string as \`v\${Capitalize<K>}\`]: T[K];
	};
	type __MPX_VLS_PrettifyGlobal<T> = { [K in keyof T]: T[K]; } & {};
	type __MPX_VLS_UseTemplateRef<T> = Readonly<import('${lib}').ShallowRef<T | null>>;

	function __MPX_VLS_getWxForSourceType<T extends number | string | any[] | Iterable<any>>(source: T): [
		item: T extends number ? number
			: T extends string ? string
			: T extends any[] ? T[number]
			: T extends Iterable<infer T1> ? T1
			: any,
		index: number,
	][];
	function __MPX_VLS_getWxForSourceType<T>(source: T): [
		item: T[keyof T],
		key: keyof T,
		index: number,
	][];
	function __MPX_VLS_getSlotParameters<S, D extends S>(slot: S, decl?: D):
		__MPX_VLS_PickNotAny<NonNullable<D>, (...args: any) => any> extends (...args: infer P) => any ? P : any[];
	function __MPX_VLS_asFunctionalDirective<T>(dir: T): T extends import('${lib}').ObjectDirective
		? NonNullable<T['created' | 'beforeMount' | 'mounted' | 'beforeUpdate' | 'updated' | 'beforeUnmount' | 'unmounted']>
		: T extends (...args: any) => any
			? T
			: (arg1: unknown, arg2: unknown, arg3: unknown, arg4: unknown) => void;
	function __MPX_VLS_makeOptional<T>(t: T): { [K in keyof T]?: T[K] };
	function __MPX_VLS_asFunctionalComponent<T, K = T extends new (...args: any) => any ? InstanceType<T> : unknown>(t: T, instance?: K):
		T extends new (...args: any) => any ? __MPX_VLS_FunctionalComponent<K>
		: T extends () => any ? (props: {}, ctx?: any) => ReturnType<T>
		${``}
		: T extends (...args: any) => any ? T
		: __MPX_VLS_FunctionalComponent<{}>;
	function __MPX_VLS_functionalComponentArgsRest<T extends (...args: any) => any>(t: T): 2 extends Parameters<T>['length'] ? [any] : [];
	function __MPX_VLS_asFunctionalElement<T>(tag: T, endTag?: T): (attrs: T${checkUnknownComponents ? '' : ' & Record<string, unknown>'}) => void;
	function __MPX_VLS_asFunctionalSlot<S>(slot: S): S extends () => infer R ? (props: {}) => R : NonNullable<S>;
	function __MPX_VLS_tryAsConstant<const T>(t: T): T;

	type I18nValues = { [k: string]: string } | Array<string>

	type UnwrapRefs<T> = {
    [K in keyof T]: T[K] extends import('${lib}').Ref
      ? import('${lib}').UnwrapRef<T[K]>
      : T[K] extends import('${lib}').Ref<infer V> | undefined
        ? unknown extends V
          ? undefined
          : V | undefined
        : T[K]
  }
	${defineComponentTypesContents.globalTypes()}
	${defineComponentTypesContents.runtimePropTypes()}
	${defineComponentTypesContents.scriptSetupMacroTypes()}
}
` + defineComponentTypesContents.localTypes(lib)

  return text
}
