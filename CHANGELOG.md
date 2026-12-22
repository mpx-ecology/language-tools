# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [1.28.1](https://github.com/mpx-ecology/language-tools/compare/v1.28.0...v1.28.1) (2026-12-22)

### Bug Fixes

* **language-core:** resolve pages from subpackage source roots ([a76484c](https://github.com/mpx-ecology/language-tools/commit/a76484cf38b9dacce4eebad68d5b036fbd421d9f))
* **language-core:** track page exports and resolve package paths ([5f19a2e](https://github.com/mpx-ecology/language-tools/commit/5f19a2e50686add458e9797e1c5f9027e3b79eca))

# [1.28.0](https://github.com/mpx-ecology/language-tools/compare/v1.26.2...v1.28.0) (2026-12-09)

### Bug Fixes

* **language-core:** handle const-enum and alias namespaces ([bb96d42](https://github.com/mpx-ecology/language-tools/commit/bb96d421c9061c3c11f9f92b588a737f132b1474))
* **language-core:** namespace global __MPX_VLS_* helpers to avoid vue.volar conflicts ([cf9abfd](https://github.com/mpx-ecology/language-tools/commit/cf9abfddaa566c22b9cbcd6f4b85a930c40c7c03))
* **language-core:** preserve directive and TS2652 checks ([70e8e9f](https://github.com/mpx-ecology/language-tools/commit/70e8e9f0f65ca43d1cbfb963d560fec966a2ed03))
* **language-core:** preserve script exports and diagnostics ([da90c71](https://github.com/mpx-ecology/language-tools/commit/da90c716656690d8ec4ccd5aa10c60bdec1c02ad))
* **language-core:** preserve script exports and inline boundaries ([d3832f1](https://github.com/mpx-ecology/language-tools/commit/d3832f16844b11c07700021e97b150551d871982))
* **language-core:** refine default export edge cases ([564555c](https://github.com/mpx-ecology/language-tools/commit/564555c701f0addbabcc207b8133b7d17c6d2fac))
* **language-service:** fix JSON enum, import and path completions ([6abdd69](https://github.com/mpx-ecology/language-tools/commit/6abdd69f118f098262b3a1c8774f7ee0271d8934))
* **language-service:** guard JSON enum edits and virtual imports ([daa9fec](https://github.com/mpx-ecology/language-tools/commit/daa9fecc22aeda206b28054e948e56f74cd37a52))
* **language-service:** stabilize template tags and Stylus highlighting ([96390df](https://github.com/mpx-ecology/language-tools/commit/96390df1efcd71beecc9a5111dbebdb3722acbd5))
* **typescript-plugin:** address PR [#211](https://github.com/mpx-ecology/language-tools/issues/211) review comments ([b1b45af](https://github.com/mpx-ecology/language-tools/commit/b1b45af6f582f64073504bdd3ba52a4b35c9e808))
* **typescript-plugin:** filter __MPX_VLS_* internals and preserve user fields ([e3cd19d](https://github.com/mpx-ecology/language-tools/commit/e3cd19d118ee50b2229d173819b8572ba1639f9c))
* **typescript-plugin:** preserve closed component registrations ([b94056a](https://github.com/mpx-ecology/language-tools/commit/b94056a7992f4a671630de7c852598d6ac3b59f3))
* **typescript-plugin:** prevent recursion and align diagnostic locations ([1bf1e7e](https://github.com/mpx-ecology/language-tools/commit/1bf1e7e2063fcc7c317f977019362070a9c18b10))

### Performance Improvements

* **typescript-plugin:** lazy-hydrate closed .mpx files, deduplicate symlinks, and speed up cold start ([bac9b2c](https://github.com/mpx-ecology/language-tools/commit/bac9b2c8525f7afa9eb17978fb406ce0c51eb1ab))

## [1.26.2](https://github.com/mpx-ecology/language-tools/compare/v1.26.1...v1.26.2) (2026-12-07)

### Bug Fixes

* **typescript-plugin:** fix close leaks and trim memory ([d0e2a50](https://github.com/mpx-ecology/language-tools/commit/d0e2a501ee64b92fc7ab02eb06ddf01990487100))

## [1.26.1](https://github.com/mpx-ecology/language-tools/compare/v1.26.0...v1.26.1) (2026-12-04)

### Bug Fixes

* **language-core:** release obsolete virtual script snapshots ([ea74856](https://github.com/mpx-ecology/language-tools/commit/ea748569113397a579941fc6d56c1dc44e0b4e2b))

# [1.26.0](https://github.com/mpx-ecology/language-tools/compare/v1.24.3...v1.26.0) (2026-11-26)

### Bug Fixes

* **core:** align macro regressions with Mpx compiler semantics ([6aa8b9e](https://github.com/mpx-ecology/language-tools/commit/6aa8b9e5ffd45b78b033c25c4f47f4a0852b0a63))
* **core:** infer registered React Native components in templates ([816dd4b](https://github.com/mpx-ecology/language-tools/commit/816dd4b574aa425df819aed064d988239757cd80))
* **core:** isolate setup macros from Vue globals ([1f1648a](https://github.com/mpx-ecology/language-tools/commit/1f1648af665c610a076fc3679c0c67a965302fb7))
* **core:** preserve macro completions and hoisted bindings ([0afa724](https://github.com/mpx-ecology/language-tools/commit/0afa72438f9103e1f57fc6489187824983f11b98))
* **core:** preserve setup macro bindings and navigation ([e0a436e](https://github.com/mpx-ecology/language-tools/commit/e0a436ebc48927bb7483d4e8c82d31683b0abe96))
* **core:** preserve template locals and capture event mappings ([a536b22](https://github.com/mpx-ecology/language-tools/commit/a536b223c909bc1b73b2f781ea546324b1b8b939))
* **core:** resolve dynamic class navigation and completion ([feb54f2](https://github.com/mpx-ecology/language-tools/commit/feb54f2abc156de508bfac3cfe9b377f5f98fe28))
* **core:** retain local completions with any context ([8091535](https://github.com/mpx-ecology/language-tools/commit/8091535dd7b31df6d43c9f6ff05fb4f2c32e67cf))
* **diagnostics:** handle localized template expression messages ([469d75a](https://github.com/mpx-ecology/language-tools/commit/469d75a6087a49f2ada918a288bb5166eea86721))
* **diagnostics:** preserve mapping callbacks and add end-to-end regressions ([9abce02](https://github.com/mpx-ecology/language-tools/commit/9abce0203bfed5a12addd15a9d1fadc8b2caf121))
* **diagnostics:** restore template expressions in TypeScript errors ([8175b75](https://github.com/mpx-ecology/language-tools/commit/8175b7547916c4cc56611b023ae1665caa5e38f0))
* **diagnostics:** standardize numeric diagnostic codes ([d5fb923](https://github.com/mpx-ecology/language-tools/commit/d5fb9238f960bfce0341c601be83788d876455c4))
* **language-core:** align withDefaults detection with the compiler ([b52a19a](https://github.com/mpx-ecology/language-tools/commit/b52a19af3b5b5e2409448a42ebe40c163f2a4e64))
* **language-core:** allow omitting props with Mpx defaults ([3a19cf7](https://github.com/mpx-ecology/language-tools/commit/3a19cf73d82791ef94b0a3678692cfe1898be2e1))
* **language-core:** check RN style bindings as template expressions ([f55eb0a](https://github.com/mpx-ecology/language-tools/commit/f55eb0a82864ed83882ee790b56e04a8c7389672))
* **language-core:** handle parenthesized props and inline spread navigation ([2ae39a2](https://github.com/mpx-ecology/language-tools/commit/2ae39a2c21dd8d04cdd326f3d0c3e78cbc11b57b))
* **language-core:** infer public component refs from wx:ref ([103341a](https://github.com/mpx-ecology/language-tools/commit/103341aa62777e66e0495bb99f0d119b97a8b585))
* **language-core:** isolate app.mpx from page targetIds ([dc194c7](https://github.com/mpx-ecology/language-tools/commit/dc194c72d3ddd391aa56f48badf03e445e63ad3d))
* **language-core:** isolate component object bindings by scope ([c4ebf28](https://github.com/mpx-ecology/language-tools/commit/c4ebf2876eb689fee6ad80bef404134d121f156f))
* **language-core:** match component registrations by exact source names ([aa3bed2](https://github.com/mpx-ecology/language-tools/commit/aa3bed2484a5791bb1863e5195903092870480d2))
* **language-core:** override same-block mixin fields by order ([5818b6c](https://github.com/mpx-ecology/language-tools/commit/5818b6c4b8d017cfc0efa9e2d70595cc76e1340d))
* **language-core:** preserve Object.assign parameter targets ([73cd5c4](https://github.com/mpx-ecology/language-tools/commit/73cd5c464b63f479c770041e261a89346898d129))
* **language-core:** preserve template props after any spreads ([df483f0](https://github.com/mpx-ecology/language-tools/commit/df483f0b53a643371def45b78f9bebf76edfd7c1))
* **language-core:** preserve trailing TypeScript directives before React Hooks ([2a77ad1](https://github.com/mpx-ecology/language-tools/commit/2a77ad1f46f43273435e07741f3c63805ab8064b))
* **language-core:** preserve TypeScript directives before React Hooks calls ([7387986](https://github.com/mpx-ecology/language-tools/commit/73879863e84539f7c6e231f05ad9ed85152da32f))
* **language-core:** refine component scope resolution ([aa56abe](https://github.com/mpx-ecology/language-tools/commit/aa56abed5ef6e01a89698c07cb4ea62ade28381e))
* **language-core:** refresh platform component dependencies on file events ([cb60c9c](https://github.com/mpx-ecology/language-tools/commit/cb60c9ca913d0d597fb1c745396a638304f7f155))
* **language-core:** resolve assigned component objects ([ab7ab71](https://github.com/mpx-ecology/language-tools/commit/ab7ab7135b83a3f8e745d2e40b99828b0ac126f3))
* **language-core:** resolve mpxTagName template identities ([3fd141c](https://github.com/mpx-ecology/language-tools/commit/3fd141caf6a0af52a018caff72a41e18228f533d))
* **language-core:** resolve platform component files consistently ([a354c85](https://github.com/mpx-ecology/language-tools/commit/a354c85ee5f1977f79080b54bc787746d0cadb7d))
* **language-core:** resolve WXS modules in template expressions ([d00a149](https://github.com/mpx-ecology/language-tools/commit/d00a149ee8651a9c7f807e9235e98a668047e758))
* **language-core:** scope diagnostic directives to WXS declarations ([f13b645](https://github.com/mpx-ecology/language-tools/commit/f13b645f3ca2a81fba00e3e256b220955d219ba2))
* **language-core:** strip index signatures from template context ([1b2df72](https://github.com/mpx-ecology/language-tools/commit/1b2df72f6198aea0442ab49cf1123b6d18df50f2))
* **language-core:** warn on duplicate setup instance fields ([470faab](https://github.com/mpx-ecology/language-tools/commit/470faab63b0f84884051045569a1e672afadc801))
* **language-service:** add dynamic JSON config schema hints ([824dc32](https://github.com/mpx-ecology/language-tools/commit/824dc32428de369fc76d902c9c451dc84fba6595))
* **language-service:** add static component JSON schema hints ([3a5533f](https://github.com/mpx-ecology/language-tools/commit/3a5533f443a5b9a53ac6b0b70ba95490b046f301))
* **language-service:** address style src review comments ([b516fb0](https://github.com/mpx-ecology/language-tools/commit/b516fb078c28bc6f9cb4cf7572a5738f15f362d8))
* **language-service:** complete numberOfLines on text and view ([990b00d](https://github.com/mpx-ecology/language-tools/commit/990b00d29751748daeb64a027694a3ec7c69cf4b))
* **language-service:** harden JSON semantic boundaries ([82e6901](https://github.com/mpx-ecology/language-tools/commit/82e690155aa441f5ffa51fe61e9a86978da43b42))
* **language-service:** match implicit exposure to compiler bindings ([9168c90](https://github.com/mpx-ecology/language-tools/commit/9168c906760d756a16631a0824e6fdad743a39c3))
* **language-service:** preserve multi-target component navigation ([3654c42](https://github.com/mpx-ecology/language-tools/commit/3654c42e0278b147c7acb49e1375a6ab61be02e0))
* **language-service:** refine JSON ranges and project invalidation ([c7c4c30](https://github.com/mpx-ecology/language-tools/commit/c7c4c303bfd52bea88979ce3319555b7cd9ba32c))
* **language-service:** skip JSON-only programs for instance diagnostics ([4d0c395](https://github.com/mpx-ecology/language-tools/commit/4d0c3958582491c6d2f1f990545bd884d2f34cfe))
* **language-service:** support JavaScript semantics in JSON scripts ([ea0ee9a](https://github.com/mpx-ecology/language-tools/commit/ea0ee9a3c624e2decc187c0c32c918510c5bc8ae))
* **language-service:** support navigation for style src files ([5491a16](https://github.com/mpx-ecology/language-tools/commit/5491a16bb48ab8e5f489f74b7185ad9c1a8c295a))
* **language-service:** warn on reserved instance data fields ([ecaca5b](https://github.com/mpx-ecology/language-tools/commit/ecaca5bf0f4a09d32326aea5fb56b5a2535dee13))
* **language-tools:** handle cached project lifecycles ([6b1ee0c](https://github.com/mpx-ecology/language-tools/commit/6b1ee0c9504ef7da426b80ae5cf35df98ab611ff))
* **navigation:** refresh application platform metadata before requests ([69e9070](https://github.com/mpx-ecology/language-tools/commit/69e9070db09a4f7f4aa70fb69d7b8bf2d870ea71))
* **references:** find statically registered component consumers ([d778421](https://github.com/mpx-ecology/language-tools/commit/d778421baf8dad3faf087db9af8cd2253551ae6d))
* **service:** complete and highlight style directives ([ae5c57a](https://github.com/mpx-ecology/language-tools/commit/ae5c57ac21f0938154e8aa93bf1694b4280b3a0d))
* **service:** complete registered application and global components ([cd6b56b](https://github.com/mpx-ecology/language-tools/commit/cd6b56b3cc5d90ddc4308560220acf524155cf27))
* **service:** register workspace components from template completions ([eaf194a](https://github.com/mpx-ecology/language-tools/commit/eaf194a309772c1b6aa0bc0aa9e8fab6458d6086))
* **service:** restore template variable and built-in binding completions ([6904660](https://github.com/mpx-ecology/language-tools/commit/69046609314cf0af381a9ff881e76f4683e24e3a))
* **typescript-plugin:** highlight numeric component tags ([7bd1dcd](https://github.com/mpx-ecology/language-tools/commit/7bd1dcdd4a728af7903f133898bb41e2cd4ee236))
* **typescript-plugin:** map definition protocol positions to source lines ([35296e3](https://github.com/mpx-ecology/language-tools/commit/35296e38719026421274487ddda042a70a0970ab))
* **typescript-plugin:** preserve raw component registration keys for highlighting ([15ce72e](https://github.com/mpx-ecology/language-tools/commit/15ce72e6b63b4803b4a42f81e1b21a02e842208c))
* **vscode:** align path underlines with native links ([25232fe](https://github.com/mpx-ecology/language-tools/commit/25232fe1dc638dfdd59c62690a73858ef90e7765))
* **vscode:** fall back to CSS for PostCSS highlighting ([0128552](https://github.com/mpx-ecology/language-tools/commit/0128552c33d5928c4649e8fd78bda1cfb8bb5a5c))
* **vscode:** highlight style directive conditions ([c003d3f](https://github.com/mpx-ecology/language-tools/commit/c003d3f628b5b8234869e44f14a612f9b98d91ec))
* **vscode:** preserve WXS scopes across line comments ([1464cbd](https://github.com/mpx-ecology/language-tools/commit/1464cbd87ad9cb24a879fbdb7758a4c3448eed18))
* **vscode:** synchronize JSON script dependencies ([e3ff85c](https://github.com/mpx-ecology/language-tools/commit/e3ff85cb4c9c58c74650f9037d81d110abe9ece8))
* **vscode:** underline multi-target component paths ([12752d5](https://github.com/mpx-ecology/language-tools/commit/12752d5f2097948bd380675a4ad8c3d668bf6d4d))

### Features

* **vscode:** highlight inline WXS as JavaScript ([21c70ac](https://github.com/mpx-ecology/language-tools/commit/21c70acc8ff2650b75e5fc012a43c3494ee41464))

### Performance Improvements

* **language-core:** avoid redundant startup diagnostics and imports ([177a6f4](https://github.com/mpx-ecology/language-tools/commit/177a6f43aa4c5a01353dc215aa80d0c511ac7651))
* **language-core:** cache component binding analysis ([df3a4be](https://github.com/mpx-ecology/language-tools/commit/df3a4be48e55f005e10d1fc82e411502a9100201))
* **language-core:** reduce component resolution and JSON startup work ([bbefb80](https://github.com/mpx-ecology/language-tools/commit/bbefb80ee70fedf53ce7598e53bab7b0489b0437))
* **language-core:** reuse component resolution across source files ([93d9437](https://github.com/mpx-ecology/language-tools/commit/93d943712a162d89b0bfdd47bce10af07e045e14))
* **language-core:** reuse filesystem probes during project startup ([88554af](https://github.com/mpx-ecology/language-tools/commit/88554aff556e206e9c4b859d4c009c49dfcfd20f))
* **language-core:** reuse package scopes and inherited component imports ([3ecf140](https://github.com/mpx-ecology/language-tools/commit/3ecf140e66fb5c54d58cf7a5577de172d45d0e97))
* **language-core:** reuse setup syntax in instance field diagnostics ([0534404](https://github.com/mpx-ecology/language-tools/commit/0534404dd70c2210a1311cc91deaa199481f7b7e))
* **language-tools:** reduce template and graph startup work ([5c9d52b](https://github.com/mpx-ecology/language-tools/commit/5c9d52b163a0e14eb9b8ec7124b92a54ededb74f))
* **language-tools:** reuse startup syntax and omit source padding ([72e2ced](https://github.com/mpx-ecology/language-tools/commit/72e2cedb7d3a7e15dd7f78bfc5ba3cb3a5f74ca6))
* **typescript-plugin:** generate only the service script in tsserver ([8e41b85](https://github.com/mpx-ecology/language-tools/commit/8e41b85bf3b2d43cecfcd36ee8be6825d8eb22ac))

## [1.24.3](https://github.com/mpx-ecology/language-tools/compare/v1.24.2...v1.24.3) (2026-10-29)

### Bug Fixes

* **vscode:** restore Mpx minimap section headers ([baf2222](https://github.com/mpx-ecology/language-tools/commit/baf22222ec1d53b0e0926579f657e578f009014e))

## [1.24.2](https://github.com/mpx-ecology/language-tools/compare/v1.24.1...v1.24.2) (2026-08-20)

### Bug Fixes

* **core:** preserve setup prop types in template context ([1f40112](https://github.com/mpx-ecology/language-tools/commit/1f40112245c1f1c994769824f31fb3942517e4e3))

## [1.24.1](https://github.com/mpx-ecology/language-tools/compare/v1.24.0...v1.24.1) (2026-07-23)

### Features

* add component-runtime-props for runtime property handling and update index.mpx ([91f607f](https://github.com/mpx-ecology/language-tools/commit/91f607fb321333c647e5840cf27621d66f70088b))

# [1.24.0](https://github.com/mpx-ecology/language-tools/compare/v1.22.6...v1.24.0) (2026-07-23)

### Bug Fixes

* update component options and settings for improved type handling and debugging ([f655735](https://github.com/mpx-ecology/language-tools/commit/f6557355982337e8051d13d1b453c900c8181776))

### Features

* add component options examples and improve type inference handling in templates ([b632db6](https://github.com/mpx-ecology/language-tools/commit/b632db665256b18d9f59de12d8f134533a19ee21))
* add event handling to component-options and improve prop type checks ([9b7a9ab](https://github.com/mpx-ecology/language-tools/commit/9b7a9abea160b3524d3cde33d292c2b46c15c1c3))
* add vitest for testing, update pnpm workspace, and implement component tests ([cb3a680](https://github.com/mpx-ecology/language-tools/commit/cb3a680ca5de1a4cf21aab5b899f66c2dfbd57ad))
* enhance component import handling and improve custom data request validation ([789b7d1](https://github.com/mpx-ecology/language-tools/commit/789b7d1fe8d8edee4b403e3c4aa4c1fddf41ba66))
* enhance component structure and add new component without properties ([78efa51](https://github.com/mpx-ecology/language-tools/commit/78efa51917652a1b42e37188675e28584c388cc2))
* enhance prop handling with at-mode checks and add getAtModeBaseName utility ([68e68a2](https://github.com/mpx-ecology/language-tools/commit/68e68a2ab1eadd0d24f065f090bdd3d6ae8bc170))
* implement synchronous resolution for using components paths in JSON files ([dc1fe73](https://github.com/mpx-ecology/language-tools/commit/dc1fe73e7dd27894ed10040fc711a42074d8ef94))
* support type checking and completion for custom component props ([fd71c11](https://github.com/mpx-ecology/language-tools/commit/fd71c1199724ba1d3bc95e3e2de90d7d17b1e102))
* 支持自定义组件props类型提示支持, close: https://github.com/mpx-ecology/language-tools/issues/86 ([d35a9dc](https://github.com/mpx-ecology/language-tools/commit/d35a9dccc1bf7fde6d22b9609c2b7d12fc495602))

## [1.22.6](https://github.com/mpx-ecology/language-tools/compare/v1.22.5...v1.22.6) (2026-07-01)

### Features

* add new attributes and descriptions for RN environment components ([26c1350](https://github.com/mpx-ecology/language-tools/commit/26c135079798c2603043e134f49120b456670d2e))

## [1.22.5](https://github.com/mpx-ecology/language-tools/compare/v1.22.4...v1.22.5) (2026-06-23)

**Note:** Version bump only for package mpx-language-tools-bk

## [1.22.4](https://github.com/mpx-ecology/language-tools/compare/v1.22.3...v1.22.4) (2026-06-22)

### Bug Fixes

* rename publish:npm script to npm:publish for consistency ([28d61e8](https://github.com/mpx-ecology/language-tools/commit/28d61e8cec4c8764d5804c4617bd601826c9bc64))

### Features

* 支持模版标签的右键查看定义的跳转 ([afbadbe](https://github.com/mpx-ecology/language-tools/commit/afbadbede9a30811de9c3d0aa020c848312eb1df))

## [1.22.3](https://github.com/mpx-ecology/language-tools/compare/v1.22.2...v1.22.3) (2026-05-28)

### Bug Fixes

* update publish:npm script to include build command ([cbbe880](https://github.com/mpx-ecology/language-tools/commit/cbbe8800b6d9ef75c71eab720d5cace464ba1e2a))

## [1.22.2](https://github.com/mpx-ecology/language-tools/compare/v1.22.1...v1.22.2) (2026-05-28)

**Note:** Version bump only for package mpx-language-tools-bk

## [1.22.1](https://github.com/mpx-ecology/language-tools/compare/v1.22.0...v1.22.1) (2026-05-28)

**Note:** Version bump only for package mpx-language-tools-bk

# [1.22.0](https://github.com/mpx-ecology/language-tools/compare/v1.20.0...v1.22.0) (2026-05-28)

### Bug Fixes

* enhance handling of MPX directive comments in Stylus formatting ([edd7a2d](https://github.com/mpx-ecology/language-tools/commit/edd7a2dd026e8021848d41d0517d9c6b9b1b5d1d))

### Features

* add standalone agent mode and component goToDefinition ([296805d](https://github.com/mpx-ecology/language-tools/commit/296805d1d74e4fdd00f583c3186b89a31e778194))
* enhance MpxLanguageServicePlugins with componentDefinitionProvider option ([9dab453](https://github.com/mpx-ecology/language-tools/commit/9dab453f833661d1659ae21a16ff1dac85c5f27d))

# [1.20.0](https://github.com/mpx-ecology/language-tools/compare/v1.18.5...v1.20.0) (2026-03-09)

### Bug Fixes

* enhance TypeScript integration and add support for 'mpx' language ([7e7c071](https://github.com/mpx-ecology/language-tools/commit/7e7c0713e193053771cf81baa165fffc018562c5))
* improve `parseUsingComponentsWithJs` ([50755aa](https://github.com/mpx-ecology/language-tools/commit/50755aaf7884ec4e2203639501e03b19ad245e71))
* improve UnwrapRefs type to handle optional Ref types ([3474ecb](https://github.com/mpx-ecology/language-tools/commit/3474ecbec2c96c5c2f0f6b14ffe6453bbeb56bd5))
* review rollback ([67b18ab](https://github.com/mpx-ecology/language-tools/commit/67b18ab2604fe5015a6b53ef18866cd48ff8a9f9))
* 修复volar 虚拟文件和真实文件映射位置 ([ed9d307](https://github.com/mpx-ecology/language-tools/commit/ed9d3079772b31340c1987671f06d8aad62416ff))
* 过滤原生标签,不进行格式化路径 ([c305b12](https://github.com/mpx-ecology/language-tools/commit/c305b12bef8aa859e78ca4669c804ddf7a2d323b))

### Features

* review update ([de8bb4e](https://github.com/mpx-ecology/language-tools/commit/de8bb4e2c199c856160d4b2c432254436299d4b4))
* 组件路径补全（mvp） ([6f19f1d](https://github.com/mpx-ecology/language-tools/commit/6f19f1d00ec71ee32778623d877b374142e1c6fe))
* 限制triggerCharacters ([cc58d5c](https://github.com/mpx-ecology/language-tools/commit/cc58d5c8dbca96b1035be27b93a99b8ffa2683dc))

## [1.18.5](https://github.com/mpx-ecology/language-tools/compare/v1.18.4...v1.18.5) (2026-01-08)

### Features

* **language-service:** add mpx style directive comments completion plugin ([1f30870](https://github.com/mpx-ecology/language-tools/commit/1f308700ef9021681155a9f6eb36d6fa9d8e9256))

## [1.18.4](https://github.com/mpx-ecology/language-tools/compare/v1.18.3...v1.18.4) (2025-12-17)

### Bug Fixes

* **package:** update package manager version to pnpm@10.26.0 ([0795058](https://github.com/mpx-ecology/language-tools/commit/079505887cb3c4502cf31f9d490f9b0f2e3c87df))
* **vscode:** update attribute syntax highlighting for at platforms ([8b22e2e](https://github.com/mpx-ecology/language-tools/commit/8b22e2e6ceb52864de9d6b1bb4ae2c9f7253c14f))

## [1.18.3](https://github.com/mpx-ecology/language-tools/compare/v1.18.2...v1.18.3) (2025-12-15)

### Bug Fixes

* **vscode:** improve interpolation attribute syntax highlighting ([891a3dd](https://github.com/mpx-ecology/language-tools/commit/891a3ddec51c6e78a067ae994d0f147152a71dfa))

## [1.18.2](https://github.com/mpx-ecology/language-tools/compare/v1.18.1...v1.18.2) (2025-12-10)

### Bug Fixes

* **vscode:** enhance textmate grammars for mpx directives syntax highlighting ([67d1f35](https://github.com/mpx-ecology/language-tools/commit/67d1f354af8010e74395b9dd801525093c919b4b))
* **vscode:** update embedded expressions syntax ([024a94c](https://github.com/mpx-ecology/language-tools/commit/024a94c857c9f1b19f3541c113c8e26f83d8b61f))

## [1.18.1](https://github.com/mpx-ecology/language-tools/compare/v1.18.0...v1.18.1) (2025-12-05)

### Bug Fixes

* enhance computedSfc and mpx-sfc for improved symbol handling ([87e9a39](https://github.com/mpx-ecology/language-tools/commit/87e9a39c8e0f693b6e02679e261ea4b8dc5aec5c))

### Features

* review update ([d61bffd](https://github.com/mpx-ecology/language-tools/commit/d61bffdd15e46953eb3e77a98822534f58bb0050))

# [1.18.0](https://github.com/mpx-ecology/language-tools/compare/v1.16.1...v1.18.0) (2025-12-04)

### Features

* add flatten styles command for mpx2rn (experiment) ([ab38f41](https://github.com/mpx-ecology/language-tools/commit/ab38f41c4b9f6094c81952642a8fc92b871233ef))
* clarify flatten styles command and output messages (experiment) ([fc76ef6](https://github.com/mpx-ecology/language-tools/commit/fc76ef61ad881b95dae7549c935a1f8224652c84))
* update flatten styles command and improve error messages for better clarity ([48cac64](https://github.com/mpx-ecology/language-tools/commit/48cac64ff2b53bea01a176b056582bf7bb74ec71))
* **vscode:** enhance flatten styles command with conflict and error formatting ([ae33ec2](https://github.com/mpx-ecology/language-tools/commit/ae33ec246b6f10e3527a2cca8f04b1cf854fcae6))

## [1.16.1](https://github.com/mpx-ecology/language-tools/compare/v1.16.0...v1.16.1) (2025-12-01)

### Bug Fixes

* **vscode:** improve mpx-interpolation-attr tm syntaxes ([0b1194a](https://github.com/mpx-ecology/language-tools/commit/0b1194ae91f78104f707b5aeb62eaa2b918a9a60))

# [1.16.0](https://github.com/mpx-ecology/language-tools/compare/v1.14.3...v1.16.0) (2025-11-30)

### Bug Fixes

* **core:** avoid duplicate prompts when autocompleting setup template variables ([8a7304e](https://github.com/mpx-ecology/language-tools/commit/8a7304eb6b5fa0180d9a467cddce6df7f6ac6f39))
* **docs:** correct Deepwiki link reference in README ([cd404e4](https://github.com/mpx-ecology/language-tools/commit/cd404e4e083725778f3c857f472d90fcef9a7c42))
* **vscode:** update embedded HTML string scope for better TypeScript integration ([ebbc217](https://github.com/mpx-ecology/language-tools/commit/ebbc21767413dbc2ac0d9ad998bf632e9c1cbc18))

### Features

* **vscode:** support autocompletion for template attribute value interpolation ([73ac363](https://github.com/mpx-ecology/language-tools/commit/73ac363abbf95903f9881069c59e5828441f335c))

## [1.14.3](https://github.com/mpx-ecology/language-tools/compare/v1.14.2...v1.14.3) (2025-11-12)

### Bug Fixes

* 增加usingComponents为短属性命名时的解析 ([105ebf9](https://github.com/mpx-ecology/language-tools/commit/105ebf98e8c114c504470e48649259a7abf79dc4))

### Features

* **service:** update MpxRNCompUrl and add new component definitions ([79fa19b](https://github.com/mpx-ecology/language-tools/commit/79fa19b87ab49ac7cf90d53331e5ac9c241b3e1e))

## [1.14.2](https://github.com/mpx-ecology/language-tools/compare/v1.14.1...v1.14.2) (2025-10-10)

### Bug Fixes

* plugin component path ([8f69267](https://github.com/mpx-ecology/language-tools/commit/8f6926716bfb8ce03c2861085248f242e1228001))

## [1.14.1](https://github.com/mpx-ecology/language-tools/compare/v1.14.0...v1.14.1) (2025-09-25)

### Bug Fixes

* template view break-wrap ([dc1094f](https://github.com/mpx-ecology/language-tools/commit/dc1094f35f68c63dc7ed663face94f704d572fac))

### Features

* **service:** align prettier formatter with `vue` parser ([c3cd31b](https://github.com/mpx-ecology/language-tools/commit/c3cd31bc9c982d6d406ee73aead65af69784626c))
* **service:** enhance prettier formatter ([801a49e](https://github.com/mpx-ecology/language-tools/commit/801a49e68ca3ecac8f1673d2b747cb30bb2e1495))
* **service:** little refactor ([62437de](https://github.com/mpx-ecology/language-tools/commit/62437decd7f327753a46db99c494cade3492f1ab))
* 去除 HTML 内置标签src、href等属性的跳转功能，避免与{{ xxx }}内的路径冲突 ([c59caa6](https://github.com/mpx-ecology/language-tools/commit/c59caa6f5f91668b52b6a24271a8d268134b3c35))

# [1.14.0](https://github.com/mpx-ecology/language-tools/compare/v1.12.3...v1.14.0) (2025-09-17)

### Features

* **core:** update usingComponents handling and style adjustments ([327971b](https://github.com/mpx-ecology/language-tools/commit/327971b5076b2817b6117aac815e48b880b9f4bb))
* review ([0800ec0](https://github.com/mpx-ecology/language-tools/commit/0800ec0eb9dde130a3c6a1e9418795bda7129965))
* review ([df04309](https://github.com/mpx-ecology/language-tools/commit/df043093fd2032db0a4941f91b5120de9d7433d2))
* **service:** enhance error handling in stylus color parsing ([82cadca](https://github.com/mpx-ecology/language-tools/commit/82cadcada528302d0ab4df9357dc66f89b13ab9e))
* **service:** refactor stylus colors parsing ([04d088f](https://github.com/mpx-ecology/language-tools/commit/04d088fb027e025cdad4c1dfa53d7bf8d6abf12e))
* update ([3658f42](https://github.com/mpx-ecology/language-tools/commit/3658f42ef2ab335958626ddbc44c8cadd0655566))
* **vscode:** support interpolation decorators like Vue ([6c89d68](https://github.com/mpx-ecology/language-tools/commit/6c89d68668a7e3dcab1e0a926a85b470b4efbb27))
* 增强正则逻辑，处理命中id选择器情况 ([7a16220](https://github.com/mpx-ecology/language-tools/commit/7a1622068f0f917491d6c9be810d7d239ab95b2c))
* 支持mpx文件css样式颜色调色板显示和更改颜色 ([4809101](https://github.com/mpx-ecology/language-tools/commit/4809101fc41f33375a50be32052a47751b7a601c))

## [1.12.3](https://github.com/mpx-ecology/language-tools/compare/v1.12.2...v1.12.3) (2025-09-08)

### Features

* refactor prettier integration and add bracket spacing formatting ([b564e66](https://github.com/mpx-ecology/language-tools/commit/b564e6688df97be4328d43a6af390efaf2ac05b2))
* support prettier formatter for template ([215e0a2](https://github.com/mpx-ecology/language-tools/commit/215e0a2bc0c452fe3e6a702632f1cc3e2856e19f))
* **vscode:** update formatting config tips ([0a721c5](https://github.com/mpx-ecology/language-tools/commit/0a721c5c1fa66bb08f584d631dfcac1c5aa6373c))

## [1.12.2](https://github.com/mpx-ecology/language-tools/compare/v1.12.1...v1.12.2) (2025-09-04)

### Features

* **core:** enhance Object.assign parsing for `usingComponents` ([f2f52fc](https://github.com/mpx-ecology/language-tools/commit/f2f52fc1687f1432025a70d6e9c75191f1e78b4b))
* **core:** support link and diagnostics for pages ([85c683d](https://github.com/mpx-ecology/language-tools/commit/85c683df601d8cf278e22e580ea5edf92117eaeb))

## [1.12.1](https://github.com/mpx-ecology/language-tools/compare/v1.12.0...v1.12.1) (2025-09-02)

### Bug Fixes

* **core:** enhance usingComponents parsing ([f8c061a](https://github.com/mpx-ecology/language-tools/commit/f8c061a1ffe18d5281a198e290e299ad266e8eda))

# [1.12.0](https://github.com/mpx-ecology/language-tools/compare/v1.10.1...v1.12.0) (2025-09-01)

### Features

* add Prettier formatting configuration options ([ea8fcf9](https://github.com/mpx-ecology/language-tools/commit/ea8fcf9165813b662ee52c859c9f1e2a5fdb6b44))
* **core:** enhance `parseUsingComponentsWithJs` ([83fd54a](https://github.com/mpx-ecology/language-tools/commit/83fd54a520b47602352ad7c6ac028b877dcd6589))
* prettier formatting support script initial indent formatting config and json_js module ([9aa6bd6](https://github.com/mpx-ecology/language-tools/commit/9aa6bd6ef2be89edde09c7270704543905b9fabe))
* review ([230e449](https://github.com/mpx-ecology/language-tools/commit/230e449ab2d8739ddfdd9384a985c441299cc351))
* **service:** introduce prettier formatter for script js/ts ([d0061ce](https://github.com/mpx-ecology/language-tools/commit/d0061ceab349ae00558b0a79f8c75fcd0d87507b))
* **service:** resolve prettier dynamically ([80b9222](https://github.com/mpx-ecology/language-tools/commit/80b9222ff091d2d0c88573b0078d64e0d02dfb65))
* **vscode:** enhance Prettier integration tips ([37741db](https://github.com/mpx-ecology/language-tools/commit/37741dbc3f1c61a92821312c1a659468a1a0b502))

## [1.10.1](https://github.com/mpx-ecology/language-tools/compare/v1.10.0...v1.10.1) (2025-08-27)

### Features

* **service:** enhance completion items for Mpx built-in components ([4eaeaf2](https://github.com/mpx-ecology/language-tools/commit/4eaeaf2a8ba8e169d23c83c27dc31ef294dffe9d))

# [1.10.0](https://github.com/mpx-ecology/language-tools/compare/v1.8.5...v1.10.0) (2025-08-19)

### Bug Fixes

* **core:** enhance component handling and support for external components in code generation ([b389d9f](https://github.com/mpx-ecology/language-tools/commit/b389d9f9f05152256726ce5da526ab51f8e4976a))

### Features

* **core:** support document link for dynamic component range ([ff422c6](https://github.com/mpx-ecology/language-tools/commit/ff422c6dcef51984013da5a5771ce7d5e2f9fe1c))
* review ([b3f51cc](https://github.com/mpx-ecology/language-tools/commit/b3f51cc59bfa87816207ba5e10997b1ef3f36c6a))
* review ([c835370](https://github.com/mpx-ecology/language-tools/commit/c835370ce01e095f36bf097ff49aaadf482e84af))

## [1.8.5](https://github.com/mpx-ecology/language-tools/compare/v1.8.4...v1.8.5) (2025-08-18)

### Bug Fixes

* **core:** support event param `$event` codegen for compound expression ([b5707e2](https://github.com/mpx-ecology/language-tools/commit/b5707e2b73bba49d77a711f7209e05e3df0e0031))

### Features

* **core:** implement `defineOptions` handling in script setup and template generation ([c55cb63](https://github.com/mpx-ecology/language-tools/commit/c55cb63c50621398a9f28ee938f2f775bdc76db7))
* **core:** implement `onReactHooksExec` codegen in script setup ([d57b836](https://github.com/mpx-ecology/language-tools/commit/d57b8365d1c2c050bda3f99088645769084cc23f))
* **inspect:** add `defineOptions` options ([6341753](https://github.com/mpx-ecology/language-tools/commit/6341753482cb7d0a6699a5622a175900c405cadf))
* **inspect:** add `defineOptions` test case ([7fbf5da](https://github.com/mpx-ecology/language-tools/commit/7fbf5daa19dd0689591b389ebcbd9bf67e5ee206))
* review ([96b9b29](https://github.com/mpx-ecology/language-tools/commit/96b9b295885bcbeb01e2f775639dbcdc4ea4a9a6))

## [1.8.4](https://github.com/mpx-ecology/language-tools/compare/v1.8.3...v1.8.4) (2025-08-14)

### Bug Fixes

* **core:** enhance `parseResult.source.loc` for `wx:for` in `updateSFCTemplate` ([115d499](https://github.com/mpx-ecology/language-tools/commit/115d49917ebcb8c9317a3f83f467883e6285af88))

### Features

* review ([1bde9e2](https://github.com/mpx-ecology/language-tools/commit/1bde9e25d25a546f1c17c67fa95563215c1d70a5))

## [1.8.3](https://github.com/mpx-ecology/language-tools/compare/v1.8.2...v1.8.3) (2025-08-12)

### Bug Fixes

* **core:** enhance codegen for style url value ([0e3f7e0](https://github.com/mpx-ecology/language-tools/commit/0e3f7e0435e2c3c1277b8077082850b83244284f))
* **core:** prevent duplicate error reporting in options component ([9f18ccd](https://github.com/mpx-ecology/language-tools/commit/9f18ccd5a474aa92e650155d05f33f927524f708))

## [1.8.2](https://github.com/mpx-ecology/language-tools/compare/v1.8.1...v1.8.2) (2025-08-11)

### Bug Fixes

* enhance codegen for `capture:` and `capture` ([b814923](https://github.com/mpx-ecology/language-tools/commit/b814923edb31b67d45590dc90fe8f8eb9e00ba3f))
* enhance formatter for mustache props ([7d550d2](https://github.com/mpx-ecology/language-tools/commit/7d550d218b682a1ece12e1b8b01acfbb2e82c873))

### Features

* enhance component paths resolve for spread assignments ([c67a0bb](https://github.com/mpx-ecology/language-tools/commit/c67a0bbc85440ed806f8c5cb58538d5ecfda8243))
* format test cases ([d85a5a3](https://github.com/mpx-ecology/language-tools/commit/d85a5a32532483977a1eeb6fff79a1bf1d9b2aba))

## [1.8.1](https://github.com/mpx-ecology/language-tools/compare/v1.8.0...v1.8.1) (2025-08-07)

### Features

* enhance musatche handler for `style` and `class` ([ecd2d8c](https://github.com/mpx-ecology/language-tools/commit/ecd2d8cf02d74b8d5c5624f5f47918076c873152))

# [1.8.0](https://github.com/mpx-ecology/language-tools/compare/v1.6.2...v1.8.0) (2025-08-06)

### Features

* **core:** support codegen for `[REACTHOOKSEXEC]` option ([a025239](https://github.com/mpx-ecology/language-tools/commit/a0252399fd04df430e06ee6517af307e0880d66a))
* enhance template handling with mustache syntax and improve formatting options ([a7ce3ad](https://github.com/mpx-ecology/language-tools/commit/a7ce3ad1e2f5c0686d28a928c95840c2f8b9d3d3))
* review ([f1c6073](https://github.com/mpx-ecology/language-tools/commit/f1c6073d4d65364f827ecbfd9d80d8125ed3093f))

## [1.6.2](https://github.com/mpx-ecology/language-tools/compare/v1.6.1...v1.6.2) (2025-08-01)

**Note:** Version bump only for package mpx-language-tools-core

## [1.6.1](https://github.com/mpx-ecology/language-tools/compare/v1.6.0...v1.6.1) (2025-07-31)

### Bug Fixes

* enhance tab/space formatting option for stylus ([81970bf](https://github.com/mpx-ecology/language-tools/commit/81970bfd5c5fb38bc9bfc7465065fadc768e0d15))

# [1.6.0](https://github.com/mpx-ecology/language-tools/compare/v1.4.1...v1.6.0) (2025-07-30)

### Bug Fixes

* enhance directive comments for `wx:if` ([40dff73](https://github.com/mpx-ecology/language-tools/commit/40dff73ac7a2b01c527b073514e168fd9e0d943b))

### Features

* add autoinsert space plugin for template ([aba84ba](https://github.com/mpx-ecology/language-tools/commit/aba84bae92561da2ba2b6db69fdfbd09d8a6ffcf))
* add template directive comments completion ([5e92b72](https://github.com/mpx-ecology/language-tools/commit/5e92b72907407ac8069a4bbbeec1ecc0f5976787))

## [1.4.1](https://github.com/mpx-ecology/language-tools/compare/v1.4.0...v1.4.1) (2025-07-29)

### Bug Fixes

* resolve native components path for `usingComponents` ([885fbf5](https://github.com/mpx-ecology/language-tools/commit/885fbf59c15b12a84e50d0f1618e586fbcb4c414))

### Features

* add template formatter option `bracketSpacing` ([6c3b6d1](https://github.com/mpx-ecology/language-tools/commit/6c3b6d1b07bff8b674d929586d9d7a49a226158d))

# [1.4.0](https://github.com/mpx-ecology/language-tools/compare/v1.2.8...v1.4.0) (2025-07-26)

### Bug Fixes

* bind event expression generation ([4b08b3f](https://github.com/mpx-ecology/language-tools/commit/4b08b3f6c527f91acb2e0d4ab6a00da83933b3f5))
* compatible with Windows file path protocol ([e07eb3d](https://github.com/mpx-ecology/language-tools/commit/e07eb3d4ad037e47ea76a51d9ff475158f276569))
* correct custom component redirection on Windows ([acbb740](https://github.com/mpx-ecology/language-tools/commit/acbb74018e493dd2bb2cbabb84ed5cad1ece7f0f))
* review ([9545078](https://github.com/mpx-ecology/language-tools/commit/9545078e50155596f40c31e502ca498430068236))

### Features

* enhance template formatting ([997ed10](https://github.com/mpx-ecology/language-tools/commit/997ed10e21345d1526ce60d5e24f96cca8d65a64))
* support Stylus formatter with built-in data ([b418f16](https://github.com/mpx-ecology/language-tools/commit/b418f16a19b828541e23160aabffee3290b573e0))

## [1.2.8](https://github.com/mpx-ecology/language-tools/compare/v1.2.7...v1.2.8) (2025-07-24)

### Bug Fixes

* remove unused file ([305bc4b](https://github.com/mpx-ecology/language-tools/commit/305bc4b36329ce5e335712c451702f1f24ce18da))

### Features

* support stylus formatting with `stylus-supremacy` ([b1a6aaa](https://github.com/mpx-ecology/language-tools/commit/b1a6aaa57b6bc3bf4eabc7bdd4520cdd1a226e67))

## [1.2.7](https://github.com/mpx-ecology/language-tools/compare/v1.2.6...v1.2.7) (2025-07-24)

### Bug Fixes

* **core:** enhance codegen for bind event ([7f93660](https://github.com/mpx-ecology/language-tools/commit/7f936608e61d89845eab7fbf805ee458f7d6843e))

## [1.2.6](https://github.com/mpx-ecology/language-tools/compare/v1.2.4...v1.2.6) (2025-07-23)

### Bug Fixes

* review ([90979a8](https://github.com/mpx-ecology/language-tools/commit/90979a83bc7c12d6471b57ad8da7cbf7044142bb))

### Features

* implement compiler errors handling for mpx template transformations ([d282594](https://github.com/mpx-ecology/language-tools/commit/d28259420b593ba4ea94eb6b59ffaf0828c68e56))

## [1.2.5](https://github.com/mpx-ecology/language-tools/compare/v1.2.4...v1.2.5) (2025-07-23)

**Note:** Version bump only for package mpx-language-tools-core

## [1.2.4](https://github.com/mpx-ecology/language-tools/compare/v1.2.3...v1.2.4) (2025-07-22)

### Bug Fixes

* enhance `wx:If` processing logic for static string ([65dbfae](https://github.com/mpx-ecology/language-tools/commit/65dbfaef6625a27adb7291b4ddaf8ec50bd70a36))
* refine `wx:if` handling and improve whitespace management in templates ([216a2ff](https://github.com/mpx-ecology/language-tools/commit/216a2ff3f26809161e736a6fddec0598f9e4930c))
* review ([95f0bfa](https://github.com/mpx-ecology/language-tools/commit/95f0bfa0b831341aa037e9dd4dd3ce4587fe4978))

### Features

* enhance `wx:if` handling and support compiler error diagnostics for templates ([0151bf4](https://github.com/mpx-ecology/language-tools/commit/0151bf43508c696cda3d289fb1a73fd0c2d1126c))
* resolve node modules by filename ([c3384e8](https://github.com/mpx-ecology/language-tools/commit/c3384e8720d64ad9336c75eb7f579dccc8e4b162))

## [1.2.3](https://github.com/mpx-ecology/language-tools/compare/v1.2.2...v1.2.3) (2025-07-21)

### Bug Fixes

* enhance provideDiagnostics for mpx json schema ([defac98](https://github.com/mpx-ecology/language-tools/commit/defac989c71730e1e5ecce2574b76e10c66d1f3e))

## [1.2.2](https://github.com/mpx-ecology/language-tools/compare/v1.2.1...v1.2.2) (2025-07-17)

### Bug Fixes

* resolve directory path of usingComponents ([66dcc5b](https://github.com/mpx-ecology/language-tools/commit/66dcc5be5e102e8bff336ea634db4953f403c004))

## [1.2.1](https://github.com/mpx-ecology/language-tools/compare/v1.2.0...v1.2.1) (2025-07-17)

### Bug Fixes

* review ([6dda9c7](https://github.com/mpx-ecology/language-tools/commit/6dda9c7e18327a211b6539c89b94887c1b554e9c))
* **service:** resolve valueSet conflict with html default data ([8ca48bd](https://github.com/mpx-ecology/language-tools/commit/8ca48bd44909846efdb5c1b12d023a4e659c95d4))
* update completion provider ([102613a](https://github.com/mpx-ecology/language-tools/commit/102613a16798b028b9ce7fce2c54758e474ca160))
* update custom component description format to use markdown ([19097d9](https://github.com/mpx-ecology/language-tools/commit/19097d90c17619469a77f0b288a4bc04721a735e))

### Features

* **service:** wip update arribute description message ([51b919b](https://github.com/mpx-ecology/language-tools/commit/51b919b478da44dae44ded6b49833bcd0deb4eb5))
* **service:** wip update arribute description message ([0bc968d](https://github.com/mpx-ecology/language-tools/commit/0bc968d1d677dd9738f91bd1a0e70d4ab44f85f0))

# [1.2.0](https://github.com/mpx-ecology/language-tools/compare/v1.0.4...v1.2.0) (2025-07-16)

### Bug Fixes

* review ([0ea6118](https://github.com/mpx-ecology/language-tools/commit/0ea6118b60eefdf486ad00813ae1287792e56716))
* review ([dbb7849](https://github.com/mpx-ecology/language-tools/commit/dbb7849a60ce77abb3b44783d7607bba9556be72))

### Features

* enhance json usingComponents paths handler and add errors diagnostics for mpx json ([a0bc4dc](https://github.com/mpx-ecology/language-tools/commit/a0bc4dcd6f05b32d533124229c16f59f03c37783))
* **service:** support schema for mpx json ([06fcfa2](https://github.com/mpx-ecology/language-tools/commit/06fcfa29348d389d1ce7cffbc5a9c6739bde6e1d))
* **service:** support usingComponents document link for json-js ([a819598](https://github.com/mpx-ecology/language-tools/commit/a8195986d14b8c43cfd3599b17e99fd7cc2c3fcc))
* **service:** update json schema ([4479a50](https://github.com/mpx-ecology/language-tools/commit/4479a50316969b6a621deab07d49119ae419c536))

## [1.0.4](https://github.com/mpx-ecology/language-tools/compare/v1.0.3...v1.0.4) (2025-07-15)

### Features

* **service:** update attrs info ([701fea6](https://github.com/mpx-ecology/language-tools/commit/701fea611252df6891f00336b6fe85ed31fab34d))
* **service:** wip add the attributes of the tag ([55a9266](https://github.com/mpx-ecology/language-tools/commit/55a9266618dc1983b98f671d8337cf29af00f1aa))
* **service:** wip add the attributes of the tag ([758f164](https://github.com/mpx-ecology/language-tools/commit/758f164f60544db4aef16994bd6d0802aa8ba509))

## [1.0.3](https://github.com/mpx-ecology/language-tools/compare/v1.0.2...v1.0.3) (2025-07-14)

**Note:** Version bump only for package mpx-language-tools-core

## [1.0.2](https://github.com/mpx-ecology/language-tools/compare/v1.0.1...v1.0.2) (2025-07-14)

**Note:** Version bump only for package mpx-language-tools-core

## [1.0.1](https://github.com/mpx-ecology/language-tools/compare/v1.0.0...v1.0.1) (2025-07-14)

**Note:** Version bump only for package mpx-language-tools-core

# [1.0.0](https://github.com/mpx-ecology/language-tools/compare/v0.3.0...v1.0.0) (2025-07-14)

### Bug Fixes

* filter comment when find ifNode prev node ([b52acdb](https://github.com/mpx-ecology/language-tools/commit/b52acdb5cde41d688325178b7d84974a09107afb))
* rename autofix.ci ([73aa68a](https://github.com/mpx-ecology/language-tools/commit/73aa68a81651760fccf2774d3bf2d8295adeffdd))
* wx condition ([a9704d8](https://github.com/mpx-ecology/language-tools/commit/a9704d8a81805c1eeed749663a5663f7655566e3))

### Features

* clean code ([7183dd8](https://github.com/mpx-ecology/language-tools/commit/7183dd859830da6f171a71f932e15ab59365b6ca))
* **core:** completion component type inference ([ee94e6c](https://github.com/mpx-ecology/language-tools/commit/ee94e6c359cb0a2203d7cd96e7f5be7c7799edec))
* **core:** completion component type inference ([6349b9a](https://github.com/mpx-ecology/language-tools/commit/6349b9aab0ed2d1bc43b84eeec5ffe80f60a2e51))
* **core:** completion component type inference ([0182f1a](https://github.com/mpx-ecology/language-tools/commit/0182f1adb8e7872e33c5a13e67e632996cedf28b))
* **core:** enhance codegen for attributesValue ([b41754e](https://github.com/mpx-ecology/language-tools/commit/b41754ee2552e260dcf3fd9f303b4f5fdf66518d))
* **core:** WIP add component types ([e6c304d](https://github.com/mpx-ecology/language-tools/commit/e6c304dd1d89f05686b74cb8f9f25c952eb10f5e))
* **core:** WIP add form components ([c277bd1](https://github.com/mpx-ecology/language-tools/commit/c277bd1d28ceb8cd54fb47200ddc7dc1751b0806))
* enhance template document link for custom component ([75e7bff](https://github.com/mpx-ecology/language-tools/commit/75e7bffa3202bce476fa416894a5221055a2786a))
* handle json js block ([44cafba](https://github.com/mpx-ecology/language-tools/commit/44cafbaa8fc187f0b153a1f78b8acc7c5292d301))
* **inspect:** update wx:for and wx:if priority case ([4df6996](https://github.com/mpx-ecology/language-tools/commit/4df6996a9b7732246837ba95d6098507a8a6c799))
* parse json usingComponents and add json service document link ([a6192b0](https://github.com/mpx-ecology/language-tools/commit/a6192b071dbf7d0aeae000832dd40831313183ab))
* refactor and cleanup code ([d34747a](https://github.com/mpx-ecology/language-tools/commit/d34747af1f6573e22c7bf674486d8e126a7e902f))
* refactor shared code and update deps ([3d8c0dd](https://github.com/mpx-ecology/language-tools/commit/3d8c0ddb874137d55f424bbdca97082da5cde0de))
* **service:** support for custom components in template completion ([a8345b6](https://github.com/mpx-ecology/language-tools/commit/a8345b63ba8447c962fb027aa8ae1ac3528ecfe3))
* **service:** update comments ([8d4f00e](https://github.com/mpx-ecology/language-tools/commit/8d4f00e23c0c5ea252c801354abb5c064b5242b1))
* support abs path resolve ([c0702de](https://github.com/mpx-ecology/language-tools/commit/c0702ded94df3fa23dab8cacb6fd172a37e9813f))
* support document link for json component ([9a7f9f7](https://github.com/mpx-ecology/language-tools/commit/9a7f9f75da5f372f411b481857a8c385f9dbd5a1))
* support template global definitions ([a8c5b56](https://github.com/mpx-ecology/language-tools/commit/a8c5b56d3c28714b149062be116fb4c382ce2fc0))

# [0.3.0](https://github.com/mpx-ecology/language-tools/compare/v0.2.0...v0.3.0) (2025-07-04)

### Bug Fixes

* **core:** fix destructuring issues for `defineProps` ([8d82468](https://github.com/mpx-ecology/language-tools/commit/8d82468645d015e2bd0de9fb679caf9e29717027))
* **core:** handle properties types ([b2023bb](https://github.com/mpx-ecology/language-tools/commit/b2023bbcf2fbc8292be4ac84be565a5679a65c92))
* **core:** unref setup returned dotValue correctly ([5ae8bec](https://github.com/mpx-ecology/language-tools/commit/5ae8bec75b6a1db0d52294d58f471948d0d36091))
* **types:** update types ([f48eb13](https://github.com/mpx-ecology/language-tools/commit/f48eb13831d914079f3d4db7f315714bd7ae720a))

### Features

* **core:** handle built-in variables like `__mpx_mode__` ([7603e6c](https://github.com/mpx-ecology/language-tools/commit/7603e6c35d975ef704a36eba957f030223706a92))
* **core:** refactor global types and enhance dollar vars support in templates ([d16081f](https://github.com/mpx-ecology/language-tools/commit/d16081f728cbbf56d4f034badf14b78cfe3caf8c))
* **core:** support ts check for native components attrs and refactor globalTypes code ([555f497](https://github.com/mpx-ecology/language-tools/commit/555f4970e4f99a9144d250d77b19fecde2465968))
* **core:** update native components types ([da9b78a](https://github.com/mpx-ecology/language-tools/commit/da9b78a40ab6853e49cd137402f91e47a0a24fbf))
* **core:** WIP add base components ([ecedfe1](https://github.com/mpx-ecology/language-tools/commit/ecedfe1b8d9d69f4d7589ee22d63fc76f1d61a32))
* **core:** WIP add view components ([0bf93f7](https://github.com/mpx-ecology/language-tools/commit/0bf93f7954c501dff1430987b9e5333ead485b1e))
* **directive-comments:** add mpx-expect-error, mpx-ignore, and mpx-skip templates ([99c2f68](https://github.com/mpx-ecology/language-tools/commit/99c2f68a1b028169831c0608fa12121b27d9d5b9))
* **inspect:** update cases for script-json ([b801799](https://github.com/mpx-ecology/language-tools/commit/b8017994ca4b800eb01bf146fbc35b26fe384bbf))
* **inspect:** update json inspect cases ([a78c902](https://github.com/mpx-ecology/language-tools/commit/a78c902fd056a7dbb0aa72dd3d9b0c2cfbb2aa40))
* **service:** add mpx-css and mpx-document-link plugins ([55154a0](https://github.com/mpx-ecology/language-tools/commit/55154a06831f9b4de404183a56ee61a97fe4bc7d))
* support wx condition directive ([7db529a](https://github.com/mpx-ecology/language-tools/commit/7db529adadde6d20c9c7e1bb70513649f408457c))
* update formatting for mpx json ([97f441f](https://github.com/mpx-ecology/language-tools/commit/97f441fa4a02b5f3b5d1374519e023fcce4bae25))
* **vscode:** update information for extension ([d0efa2d](https://github.com/mpx-ecology/language-tools/commit/d0efa2d0d85c8daa9a3a781244b233eba4f72cfd))

# [0.2.0](https://github.com/mpx-ecology/language-tools/compare/v0.1.0...v0.2.0) (2025-06-26)

### Bug Fixes

* **core:** remove unnecessary ts-ignore and update code feature handling ([a62bf31](https://github.com/mpx-ecology/language-tools/commit/a62bf310459804aca9803c7cbb11d3d863f39f78))
* **vscode:** correct markdown description ([48a606f](https://github.com/mpx-ecology/language-tools/commit/48a606fb365faca92e34a7b1310daf9ccf7024c7))

### Features

* **service:** add template plugin for attrs completion and hover support ([075173e](https://github.com/mpx-ecology/language-tools/commit/075173ed45ef98defcaa1a68804447e73def8977))
* **service:** enhance template plugin with improved HTML data handling ([1ecef1b](https://github.com/mpx-ecology/language-tools/commit/1ecef1bd60ea03744e631f22386d7590431e1c12))

# 0.1.0 (2025-06-24)

### Bug Fixes

* compact for ts<5 ([0d2e778](https://github.com/mpx-ecology/language-tools/commit/0d2e77882ce72193b38238063a134f13093742c5))
* **core:** correct offset adjustments for wx:for attribute ([9e5c3ad](https://github.com/mpx-ecology/language-tools/commit/9e5c3adefbba1b2ac417e56dc74dee7d470572ea))
* duplicate update error for 'wx:for-item' and 'wx:for-index' ([7eebce8](https://github.com/mpx-ecology/language-tools/commit/7eebce8a4b330625d2e9e8381faff79196b59073))
* format ([118bb85](https://github.com/mpx-ecology/language-tools/commit/118bb85c08d6291e3f6c7241225e9267e9af9483))
* handle unused locals warning for wx:for ([6bc43f4](https://github.com/mpx-ecology/language-tools/commit/6bc43f48c36bb9f958f61a73d39ce967d7a399e0))
* skip generate for template import element temporarily ([1868808](https://github.com/mpx-ecology/language-tools/commit/18688080dca3c4a7683ce16c7f8d3aa4e21808d0)), closes [#3](https://github.com/mpx-ecology/language-tools/issues/3)
* update attribute node AST handling ([f7269d8](https://github.com/mpx-ecology/language-tools/commit/f7269d8ef620a0126a7cdaf53921fb39bc7afa12))
* update error comments ([ddc659d](https://github.com/mpx-ecology/language-tools/commit/ddc659d5990a5ee6f2acb6100d75f6f7df2635e2))
* update event generate logic ([93a9373](https://github.com/mpx-ecology/language-tools/commit/93a9373321a0c01fdd3eeaf6a7281b6f53b74a22))
* update permissions in autofix workflow to fix deps install issue ([2f744f7](https://github.com/mpx-ecology/language-tools/commit/2f744f753571bb09b88a61b668160fea7b7a5427))
* update wx:* syntaxes highlight ([843b111](https://github.com/mpx-ecology/language-tools/commit/843b111198dbc720a94fc4581df3cc40e6519edf))

### Features

* add createPage type define and inspect case ([e9e420b](https://github.com/mpx-ecology/language-tools/commit/e9e420ba7c360653fe20213263d64e53abd5135a))
* cleanup codes and update inspect cases ([0dd6d34](https://github.com/mpx-ecology/language-tools/commit/0dd6d349cc24ce5ab2b294e52e8db413c086fc58))
* **core:** add defineComponentTypesContents to setupGlobalTypes ([1509345](https://github.com/mpx-ecology/language-tools/commit/15093456104a3325bb9d3f620dc6a50bed1a5cfe))
* **core:** generate virtual code correctly for script setup ([f6d6b27](https://github.com/mpx-ecology/language-tools/commit/f6d6b272b8c3823fec438357b90ef2b62c463f2b))
* **core:** generate virtual code for createComponent ([fa38f46](https://github.com/mpx-ecology/language-tools/commit/fa38f462ce0be71e31bc23e9c7ed871e4daa383e))
* **core:** implement wxFor and refactor related code ([ef55a41](https://github.com/mpx-ecology/language-tools/commit/ef55a41c7e9b1f148001656a7bf172f49db7ed33))
* **core:** refactor component type definitions and update related parsing logic ([274e8b6](https://github.com/mpx-ecology/language-tools/commit/274e8b6cca6e80d32696e5363512660fc0465984))
* **core:** support defineProps and update unocss config ([deb7280](https://github.com/mpx-ecology/language-tools/commit/deb7280510934610c21a807ce1943bc0ab9fcbd8))
* **core:** update support for createPage ([7d1a2c5](https://github.com/mpx-ecology/language-tools/commit/7d1a2c518f0bdb18f1c0433d94231ee9f5246b1e))
* enhance element props generation for value with double curly ([cd651a0](https://github.com/mpx-ecology/language-tools/commit/cd651a03a5f98f584f73b427989928860bef1c2d))
* first implementation of core and server ([44e3346](https://github.com/mpx-ecology/language-tools/commit/44e3346331a66f405f0d8704f156e786a06f55e0))
* Implement splitEditors feature and refactor types ([1a17d90](https://github.com/mpx-ecology/language-tools/commit/1a17d901ea6d6a8ee56829a19c886068d69d4469))
* init language-shared ([ae618c9](https://github.com/mpx-ecology/language-tools/commit/ae618c929b2e024ecb9e55e8d8271256bd2c6927))
* init server ([761f6b3](https://github.com/mpx-ecology/language-tools/commit/761f6b31c835c7b4a559451b00b8ad0f5fdde80c))
* init types and update config ([84a6525](https://github.com/mpx-ecology/language-tools/commit/84a6525453d0ef697ec62c586ca462fc438d84e6))
* **inspect:** update test cases ([65b0ae6](https://github.com/mpx-ecology/language-tools/commit/65b0ae61e4359e46af27c70143bcba012d532193))
* json with directive ([5b46915](https://github.com/mpx-ecology/language-tools/commit/5b469156391c4854ba79b27e99379bb391f01824))
* little update ([9f4590e](https://github.com/mpx-ecology/language-tools/commit/9f4590e59235fa85e6416c843c75b9aac5999364))
* parse class/wx:class string to styles ([e3a59ad](https://github.com/mpx-ecology/language-tools/commit/e3a59adc2addebc7f15ee710fe3304b03011df5d))
* refactor code generation functions for attrs value and other update ([170fd44](https://github.com/mpx-ecology/language-tools/commit/170fd44cbf84c2a40030797a49f740b9f5706955))
* remove componentsOption and update inspect cases ([e40e953](https://github.com/mpx-ecology/language-tools/commit/e40e9536e8819893d4488d141541eb39a2dea705))
* remove jsxSlots from MpxCompilerOptions and related usages ([0fc2317](https://github.com/mpx-ecology/language-tools/commit/0fc2317f51af2e7cd06d91114252aa8c3216cbb0))
* **service:** add mpx-sfc plugin for sfc blocks data provider ([21642bf](https://github.com/mpx-ecology/language-tools/commit/21642bfd5a25bfe05952a88e9c766d2c8bcd84fd))
* **service:** add volar-service-emmet dependency and integrate Emmet plugin ([047e1ee](https://github.com/mpx-ecology/language-tools/commit/047e1ee006e154089cddb660cae0205c48d03680))
* **service:** enhance completion items for script json types in mpx-sfc ([d8ba801](https://github.com/mpx-ecology/language-tools/commit/d8ba80177e825ebea6c892ea429aeaf489f6d016))
* support auto added dotValue for defineExpose ([b56f8ed](https://github.com/mpx-ecology/language-tools/commit/b56f8edd430a9478816491de5ef29a6746aa2134))
* support for item/inex & bind event ([227201d](https://github.com/mpx-ecology/language-tools/commit/227201db1e83542c4dd770d5d30e66910cf51892))
* support more event prefix & disable highlight of default for item/index ([bb51152](https://github.com/mpx-ecology/language-tools/commit/bb51152d60ed002af15531f9ddb40d34c0562dd3))
* tm grammars for mpx ([f4fad13](https://github.com/mpx-ecology/language-tools/commit/f4fad1324227d3a76793c7a43b808946887d005e))
* update ([c3ab94b](https://github.com/mpx-ecology/language-tools/commit/c3ab94b517f1aa58c93b2db82a5965e1faa4dbf3))
* update extension display name and description ([fab6de2](https://github.com/mpx-ecology/language-tools/commit/fab6de2e92cf04bd7170510ee8a10d658dfe828c))
* update for mpx ([53cd1e5](https://github.com/mpx-ecology/language-tools/commit/53cd1e56efdc5bc128452965b016a6478c648d35))
* update license ([7515686](https://github.com/mpx-ecology/language-tools/commit/7515686f61bef6deb624b7389ec1d2daf75fb786))
* update plugins and improve VS Code extension documentation ([940f63c](https://github.com/mpx-ecology/language-tools/commit/940f63c3f7a5afb63b4849593d6420e818b0c8b5))
* update service & core ([d494238](https://github.com/mpx-ecology/language-tools/commit/d49423828d963bed81af446b2c39ca8425920afa))
* update var name ([a251b3c](https://github.com/mpx-ecology/language-tools/commit/a251b3c9c0fab25594b73421928adbf5b7092fd6))
* **vscode:** integrate mpx-ts-plugin into TS LSP ([d9e3241](https://github.com/mpx-ecology/language-tools/commit/d9e32410e93361823791c4d00d43e900b8fcc080))
