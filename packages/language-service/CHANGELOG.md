# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [1.28.1](https://github.com/mpx-ecology/language-tools/compare/v1.28.0...v1.28.1) (2026-12-22)

### Bug Fixes

* **language-core:** resolve pages from subpackage source roots ([a76484c](https://github.com/mpx-ecology/language-tools/commit/a76484cf38b9dacce4eebad68d5b036fbd421d9f))
* **language-core:** track page exports and resolve package paths ([5f19a2e](https://github.com/mpx-ecology/language-tools/commit/5f19a2e50686add458e9797e1c5f9027e3b79eca))

# [1.28.0](https://github.com/mpx-ecology/language-tools/compare/v1.26.2...v1.28.0) (2026-12-09)

### Bug Fixes

* **language-core:** preserve script exports and inline boundaries ([d3832f1](https://github.com/mpx-ecology/language-tools/commit/d3832f16844b11c07700021e97b150551d871982))
* **language-service:** fix JSON enum, import and path completions ([6abdd69](https://github.com/mpx-ecology/language-tools/commit/6abdd69f118f098262b3a1c8774f7ee0271d8934))
* **language-service:** guard JSON enum edits and virtual imports ([daa9fec](https://github.com/mpx-ecology/language-tools/commit/daa9fecc22aeda206b28054e948e56f74cd37a52))
* **language-service:** stabilize template tags and Stylus highlighting ([96390df](https://github.com/mpx-ecology/language-tools/commit/96390df1efcd71beecc9a5111dbebdb3722acbd5))
* **typescript-plugin:** preserve closed component registrations ([b94056a](https://github.com/mpx-ecology/language-tools/commit/b94056a7992f4a671630de7c852598d6ac3b59f3))
* **typescript-plugin:** prevent recursion and align diagnostic locations ([1bf1e7e](https://github.com/mpx-ecology/language-tools/commit/1bf1e7e2063fcc7c317f977019362070a9c18b10))

## [1.26.2](https://github.com/mpx-ecology/language-tools/compare/v1.26.1...v1.26.2) (2026-12-07)

**Note:** Version bump only for package @mpxjs/language-service

## [1.26.1](https://github.com/mpx-ecology/language-tools/compare/v1.26.0...v1.26.1) (2026-12-04)

**Note:** Version bump only for package @mpxjs/language-service

# [1.26.0](https://github.com/mpx-ecology/language-tools/compare/v1.24.3...v1.26.0) (2026-11-26)

### Bug Fixes

* **core:** infer registered React Native components in templates ([816dd4b](https://github.com/mpx-ecology/language-tools/commit/816dd4b574aa425df819aed064d988239757cd80))
* **core:** preserve template locals and capture event mappings ([a536b22](https://github.com/mpx-ecology/language-tools/commit/a536b223c909bc1b73b2f781ea546324b1b8b939))
* **diagnostics:** handle localized template expression messages ([469d75a](https://github.com/mpx-ecology/language-tools/commit/469d75a6087a49f2ada918a288bb5166eea86721))
* **diagnostics:** preserve mapping callbacks and add end-to-end regressions ([9abce02](https://github.com/mpx-ecology/language-tools/commit/9abce0203bfed5a12addd15a9d1fadc8b2caf121))
* **diagnostics:** restore template expressions in TypeScript errors ([8175b75](https://github.com/mpx-ecology/language-tools/commit/8175b7547916c4cc56611b023ae1665caa5e38f0))
* **diagnostics:** standardize numeric diagnostic codes ([d5fb923](https://github.com/mpx-ecology/language-tools/commit/d5fb9238f960bfce0341c601be83788d876455c4))
* **language-core:** isolate app.mpx from page targetIds ([dc194c7](https://github.com/mpx-ecology/language-tools/commit/dc194c72d3ddd391aa56f48badf03e445e63ad3d))
* **language-core:** isolate component object bindings by scope ([c4ebf28](https://github.com/mpx-ecology/language-tools/commit/c4ebf2876eb689fee6ad80bef404134d121f156f))
* **language-core:** match component registrations by exact source names ([aa3bed2](https://github.com/mpx-ecology/language-tools/commit/aa3bed2484a5791bb1863e5195903092870480d2))
* **language-core:** preserve Object.assign parameter targets ([73cd5c4](https://github.com/mpx-ecology/language-tools/commit/73cd5c464b63f479c770041e261a89346898d129))
* **language-core:** refine component scope resolution ([aa56abe](https://github.com/mpx-ecology/language-tools/commit/aa56abed5ef6e01a89698c07cb4ea62ade28381e))
* **language-core:** resolve assigned component objects ([ab7ab71](https://github.com/mpx-ecology/language-tools/commit/ab7ab7135b83a3f8e745d2e40b99828b0ac126f3))
* **language-core:** resolve mpxTagName template identities ([3fd141c](https://github.com/mpx-ecology/language-tools/commit/3fd141caf6a0af52a018caff72a41e18228f533d))
* **language-core:** resolve platform component files consistently ([a354c85](https://github.com/mpx-ecology/language-tools/commit/a354c85ee5f1977f79080b54bc787746d0cadb7d))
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
* **vscode:** underline multi-target component paths ([12752d5](https://github.com/mpx-ecology/language-tools/commit/12752d5f2097948bd380675a4ad8c3d668bf6d4d))

### Performance Improvements

* **language-core:** avoid redundant startup diagnostics and imports ([177a6f4](https://github.com/mpx-ecology/language-tools/commit/177a6f43aa4c5a01353dc215aa80d0c511ac7651))
* **language-core:** cache component binding analysis ([df3a4be](https://github.com/mpx-ecology/language-tools/commit/df3a4be48e55f005e10d1fc82e411502a9100201))
* **language-core:** reduce component resolution and JSON startup work ([bbefb80](https://github.com/mpx-ecology/language-tools/commit/bbefb80ee70fedf53ce7598e53bab7b0489b0437))
* **language-core:** reuse setup syntax in instance field diagnostics ([0534404](https://github.com/mpx-ecology/language-tools/commit/0534404dd70c2210a1311cc91deaa199481f7b7e))

## [1.24.3](https://github.com/mpx-ecology/language-tools/compare/v1.24.2...v1.24.3) (2026-10-29)

**Note:** Version bump only for package @mpxjs/language-service

## [1.24.2](https://github.com/mpx-ecology/language-tools/compare/v1.24.1...v1.24.2) (2026-08-20)

**Note:** Version bump only for package @mpxjs/language-service

## [1.24.1](https://github.com/mpx-ecology/language-tools/compare/v1.24.0...v1.24.1) (2026-07-23)

**Note:** Version bump only for package @mpxjs/language-service

# [1.24.0](https://github.com/mpx-ecology/language-tools/compare/v1.22.6...v1.24.0) (2026-07-23)

### Features

* add vitest for testing, update pnpm workspace, and implement component tests ([cb3a680](https://github.com/mpx-ecology/language-tools/commit/cb3a680ca5de1a4cf21aab5b899f66c2dfbd57ad))
* enhance component import handling and improve custom data request validation ([789b7d1](https://github.com/mpx-ecology/language-tools/commit/789b7d1fe8d8edee4b403e3c4aa4c1fddf41ba66))
* support type checking and completion for custom component props ([fd71c11](https://github.com/mpx-ecology/language-tools/commit/fd71c1199724ba1d3bc95e3e2de90d7d17b1e102))

## [1.22.6](https://github.com/mpx-ecology/language-tools/compare/v1.22.5...v1.22.6) (2026-07-01)

### Features

* add new attributes and descriptions for RN environment components ([26c1350](https://github.com/mpx-ecology/language-tools/commit/26c135079798c2603043e134f49120b456670d2e))

## [1.22.5](https://github.com/mpx-ecology/language-tools/compare/v1.22.4...v1.22.5) (2026-06-23)

**Note:** Version bump only for package @mpxjs/language-service

## [1.22.4](https://github.com/mpx-ecology/language-tools/compare/v1.22.3...v1.22.4) (2026-06-22)

### Features

* 支持模版标签的右键查看定义的跳转 ([afbadbe](https://github.com/mpx-ecology/language-tools/commit/afbadbede9a30811de9c3d0aa020c848312eb1df))

## [1.22.3](https://github.com/mpx-ecology/language-tools/compare/v1.22.2...v1.22.3) (2026-05-28)

**Note:** Version bump only for package @mpxjs/language-service

## [1.22.2](https://github.com/mpx-ecology/language-tools/compare/v1.22.1...v1.22.2) (2026-05-28)

**Note:** Version bump only for package @mpxjs/language-service

## [1.22.1](https://github.com/mpx-ecology/language-tools/compare/v1.22.0...v1.22.1) (2026-05-28)

**Note:** Version bump only for package @mpxjs/language-service

# [1.22.0](https://github.com/mpx-ecology/language-tools/compare/v1.20.0...v1.22.0) (2026-05-28)

### Bug Fixes

* enhance handling of MPX directive comments in Stylus formatting ([edd7a2d](https://github.com/mpx-ecology/language-tools/commit/edd7a2dd026e8021848d41d0517d9c6b9b1b5d1d))

### Features

* add standalone agent mode and component goToDefinition ([296805d](https://github.com/mpx-ecology/language-tools/commit/296805d1d74e4fdd00f583c3186b89a31e778194))
* enhance MpxLanguageServicePlugins with componentDefinitionProvider option ([9dab453](https://github.com/mpx-ecology/language-tools/commit/9dab453f833661d1659ae21a16ff1dac85c5f27d))

# [1.20.0](https://github.com/mpx-ecology/language-tools/compare/v1.18.5...v1.20.0) (2026-03-09)

### Bug Fixes

* 修复volar 虚拟文件和真实文件映射位置 ([ed9d307](https://github.com/mpx-ecology/language-tools/commit/ed9d3079772b31340c1987671f06d8aad62416ff))

### Features

* review update ([de8bb4e](https://github.com/mpx-ecology/language-tools/commit/de8bb4e2c199c856160d4b2c432254436299d4b4))
* 组件路径补全（mvp） ([6f19f1d](https://github.com/mpx-ecology/language-tools/commit/6f19f1d00ec71ee32778623d877b374142e1c6fe))
* 限制triggerCharacters ([cc58d5c](https://github.com/mpx-ecology/language-tools/commit/cc58d5c8dbca96b1035be27b93a99b8ffa2683dc))

## [1.18.5](https://github.com/mpx-ecology/language-tools/compare/v1.18.4...v1.18.5) (2026-01-08)

### Features

* **language-service:** add mpx style directive comments completion plugin ([1f30870](https://github.com/mpx-ecology/language-tools/commit/1f308700ef9021681155a9f6eb36d6fa9d8e9256))

## [1.18.4](https://github.com/mpx-ecology/language-tools/compare/v1.18.3...v1.18.4) (2025-12-17)

**Note:** Version bump only for package @mpxjs/language-service

## [1.18.3](https://github.com/mpx-ecology/language-tools/compare/v1.18.2...v1.18.3) (2025-12-15)

**Note:** Version bump only for package @mpxjs/language-service

## [1.18.2](https://github.com/mpx-ecology/language-tools/compare/v1.18.1...v1.18.2) (2025-12-10)

**Note:** Version bump only for package @mpxjs/language-service

## [1.18.1](https://github.com/mpx-ecology/language-tools/compare/v1.18.0...v1.18.1) (2025-12-05)

### Bug Fixes

* enhance computedSfc and mpx-sfc for improved symbol handling ([87e9a39](https://github.com/mpx-ecology/language-tools/commit/87e9a39c8e0f693b6e02679e261ea4b8dc5aec5c))

# [1.18.0](https://github.com/mpx-ecology/language-tools/compare/v1.16.1...v1.18.0) (2025-12-04)

### Features

* add flatten styles command for mpx2rn (experiment) ([ab38f41](https://github.com/mpx-ecology/language-tools/commit/ab38f41c4b9f6094c81952642a8fc92b871233ef))

## [1.16.1](https://github.com/mpx-ecology/language-tools/compare/v1.16.0...v1.16.1) (2025-12-01)

**Note:** Version bump only for package @mpxjs/language-service

# [1.16.0](https://github.com/mpx-ecology/language-tools/compare/v1.14.3...v1.16.0) (2025-11-30)

**Note:** Version bump only for package @mpxjs/language-service

## [1.14.3](https://github.com/mpx-ecology/language-tools/compare/v1.14.2...v1.14.3) (2025-11-12)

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

* review ([0800ec0](https://github.com/mpx-ecology/language-tools/commit/0800ec0eb9dde130a3c6a1e9418795bda7129965))
* review ([df04309](https://github.com/mpx-ecology/language-tools/commit/df043093fd2032db0a4941f91b5120de9d7433d2))
* **service:** enhance error handling in stylus color parsing ([82cadca](https://github.com/mpx-ecology/language-tools/commit/82cadcada528302d0ab4df9357dc66f89b13ab9e))
* **service:** refactor stylus colors parsing ([04d088f](https://github.com/mpx-ecology/language-tools/commit/04d088fb027e025cdad4c1dfa53d7bf8d6abf12e))
* 增强正则逻辑，处理命中id选择器情况 ([7a16220](https://github.com/mpx-ecology/language-tools/commit/7a1622068f0f917491d6c9be810d7d239ab95b2c))
* 支持mpx文件css样式颜色调色板显示和更改颜色 ([4809101](https://github.com/mpx-ecology/language-tools/commit/4809101fc41f33375a50be32052a47751b7a601c))

## [1.12.3](https://github.com/mpx-ecology/language-tools/compare/v1.12.2...v1.12.3) (2025-09-08)

### Features

* refactor prettier integration and add bracket spacing formatting ([b564e66](https://github.com/mpx-ecology/language-tools/commit/b564e6688df97be4328d43a6af390efaf2ac05b2))
* support prettier formatter for template ([215e0a2](https://github.com/mpx-ecology/language-tools/commit/215e0a2bc0c452fe3e6a702632f1cc3e2856e19f))

## [1.12.2](https://github.com/mpx-ecology/language-tools/compare/v1.12.1...v1.12.2) (2025-09-04)

### Features

* **core:** support link and diagnostics for pages ([85c683d](https://github.com/mpx-ecology/language-tools/commit/85c683df601d8cf278e22e580ea5edf92117eaeb))

## [1.12.1](https://github.com/mpx-ecology/language-tools/compare/v1.12.0...v1.12.1) (2025-09-02)

**Note:** Version bump only for package @mpxjs/language-service

# [1.12.0](https://github.com/mpx-ecology/language-tools/compare/v1.10.1...v1.12.0) (2025-09-01)

### Features

* add Prettier formatting configuration options ([ea8fcf9](https://github.com/mpx-ecology/language-tools/commit/ea8fcf9165813b662ee52c859c9f1e2a5fdb6b44))
* prettier formatting support script initial indent formatting config and json_js module ([9aa6bd6](https://github.com/mpx-ecology/language-tools/commit/9aa6bd6ef2be89edde09c7270704543905b9fabe))
* review ([230e449](https://github.com/mpx-ecology/language-tools/commit/230e449ab2d8739ddfdd9384a985c441299cc351))
* **service:** introduce prettier formatter for script js/ts ([d0061ce](https://github.com/mpx-ecology/language-tools/commit/d0061ceab349ae00558b0a79f8c75fcd0d87507b))
* **service:** resolve prettier dynamically ([80b9222](https://github.com/mpx-ecology/language-tools/commit/80b9222ff091d2d0c88573b0078d64e0d02dfb65))

## [1.10.1](https://github.com/mpx-ecology/language-tools/compare/v1.10.0...v1.10.1) (2025-08-27)

### Features

* **service:** enhance completion items for Mpx built-in components ([4eaeaf2](https://github.com/mpx-ecology/language-tools/commit/4eaeaf2a8ba8e169d23c83c27dc31ef294dffe9d))

# [1.10.0](https://github.com/mpx-ecology/language-tools/compare/v1.8.5...v1.10.0) (2025-08-19)

**Note:** Version bump only for package @mpxjs/language-service

## [1.8.5](https://github.com/mpx-ecology/language-tools/compare/v1.8.4...v1.8.5) (2025-08-18)

**Note:** Version bump only for package @mpxjs/language-service

## [1.8.4](https://github.com/mpx-ecology/language-tools/compare/v1.8.3...v1.8.4) (2025-08-14)

**Note:** Version bump only for package @mpxjs/language-service

## [1.8.3](https://github.com/mpx-ecology/language-tools/compare/v1.8.2...v1.8.3) (2025-08-12)

**Note:** Version bump only for package @mpxjs/language-service

## [1.8.2](https://github.com/mpx-ecology/language-tools/compare/v1.8.1...v1.8.2) (2025-08-11)

### Bug Fixes

* enhance codegen for `capture:` and `capture` ([b814923](https://github.com/mpx-ecology/language-tools/commit/b814923edb31b67d45590dc90fe8f8eb9e00ba3f))
* enhance formatter for mustache props ([7d550d2](https://github.com/mpx-ecology/language-tools/commit/7d550d218b682a1ece12e1b8b01acfbb2e82c873))

## [1.8.1](https://github.com/mpx-ecology/language-tools/compare/v1.8.0...v1.8.1) (2025-08-07)

**Note:** Version bump only for package @mpxjs/language-service

# [1.8.0](https://github.com/mpx-ecology/language-tools/compare/v1.6.2...v1.8.0) (2025-08-06)

**Note:** Version bump only for package @mpxjs/language-service

## [1.6.2](https://github.com/mpx-ecology/language-tools/compare/v1.6.1...v1.6.2) (2025-08-01)

**Note:** Version bump only for package @mpxjs/language-service

## [1.6.1](https://github.com/mpx-ecology/language-tools/compare/v1.6.0...v1.6.1) (2025-07-31)

### Bug Fixes

* enhance tab/space formatting option for stylus ([81970bf](https://github.com/mpx-ecology/language-tools/commit/81970bfd5c5fb38bc9bfc7465065fadc768e0d15))

# [1.6.0](https://github.com/mpx-ecology/language-tools/compare/v1.4.1...v1.6.0) (2025-07-30)

### Features

* add autoinsert space plugin for template ([aba84ba](https://github.com/mpx-ecology/language-tools/commit/aba84bae92561da2ba2b6db69fdfbd09d8a6ffcf))
* add template directive comments completion ([5e92b72](https://github.com/mpx-ecology/language-tools/commit/5e92b72907407ac8069a4bbbeec1ecc0f5976787))

## [1.4.1](https://github.com/mpx-ecology/language-tools/compare/v1.4.0...v1.4.1) (2025-07-29)

### Features

* add template formatter option `bracketSpacing` ([6c3b6d1](https://github.com/mpx-ecology/language-tools/commit/6c3b6d1b07bff8b674d929586d9d7a49a226158d))

# [1.4.0](https://github.com/mpx-ecology/language-tools/compare/v1.2.8...v1.4.0) (2025-07-26)

### Bug Fixes

* compatible with Windows file path protocol ([e07eb3d](https://github.com/mpx-ecology/language-tools/commit/e07eb3d4ad037e47ea76a51d9ff475158f276569))
* correct custom component redirection on Windows ([acbb740](https://github.com/mpx-ecology/language-tools/commit/acbb74018e493dd2bb2cbabb84ed5cad1ece7f0f))
* review ([9545078](https://github.com/mpx-ecology/language-tools/commit/9545078e50155596f40c31e502ca498430068236))

### Features

* enhance template formatting ([997ed10](https://github.com/mpx-ecology/language-tools/commit/997ed10e21345d1526ce60d5e24f96cca8d65a64))
* support Stylus formatter with built-in data ([b418f16](https://github.com/mpx-ecology/language-tools/commit/b418f16a19b828541e23160aabffee3290b573e0))

## [1.2.8](https://github.com/mpx-ecology/language-tools/compare/v1.2.7...v1.2.8) (2025-07-24)

### Features

* support stylus formatting with `stylus-supremacy` ([b1a6aaa](https://github.com/mpx-ecology/language-tools/commit/b1a6aaa57b6bc3bf4eabc7bdd4520cdd1a226e67))

## [1.2.7](https://github.com/mpx-ecology/language-tools/compare/v1.2.6...v1.2.7) (2025-07-24)

**Note:** Version bump only for package @mpxjs/language-service

## [1.2.6](https://github.com/mpx-ecology/language-tools/compare/v1.2.4...v1.2.6) (2025-07-23)

### Features

* implement compiler errors handling for mpx template transformations ([d282594](https://github.com/mpx-ecology/language-tools/commit/d28259420b593ba4ea94eb6b59ffaf0828c68e56))

## [1.2.5](https://github.com/mpx-ecology/language-tools/compare/v1.2.4...v1.2.5) (2025-07-23)

**Note:** Version bump only for package @mpxjs/language-service

## [1.2.4](https://github.com/mpx-ecology/language-tools/compare/v1.2.3...v1.2.4) (2025-07-22)

### Features

* enhance `wx:if` handling and support compiler error diagnostics for templates ([0151bf4](https://github.com/mpx-ecology/language-tools/commit/0151bf43508c696cda3d289fb1a73fd0c2d1126c))

## [1.2.3](https://github.com/mpx-ecology/language-tools/compare/v1.2.2...v1.2.3) (2025-07-21)

### Bug Fixes

* enhance provideDiagnostics for mpx json schema ([defac98](https://github.com/mpx-ecology/language-tools/commit/defac989c71730e1e5ecce2574b76e10c66d1f3e))

## [1.2.2](https://github.com/mpx-ecology/language-tools/compare/v1.2.1...v1.2.2) (2025-07-17)

**Note:** Version bump only for package @mpxjs/language-service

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

**Note:** Version bump only for package @mpxjs/language-service

## [1.0.2](https://github.com/mpx-ecology/language-tools/compare/v1.0.1...v1.0.2) (2025-07-14)

**Note:** Version bump only for package @mpxjs/language-service

## [1.0.1](https://github.com/mpx-ecology/language-tools/compare/v1.0.0...v1.0.1) (2025-07-14)

**Note:** Version bump only for package @mpxjs/language-service

# [1.0.0](https://github.com/mpx-ecology/language-tools/compare/v0.3.0...v1.0.0) (2025-07-14)

### Bug Fixes

* wx condition ([a9704d8](https://github.com/mpx-ecology/language-tools/commit/a9704d8a81805c1eeed749663a5663f7655566e3))

### Features

* enhance template document link for custom component ([75e7bff](https://github.com/mpx-ecology/language-tools/commit/75e7bffa3202bce476fa416894a5221055a2786a))
* handle json js block ([44cafba](https://github.com/mpx-ecology/language-tools/commit/44cafbaa8fc187f0b153a1f78b8acc7c5292d301))
* parse json usingComponents and add json service document link ([a6192b0](https://github.com/mpx-ecology/language-tools/commit/a6192b071dbf7d0aeae000832dd40831313183ab))
* refactor and cleanup code ([d34747a](https://github.com/mpx-ecology/language-tools/commit/d34747af1f6573e22c7bf674486d8e126a7e902f))
* **service:** support for custom components in template completion ([a8345b6](https://github.com/mpx-ecology/language-tools/commit/a8345b63ba8447c962fb027aa8ae1ac3528ecfe3))
* **service:** update comments ([8d4f00e](https://github.com/mpx-ecology/language-tools/commit/8d4f00e23c0c5ea252c801354abb5c064b5242b1))
* support abs path resolve ([c0702de](https://github.com/mpx-ecology/language-tools/commit/c0702ded94df3fa23dab8cacb6fd172a37e9813f))
* support document link for json component ([9a7f9f7](https://github.com/mpx-ecology/language-tools/commit/9a7f9f75da5f372f411b481857a8c385f9dbd5a1))

# [0.3.0](https://github.com/mpx-ecology/language-tools/compare/v0.2.0...v0.3.0) (2025-07-04)

### Features

* **service:** add mpx-css and mpx-document-link plugins ([55154a0](https://github.com/mpx-ecology/language-tools/commit/55154a06831f9b4de404183a56ee61a97fe4bc7d))
* update formatting for mpx json ([97f441f](https://github.com/mpx-ecology/language-tools/commit/97f441fa4a02b5f3b5d1374519e023fcce4bae25))

# [0.2.0](https://github.com/mpx-ecology/language-tools/compare/v0.1.0...v0.2.0) (2025-06-26)

### Features

* **service:** add template plugin for attrs completion and hover support ([075173e](https://github.com/mpx-ecology/language-tools/commit/075173ed45ef98defcaa1a68804447e73def8977))
* **service:** enhance template plugin with improved HTML data handling ([1ecef1b](https://github.com/mpx-ecology/language-tools/commit/1ecef1bd60ea03744e631f22386d7590431e1c12))

# 0.1.0 (2025-06-24)

### Bug Fixes

* update event generate logic ([93a9373](https://github.com/mpx-ecology/language-tools/commit/93a9373321a0c01fdd3eeaf6a7281b6f53b74a22))

### Features

* first implementation of core and server ([44e3346](https://github.com/mpx-ecology/language-tools/commit/44e3346331a66f405f0d8704f156e786a06f55e0))
* init server ([761f6b3](https://github.com/mpx-ecology/language-tools/commit/761f6b31c835c7b4a559451b00b8ad0f5fdde80c))
* init types and update config ([84a6525](https://github.com/mpx-ecology/language-tools/commit/84a6525453d0ef697ec62c586ca462fc438d84e6))
* json with directive ([5b46915](https://github.com/mpx-ecology/language-tools/commit/5b469156391c4854ba79b27e99379bb391f01824))
* **service:** add mpx-sfc plugin for sfc blocks data provider ([21642bf](https://github.com/mpx-ecology/language-tools/commit/21642bfd5a25bfe05952a88e9c766d2c8bcd84fd))
* **service:** add volar-service-emmet dependency and integrate Emmet plugin ([047e1ee](https://github.com/mpx-ecology/language-tools/commit/047e1ee006e154089cddb660cae0205c48d03680))
* **service:** enhance completion items for script json types in mpx-sfc ([d8ba801](https://github.com/mpx-ecology/language-tools/commit/d8ba80177e825ebea6c892ea429aeaf489f6d016))
* tm grammars for mpx ([f4fad13](https://github.com/mpx-ecology/language-tools/commit/f4fad1324227d3a76793c7a43b808946887d005e))
* update license ([7515686](https://github.com/mpx-ecology/language-tools/commit/7515686f61bef6deb624b7389ec1d2daf75fb786))
* update plugins and improve VS Code extension documentation ([940f63c](https://github.com/mpx-ecology/language-tools/commit/940f63c3f7a5afb63b4849593d6420e818b0c8b5))
* update service & core ([d494238](https://github.com/mpx-ecology/language-tools/commit/d49423828d963bed81af446b2c39ca8425920afa))
