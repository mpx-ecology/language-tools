// #region 全局声明变量（比如 webpack defs 注入的常量）
/** 版本号 */
declare const __version__: string
/** 是否为开发环境 */
declare const __is_dev__: boolean
// #endregion

declare module 'react-native-gesture-handler' {
  import type { ComponentType } from 'react'
  import type { ScrollViewProps, ViewProps } from 'react-native'

  // 导出所有可能的组件和类型
  export const ScrollView: ComponentType<ScrollViewProps>
  export const FlatList: ComponentType<any>
  export const PanGestureHandler: ComponentType<any>
  export const TapGestureHandler: ComponentType<any>
  export const LongPressGestureHandler: ComponentType<any>
  export const PinchGestureHandler: ComponentType<any>
  export const RotationGestureHandler: ComponentType<any>
  export const FlingGestureHandler: ComponentType<any>
  export const ForceTouchGestureHandler: ComponentType<any>
  export const NativeViewGestureHandler: ComponentType<any>
  export const createNativeWrapper: any
  export const Swipeable: ComponentType<any>
  export const DrawerLayout: ComponentType<any>
  export const State: any
  export const Directions: any
  export const gestureHandlerRootHOC: any
  export const GestureHandlerRootView: ComponentType<ViewProps>

  // 添加一个通用的默认导出，支持任何属性访问
  const gestureHandler: {
    [key: string]: any
  }
  export default gestureHandler
}
