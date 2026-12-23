# Changelog

## [2.1.1](https://github.com/stopsopa/agentsmd-studio/compare/v2.1.0...v2.1.1) (2026-12-23)


### Bug Fixes

* **deeplink:** don't show "Can't open the link" when the link starts the app ([ac3820f](https://github.com/stopsopa/agentsmd-studio/commit/ac3820fc5f37c321b013b71cfa98c2f72c75d791))

## [2.1.0](https://github.com/stopsopa/agentsmd-studio/compare/v2.0.0...v2.1.0) (2026-12-21)


### Features

* **setup:** hint about the quarantine of macOS when "Save" doesn't move the app forward ([e1b0cdc](https://github.com/stopsopa/agentsmd-studio/commit/e1b0cdcf47bd22100c7838caf869ebd78f70a72e))

## [2.0.0](https://github.com/stopsopa/agentsmd-studio/compare/v1.0.0...v2.0.0) (2026-12-21)


### ⚠ BREAKING CHANGES

* **cli:** "agentsmd new_project", "agentsmd open_project" and "--print" exit with an error. Call "agentsmd" without arguments instead, it does what both commands did.

### Features

* **404:** add animated svg of a farmer tractor sinking in the mud ([160cefe](https://github.com/stopsopa/agentsmd-studio/commit/160cefeb6fd2d70e6d0e3ffa82f790a2d8c930b4))
* **app:** add icon of the app ([14d7557](https://github.com/stopsopa/agentsmd-studio/commit/14d75575ba971e36b411397a4cef3ebfcc0bcef9))
* **app:** migrate agents_md into standalone electron app ([f2b43fe](https://github.com/stopsopa/agentsmd-studio/commit/f2b43fe6a2501afdafd85b2e0ee27d19922c47b9))
* **app:** remember size and position of the window between launches ([4e5e8ec](https://github.com/stopsopa/agentsmd-studio/commit/4e5e8eca4466a27e982a245c57bb783fc6856f55))
* **cli:** add "Check live version" to the installer in settings ([3f0e240](https://github.com/stopsopa/agentsmd-studio/commit/3f0e240ceb1a6d54d3545dcca0e6d6d09eafec3a))
* **cli:** add run buttons and status badges to the installer in settings ([d9d5762](https://github.com/stopsopa/agentsmd-studio/commit/d9d5762c4b1f8cbab70c7fd1de5fb55fe10ee824))
* **cli:** install agentsmd from settings, next to the settings file ([c25fa31](https://github.com/stopsopa/agentsmd-studio/commit/c25fa316560b0a4329c796eb93deb8fe793646ef))
* **cli:** make agentsmd one command without arguments ([2cb7cf1](https://github.com/stopsopa/agentsmd-studio/commit/2cb7cf172be415340f1362f953d4479dccc2e14c))
* **cli:** show code which adds the PATH line to the startup file once ([c39dc36](https://github.com/stopsopa/agentsmd-studio/commit/c39dc363f198221ee9707c92749ea71c62fda5c1))
* **cli:** show the commands creating the link instead of link and target rows ([a6847c0](https://github.com/stopsopa/agentsmd-studio/commit/a6847c031b9be3e896f00efbbdda2b34c3a7bbf3))
* **project:** accept a repository whose origin is a directory of this machine ([5994084](https://github.com/stopsopa/agentsmd-studio/commit/5994084a135cc7b3de5485bb04da3bc08024e3d5))
* **settings:** add tab "Advanced" with the switch of quitting on window close ([c9838c5](https://github.com/stopsopa/agentsmd-studio/commit/c9838c58372b2a1e4bfeed3c862e144f5209ed89))
* **settings:** create the whole layout of a new storage on save and report it ([e785e27](https://github.com/stopsopa/agentsmd-studio/commit/e785e27b89e405595bcfb70da63732c82fe1e56a))
* **settings:** prepare an empty storage directory on save ([63d96fd](https://github.com/stopsopa/agentsmd-studio/commit/63d96fd967de45008a1a2603905015edd94806e2))
* **settings:** show the resolved path of a storage set relative to the workdir ([a170b4d](https://github.com/stopsopa/agentsmd-studio/commit/a170b4dc08937f5890439f1e23de8041bf5e418b))
* **ui:** add address bar with copyable links of pages and a 404 screen ([815d1b7](https://github.com/stopsopa/agentsmd-studio/commit/815d1b7414ece18158c52a88454b7917f36bd8b1))
* **ui:** add back and forward buttons to the address bar ([5573cc1](https://github.com/stopsopa/agentsmd-studio/commit/5573cc1500cedd1543a1e55279838806291af6d3))
* **ui:** add settings link to the header, link the version to the repository ([9d8725e](https://github.com/stopsopa/agentsmd-studio/commit/9d8725e195c7c63eaafac974dc78be6cb61a4922))
* **ui:** load monaco and the markdown preview from the app instead of a cdn ([32eda23](https://github.com/stopsopa/agentsmd-studio/commit/32eda2349711385e3b5aa8f9b42e28e1112e91a8))
* **ui:** show github icon next to the version link in the footer ([cd203c7](https://github.com/stopsopa/agentsmd-studio/commit/cd203c739b4e6e155b1666c44a0ef20aeb910a13))
* **ui:** show the animated tractor illustration on the 404 screen ([887a2f2](https://github.com/stopsopa/agentsmd-studio/commit/887a2f23bf11d1ebdd74a955345157c29151af05))
* **urlbar:** add reload button on the left of the copy button ([b802d97](https://github.com/stopsopa/agentsmd-studio/commit/b802d9730df43fc9e546503a8b40416f3762ba95))
* **xx:** add "server" command, simple python static server of the repository root ([cabe683](https://github.com/stopsopa/agentsmd-studio/commit/cabe683fe5c94a460d0c8455b9dfab8db9b9db47))


### Bug Fixes

* **electron:** don't report aborted load of the first page as a broken deep link ([7135d97](https://github.com/stopsopa/agentsmd-studio/commit/7135d97d8d81c69338d706cc537be738456805be))
* **settings:** show refused values with gcp-css error states, update gcp-css ([ed3e96d](https://github.com/stopsopa/agentsmd-studio/commit/ed3e96d1aee8dba666317d3d754c9f92e4d3a6cd))
* **ui:** ask in a native dialog before leaving not saved changes ([91642c3](https://github.com/stopsopa/agentsmd-studio/commit/91642c30e3799ff7e284611970c9307b6d698cfc))
* **ui:** show matcher status in the header after the git button ([4284d5f](https://github.com/stopsopa/agentsmd-studio/commit/4284d5fd035e534fc0e5a5b58ab9be5af0959fbd))
* **xx:** "server" takes the next free port when the requested one is in use ([c38b517](https://github.com/stopsopa/agentsmd-studio/commit/c38b5173396d9819f57beeb945ddee0433e3af11))

## [1.0.0](https://github.com/stopsopa/agentsmd-studio/compare/v0.8.0...v1.0.0) (2026-12-20)


### ⚠ BREAKING CHANGES

* **cli:** "agentsmd new_project", "agentsmd open_project" and "--print" exit with an error. Call "agentsmd" without arguments instead, it does what both commands did.

### Features

* **cli:** make agentsmd one command without arguments ([2cb7cf1](https://github.com/stopsopa/agentsmd-studio/commit/2cb7cf172be415340f1362f953d4479dccc2e14c))
* **project:** accept a repository whose origin is a directory of this machine ([5994084](https://github.com/stopsopa/agentsmd-studio/commit/5994084a135cc7b3de5485bb04da3bc08024e3d5))
* **settings:** create the whole layout of a new storage on save and report it ([e785e27](https://github.com/stopsopa/agentsmd-studio/commit/e785e27b89e405595bcfb70da63732c82fe1e56a))
* **settings:** prepare an empty storage directory on save ([63d96fd](https://github.com/stopsopa/agentsmd-studio/commit/63d96fd967de45008a1a2603905015edd94806e2))
* **urlbar:** add reload button on the left of the copy button ([b802d97](https://github.com/stopsopa/agentsmd-studio/commit/b802d9730df43fc9e546503a8b40416f3762ba95))

## [0.8.0](https://github.com/stopsopa/agentsmd-studio/compare/v0.7.0...v0.8.0) (2026-12-20)


### Features

* **settings:** show the resolved path of a storage set relative to the workdir ([a170b4d](https://github.com/stopsopa/agentsmd-studio/commit/a170b4dc08937f5890439f1e23de8041bf5e418b))
* **ui:** load monaco and the markdown preview from the app instead of a cdn ([32eda23](https://github.com/stopsopa/agentsmd-studio/commit/32eda2349711385e3b5aa8f9b42e28e1112e91a8))


### Bug Fixes

* **ui:** ask in a native dialog before leaving not saved changes ([91642c3](https://github.com/stopsopa/agentsmd-studio/commit/91642c30e3799ff7e284611970c9307b6d698cfc))

## [0.7.0](https://github.com/stopsopa/agentsmd-studio/compare/v0.6.0...v0.7.0) (2026-12-20)


### Features

* **404:** add animated svg of a farmer tractor sinking in the mud ([160cefe](https://github.com/stopsopa/agentsmd-studio/commit/160cefeb6fd2d70e6d0e3ffa82f790a2d8c930b4))
* **app:** remember size and position of the window between launches ([4e5e8ec](https://github.com/stopsopa/agentsmd-studio/commit/4e5e8eca4466a27e982a245c57bb783fc6856f55))
* **ui:** add address bar with copyable links of pages and a 404 screen ([815d1b7](https://github.com/stopsopa/agentsmd-studio/commit/815d1b7414ece18158c52a88454b7917f36bd8b1))
* **ui:** add back and forward buttons to the address bar ([5573cc1](https://github.com/stopsopa/agentsmd-studio/commit/5573cc1500cedd1543a1e55279838806291af6d3))
* **ui:** show github icon next to the version link in the footer ([cd203c7](https://github.com/stopsopa/agentsmd-studio/commit/cd203c739b4e6e155b1666c44a0ef20aeb910a13))
* **ui:** show the animated tractor illustration on the 404 screen ([887a2f2](https://github.com/stopsopa/agentsmd-studio/commit/887a2f23bf11d1ebdd74a955345157c29151af05))
* **xx:** add "server" command, simple python static server of the repository root ([cabe683](https://github.com/stopsopa/agentsmd-studio/commit/cabe683fe5c94a460d0c8455b9dfab8db9b9db47))


### Bug Fixes

* **xx:** "server" takes the next free port when the requested one is in use ([c38b517](https://github.com/stopsopa/agentsmd-studio/commit/c38b5173396d9819f57beeb945ddee0433e3af11))

## [0.6.0](https://github.com/stopsopa/agentsmd-studio/compare/v0.5.0...v0.6.0) (2026-12-19)


### Features

* **cli:** add "Check live version" to the installer in settings ([3f0e240](https://github.com/stopsopa/agentsmd-studio/commit/3f0e240ceb1a6d54d3545dcca0e6d6d09eafec3a))
* **cli:** add run buttons and status badges to the installer in settings ([d9d5762](https://github.com/stopsopa/agentsmd-studio/commit/d9d5762c4b1f8cbab70c7fd1de5fb55fe10ee824))
* **cli:** show code which adds the PATH line to the startup file once ([c39dc36](https://github.com/stopsopa/agentsmd-studio/commit/c39dc363f198221ee9707c92749ea71c62fda5c1))
* **cli:** show the commands creating the link instead of link and target rows ([a6847c0](https://github.com/stopsopa/agentsmd-studio/commit/a6847c031b9be3e896f00efbbdda2b34c3a7bbf3))

## [0.5.0](https://github.com/stopsopa/agentsmd-studio/compare/v0.4.0...v0.5.0) (2026-12-19)


### Features

* **cli:** install agentsmd from settings, next to the settings file ([c25fa31](https://github.com/stopsopa/agentsmd-studio/commit/c25fa316560b0a4329c796eb93deb8fe793646ef))
* **ui:** add settings link to the header, link the version to the repository ([9d8725e](https://github.com/stopsopa/agentsmd-studio/commit/9d8725e195c7c63eaafac974dc78be6cb61a4922))

## [0.4.0](https://github.com/stopsopa/agentsmd-studio/compare/v0.3.1...v0.4.0) (2026-12-19)


### Features

* **settings:** add tab "Advanced" with the switch of quitting on window close ([c9838c5](https://github.com/stopsopa/agentsmd-studio/commit/c9838c58372b2a1e4bfeed3c862e144f5209ed89))

## [0.3.1](https://github.com/stopsopa/agentsmd-studio/compare/v0.3.0...v0.3.1) (2026-12-19)


### Bug Fixes

* **ui:** show matcher status in the header after the git button ([4284d5f](https://github.com/stopsopa/agentsmd-studio/commit/4284d5fd035e534fc0e5a5b58ab9be5af0959fbd))

## [0.3.0](https://github.com/stopsopa/agentsmd-studio/compare/v0.2.0...v0.3.0) (2026-12-19)


### Features

* **app:** add icon of the app ([14d7557](https://github.com/stopsopa/agentsmd-studio/commit/14d75575ba971e36b411397a4cef3ebfcc0bcef9))


### Bug Fixes

* **settings:** show refused values with gcp-css error states, update gcp-css ([ed3e96d](https://github.com/stopsopa/agentsmd-studio/commit/ed3e96d1aee8dba666317d3d754c9f92e4d3a6cd))

## [0.2.0](https://github.com/stopsopa/agentsmd-studio/compare/v0.1.0...v0.2.0) (2026-12-19)


### Features

* **app:** migrate agents_md into standalone electron app ([f2b43fe](https://github.com/stopsopa/agentsmd-studio/commit/f2b43fe6a2501afdafd85b2e0ee27d19922c47b9))
