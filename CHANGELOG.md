# Changelog

## Unreleased

### Features

* Add an `attach-only` trust attachment reducer mode for provenance synchronization that must not evaluate a gate, mutate run state, or consume route-back budget.
* Enforce trusted producer pins during canonical and pure trust attachment evaluation; the independently versioned trust attachment reducer is now 1.3.7, evaluates rich Surface authority traces through one immutable snapshot of its explicit dependency adapter at the supplied instant, fingerprints every supported helper in its published identity, rejects substituted or access-varying helpers, keeps the public evaluator dependency-fixed, and preserves exact RFC3339 chronology beyond JavaScript millisecond precision.

### ⚠ BREAKING CHANGES

* Project config `authority_traces`, attachment `authorityTrace(s)`, and CLI `--authority-trace` are removed. Migrate policy values to `authority_refs` and put the matching active, scoped rich `authorityTrace` records in the attached trust bundle; persisted opaque fields are display-only and cannot authorize a gate.

* `flow config apply` no longer performs a pathname-based write. The standalone CLI now fails closed with `flow.config.merge.publisher.unavailable`; library callers must supply a trusted host `FlowConfigMergePublisher` that returns a receipt bound to Flow's canonical bytes.

* New Flow Run writes now use `.kontourai/flow/runs/<run-id>/`, and `flow init --demo` writes disposable evidence under `.kontourai/flow/demo/`. The public `runDir()` helper now returns the canonical run path; this is a semver-major API change. `flowRoot()` and `flowConfigPath()` continue to identify durable authored `.flow/` state, and `flowRuntimeRoot()` identifies the generated runtime root.

### Documentation

* Runtime legacy support is removed: current commands do not read or mutate `.flow/runs/<run-id>/` and do not auto-migrate older state. Operators upgrading from older Flow versions must back up old generated state, reject destination collisions, copy each run to `.kontourai/flow/runs/`, verify run and definition identity, and retain the backup for rollback.

## [6.0.2](https://github.com/kontourai/flow/compare/v6.0.1...v6.0.2) (2026-12-29)


### Fixes

* distinguish previews from recorded gate results in a guided demo ([#312](https://github.com/kontourai/flow/issues/312)) ([5e0d727](https://github.com/kontourai/flow/commit/5e0d7279455a5cc0ab24b7d1305eedad84c8af67))

## [6.0.1](https://github.com/kontourai/flow/compare/v6.0.0...v6.0.1) (2026-12-27)


### Fixes

* Windows waits briefly for a busy run ticket ([#310](https://github.com/kontourai/flow/issues/310)) ([2308546](https://github.com/kontourai/flow/commit/230854672eb956fba3aefbfd98422c375372eb58))

## [6.0.0](https://github.com/kontourai/flow/compare/v5.4.0...v6.0.0) (2026-11-13)


### ⚠ BREAKING CHANGES

* **deps:** gates now require a resolved verification policy and an explicit passing result on required checks; stored bundles without them stop satisfying verified-only gates. Run-output certification requires currently accepting referenced claims. The attachment reducer identity changes to 2.0.0. Downstream consumers pinning Flow 5.4.0 or the old reducer must adopt and qualify this release explicitly.

### Features

* **deps:** adopt latest dependencies and Surface 6 trust semantics ([#299](https://github.com/kontourai/flow/issues/299)) ([6c10280](https://github.com/kontourai/flow/commit/6c102806fc3931d97603f5432f378a1f573f9fec))


### Documentation

* route kernel changes to maintained contract guides ([#296](https://github.com/kontourai/flow/issues/296)) ([028baa2](https://github.com/kontourai/flow/commit/028baa2c5a557bb9c6bc569469885149dc78be94))

## [5.4.0](https://github.com/kontourai/flow/compare/v5.3.0...v5.4.0) (2026-10-27)


### Features

* retain exact checked-operation receipts and historical state ([#293](https://github.com/kontourai/flow/issues/293)) ([a21e2ca](https://github.com/kontourai/flow/commit/a21e2ca1de23ac234c5657d81eb0232a9c5542a0))


### Fixes

* **ci:** select supported runner for advisory browser evidence ([#291](https://github.com/kontourai/flow/issues/291)) ([860e39f](https://github.com/kontourai/flow/commit/860e39f0069655af87d4c4f8794526cb8f12b152))

## [5.3.0](https://github.com/kontourai/flow/compare/v5.2.2...v5.3.0) (2026-10-26)


### Features

* **runtime:** admit checked mutations under host leases ([ad9c356](https://github.com/kontourai/flow/commit/ad9c356bb122de7090cf3f3c07fb1e6320361606))
* **runtime:** admit checked mutations under host leases ([#289](https://github.com/kontourai/flow/issues/289)) ([543ada4](https://github.com/kontourai/flow/commit/543ada43bd7c1557efed2f372d9dbf4e394697d8))


### Fixes

* **ci:** pin browser jobs to supported Ubuntu 24.04 ([3ae1608](https://github.com/kontourai/flow/commit/3ae160862497e2f411b1bd8bbbe45c6c041c1dc6))
* **runtime:** bind checked inputs before host admission ([642fd6d](https://github.com/kontourai/flow/commit/642fd6d20d6fef04e3b9580fb09212bc5575ef2f))

## [5.2.2](https://github.com/kontourai/flow/compare/v5.2.1...v5.2.2) (2026-10-16)


### Documentation

* check and docs:build move to the same Corpus pin. ([e1493a4](https://github.com/kontourai/flow/commit/e1493a4e5495cf2ea915d5bb9c85cdacf829e7b7))
* clarify runtime dependency and current-version wording ([#287](https://github.com/kontourai/flow/issues/287)) ([bb6b9fc](https://github.com/kontourai/flow/commit/bb6b9fcf3aa1ba52c9e22dc2407bc5711e7625e9))
* declare product purpose and verified building blocks ([#282](https://github.com/kontourai/flow/issues/282)) ([9b2de04](https://github.com/kontourai/flow/commit/9b2de043460bfbea079406acc4b30bab25a660b1))

## [5.2.1](https://github.com/kontourai/flow/compare/v5.2.0...v5.2.1) (2026-10-13)


### Fixes

* **deps:** adopt @kontourai/ui 1.20.0 and its contour Flow mark ([#280](https://github.com/kontourai/flow/issues/280)) ([70add3f](https://github.com/kontourai/flow/commit/70add3f5d837fe6a846050c4a6374ff7fc15d7e9))


### Documentation

* adopt docs-kit gate, Pages site, and MCP bundle ([#272](https://github.com/kontourai/flow/issues/272)) ([8cddd77](https://github.com/kontourai/flow/commit/8cddd7786d404b4f09d7787dcc1e27ad159ad586))
* link Survey adversarial-pass page at its canonical URL ([#277](https://github.com/kontourai/flow/issues/277)) ([ebb1175](https://github.com/kontourai/flow/commit/ebb117502aa36664baa55de9f0987207a90caeb0)), closes [#276](https://github.com/kontourai/flow/issues/276)
* **readme:** add Docs badge and kontourai.io link to header ([#279](https://github.com/kontourai/flow/issues/279)) ([a028ab4](https://github.com/kontourai/flow/commit/a028ab467a6ff56075735842176be79a65ff5456))
* redirect pre-docs-kit page URLs to their new pages ([#275](https://github.com/kontourai/flow/issues/275)) ([41ead1f](https://github.com/kontourai/flow/commit/41ead1f1c885e8e32fcfcf3979fb72bca1195fad))

## [5.2.0](https://github.com/kontourai/flow/compare/v5.1.4...v5.2.0) (2026-10-10)


### Features

* **runtime:** amend unconsumed pending forward edges ([#270](https://github.com/kontourai/flow/issues/270)) ([7760336](https://github.com/kontourai/flow/commit/7760336c8e15b11d2fa5ed67caa08d791fda75fb))

## [5.1.4](https://github.com/kontourai/flow/compare/v5.1.3...v5.1.4) (2026-10-09)


### Fixes

* **console:** answer HEAD /api/stream without opening a stream ([#264](https://github.com/kontourai/flow/issues/264)) ([42989be](https://github.com/kontourai/flow/commit/42989be3a092ca7fedbaef21593270a2f704e610)), closes [#258](https://github.com/kontourai/flow/issues/258)
* **console:** end open event streams on close so shutdown resolves ([#267](https://github.com/kontourai/flow/issues/267)) ([4b32d6b](https://github.com/kontourai/flow/commit/4b32d6be2347f1cfa256dbdc716de99ff8d573c5)), closes [#265](https://github.com/kontourai/flow/issues/265)
* **runtime:** reappraise prior gates from the actual cursor ([#269](https://github.com/kontourai/flow/issues/269)) ([23792c6](https://github.com/kontourai/flow/commit/23792c619ed8eab53d244a49bb53b2063a67bcb9))

## [5.1.3](https://github.com/kontourai/flow/compare/v5.1.2...v5.1.3) (2026-10-03)


### Fixes

* **gates:** separate record and metadata derivation budgets ([#262](https://github.com/kontourai/flow/issues/262)) ([2e66f98](https://github.com/kontourai/flow/commit/2e66f98fab34c8f1abda8528394c565005d946e1))

## [5.1.2](https://github.com/kontourai/flow/compare/v5.1.1...v5.1.2) (2026-10-01)


### Fixes

* **console-ui:** resync @kontourai/ui 1.18 tokens and check drift before the build ([#257](https://github.com/kontourai/flow/issues/257)) ([e28740d](https://github.com/kontourai/flow/commit/e28740d95a78badb34fdae02157ba88ab6f3eeb3)), closes [#256](https://github.com/kontourai/flow/issues/256)


### Documentation

* **agents:** point UI work at the Kontour DESIGN.md ([#254](https://github.com/kontourai/flow/issues/254)) ([0bffbf1](https://github.com/kontourai/flow/commit/0bffbf14c413ccef0aa61163e31b5b1f30c24124))

## [5.1.1](https://github.com/kontourai/flow/compare/v5.1.0...v5.1.1) (2026-08-29)


### Fixes

* tolerate platforms that refuse directory fsync ([#248](https://github.com/kontourai/flow/issues/248)) ([#249](https://github.com/kontourai/flow/issues/249)) ([42ea55d](https://github.com/kontourai/flow/commit/42ea55dbcbebd1a86c60fcf5e488995ee5d87780))

## [5.1.0](https://github.com/kontourai/flow/compare/v5.0.0...v5.1.0) (2026-08-26)


### Features

* publish exact gate evaluation receipts and authorized reads ([#245](https://github.com/kontourai/flow/issues/245)) ([a177198](https://github.com/kontourai/flow/commit/a177198c0b81c79d91063d0275c62cdcdf788915))

## [5.0.0](https://github.com/kontourai/flow/compare/v4.0.0...v5.0.0) (2026-08-05)


### ⚠ BREAKING CHANGES

* **gates:** trusted authority metadata remains removed and project config application requires a trusted publisher; migration guidance now targets Flow 5.0.0.

### Features

* **kit:** declare builder.build workflow routing ([#214](https://github.com/kontourai/flow/issues/214)) ([23a84ac](https://github.com/kontourai/flow/commit/23a84ac2f5ed1139723503f89ed0db7724825489))


### Fixes

* **evidence:** refuse evidence writes for gates the run cannot appraise ([#223](https://github.com/kontourai/flow/issues/223)) ([#236](https://github.com/kontourai/flow/issues/236)) ([d2252d4](https://github.com/kontourai/flow/commit/d2252d4fd947e5da65818bb69dd896af76475967))
* **exception:** do not misreport run status when accepting exception for unreached gate ([#212](https://github.com/kontourai/flow/issues/212)) ([#234](https://github.com/kontourai/flow/issues/234)) ([1915421](https://github.com/kontourai/flow/commit/19154214279c53c43a373901e49083e3427d3d23))
* **gates:** enforce trusted producer pins ([#215](https://github.com/kontourai/flow/issues/215)) ([9db117e](https://github.com/kontourai/flow/commit/9db117e8d822ae807928f7274644ae2626f0e3a4))
* **gates:** exception may not override explicitly failed evidence ([#198](https://github.com/kontourai/flow/issues/198)) ([#235](https://github.com/kontourai/flow/issues/235)) ([3a5c60f](https://github.com/kontourai/flow/commit/3a5c60f8c93d1727d6523e0c5050e579d36f6e9e))
* **gates:** re-verify evidence artifact integrity at evaluation time ([#205](https://github.com/kontourai/flow/issues/205)) ([#228](https://github.com/kontourai/flow/issues/228)) ([22498b4](https://github.com/kontourai/flow/commit/22498b4e71f530f198fe789eabf4d9e3eb7921c1))
* **init:** report a distinct, actionable error when --cwd does not exist ([#156](https://github.com/kontourai/flow/issues/156)) ([#227](https://github.com/kontourai/flow/issues/227)) ([ae28c5c](https://github.com/kontourai/flow/commit/ae28c5cce1821fc72ed7333041e4e4878683525c))
* **reports:** report terminal step of completed run as passed, not current ([#211](https://github.com/kontourai/flow/issues/211)) ([#232](https://github.com/kontourai/flow/issues/232)) ([ecf3e89](https://github.com/kontourai/flow/commit/ecf3e893ec84b6936610bcd6cda579c4915af672))
* **route-back:** count logical failures, not evidence re-evaluations ([#153](https://github.com/kontourai/flow/issues/153)) ([#229](https://github.com/kontourai/flow/issues/229)) ([20ccaf3](https://github.com/kontourai/flow/commit/20ccaf30b3dbf89a86dfa0b931733112451d476a))
* **route-back:** normalise unrecognised reasons to default and bound gates without policy ([#197](https://github.com/kontourai/flow/issues/197)) ([#233](https://github.com/kontourai/flow/issues/233)) ([43a1a0d](https://github.com/kontourai/flow/commit/43a1a0d70cb66478f81de622b77e48d6d5031d8e))
* **route-back:** tolerate legacy unbounded limit_exceeded in retry proof; race-test and comment follow-ups ([#240](https://github.com/kontourai/flow/issues/240)) ([0c03702](https://github.com/kontourai/flow/commit/0c03702a1efe8c3a0c5630e0660894f9ab5a475e))

## [4.0.0](https://github.com/kontourai/flow/compare/v3.12.0...v4.0.0) (2026-08-02)


### Fixes

* **reports:** roll the run-output bundle up honestly ([#203](https://github.com/kontourai/flow/issues/203)) ([#213](https://github.com/kontourai/flow/issues/213)) ([7a3f58b](https://github.com/kontourai/flow/commit/7a3f58ba71b868b932fe67fb1b7cba5b8c876000))
* **runtime:** evaluate a named gate against the run's real cursor ([#202](https://github.com/kontourai/flow/issues/202)) ([#210](https://github.com/kontourai/flow/issues/210)) ([d6172c0](https://github.com/kontourai/flow/commit/d6172c0a18631383755c272788c5e21e15ca68a6))
* **runtime:** publish run artifacts atomically ([#201](https://github.com/kontourai/flow/issues/201)) ([#208](https://github.com/kontourai/flow/issues/208)) ([8038d13](https://github.com/kontourai/flow/commit/8038d131b785001849af376e149e6ad2d6e6e285))


### Documentation

* migration note for the 4.0.0 breaking changes ([#216](https://github.com/kontourai/flow/issues/216)) ([943a33a](https://github.com/kontourai/flow/commit/943a33a7ec862183dcfb403e3c8528c661e23cf8))

## [3.12.0](https://github.com/kontourai/flow/compare/v3.11.0...v3.12.0) (2026-07-28)


### Features

* **runtime:** assert recovery inputs before fence reopen ([#193](https://github.com/kontourai/flow/issues/193)) ([6888dfc](https://github.com/kontourai/flow/commit/6888dfcf6717fda77cf560d99b9abf7aad432227))

## [3.11.0](https://github.com/kontourai/flow/compare/v3.10.0...v3.11.0) (2026-07-28)


### Features

* support deferred trust attachment evaluation ([#191](https://github.com/kontourai/flow/issues/191)) ([1e3dcf6](https://github.com/kontourai/flow/commit/1e3dcf6719cef68f22eb855da69b29c6f47919d1))


### Documentation

* use US spellings ([#186](https://github.com/kontourai/flow/issues/186)) ([320f617](https://github.com/kontourai/flow/commit/320f617d1d46677891973a0f540dc485b84c3321))

## [3.10.0](https://github.com/kontourai/flow/compare/v3.9.0...v3.10.0) (2026-07-25)


### Features

* **gates:** validate date-time formats in trust bundles ([#184](https://github.com/kontourai/flow/issues/184)) ([200c586](https://github.com/kontourai/flow/commit/200c5864c239f9915cd6b5df453b0a7b882dcbec)), closes [#183](https://github.com/kontourai/flow/issues/183)

## [3.9.0](https://github.com/kontourai/flow/compare/v3.8.1...v3.9.0) (2026-07-25)


### Features

* add durable multi-cursor execution ([#182](https://github.com/kontourai/flow/issues/182)) ([49ae21d](https://github.com/kontourai/flow/commit/49ae21d4d8c65dc0bbe5096500e634dc7cc05985))
* define mutable-resource step claims ([#180](https://github.com/kontourai/flow/issues/180)) ([aef6c80](https://github.com/kontourai/flow/commit/aef6c80e00564de2ae8d3b708de1b91554dd95aa))

## [3.8.1](https://github.com/kontourai/flow/compare/v3.8.0...v3.8.1) (2026-07-24)


### Fixes

* bind queued mutations to recovery completion ([ee69dcc](https://github.com/kontourai/flow/commit/ee69dccab55f614570fd0534d9104e9de1c2ea86))
* confine mutation ticket cleanup paths ([008f4b2](https://github.com/kontourai/flow/commit/008f4b234381a50d0d16d91d85f87ff219e58a27))
* observe recovery while mutation waits ([811e188](https://github.com/kontourai/flow/commit/811e1889056b4654f1c4dec1306b7fb3ebf0b1f2))
* preserve mutations queued before recovery ([ee8411e](https://github.com/kontourai/flow/commit/ee8411ea604399591d2dd6170a73acfbab12dcf2))
* preserve mutations queued before recovery ([#177](https://github.com/kontourai/flow/issues/177)) ([af0bab4](https://github.com/kontourai/flow/commit/af0bab4d3950a4482d9c000f541476bb610573ce))
* quarantine mutation tickets before cleanup ([b243b83](https://github.com/kontourai/flow/commit/b243b83cb8dbc845da86419c99f1d139e081b5fb))

## [3.8.0](https://github.com/kontourai/flow/compare/v3.7.0...v3.8.0) (2026-07-24)


### Features

* add run recovery fence ([#175](https://github.com/kontourai/flow/issues/175)) ([f750ad2](https://github.com/kontourai/flow/commit/f750ad2959d3d5ce1dff7807cf803dca30531c46))

## [3.7.0](https://github.com/kontourai/flow/compare/v3.6.2...v3.7.0) (2026-07-22)


### Features

* continue paused gates atomically ([5472fd6](https://github.com/kontourai/flow/commit/5472fd62833a7306fc2787fa09f331a65615650e))
* continue paused gates atomically ([#172](https://github.com/kontourai/flow/issues/172)) ([8254c84](https://github.com/kontourai/flow/commit/8254c84e9c383ba9799ef8d4f4b9da380d7331cf))

## [3.6.2](https://github.com/kontourai/flow/compare/v3.6.1...v3.6.2) (2026-07-22)


### Fixes

* allow additive routes after historical gate outcomes ([d8bf552](https://github.com/kontourai/flow/commit/d8bf5528447a0094fef230cac501f3c54f123a46))

## [3.6.1](https://github.com/kontourai/flow/compare/v3.6.0...v3.6.1) (2026-07-21)


### Fixes

* release exhausted-run immutability ([52d9977](https://github.com/kontourai/flow/commit/52d997722099c18e277f87b564d0135972ff2595))
* release exhausted-run immutability ([#163](https://github.com/kontourai/flow/issues/163)) ([278579b](https://github.com/kontourai/flow/commit/278579bb9e9ac1747494ae67fe48fb16d5bfced9))

## [3.6.0](https://github.com/kontourai/flow/compare/v3.5.0...v3.6.0) (2026-07-20)


### Features

* authorize active Flow definition amendments ([43ac6fc](https://github.com/kontourai/flow/commit/43ac6fcfe884535b49b92d70c2941bd394ae09de))
* authorize active run definition amendments ([0b37170](https://github.com/kontourai/flow/commit/0b37170c609254ce3d67f6673961b52e8ddabdcc))


### Fixes

* bind consumer validation to canonical run head ([33de3ad](https://github.com/kontourai/flow/commit/33de3adbc8f96ebe790b2542f4512c78759a8867))
* drain console watcher repairs on close ([640ce44](https://github.com/kontourai/flow/commit/640ce44452cceccaa1b7fd8710255ce9cb3b0a81))
* handle EPERM process group probes ([71a0cf1](https://github.com/kontourai/flow/commit/71a0cf139b079e7aa508590b8bbebf8eb84185e5))
* hold verification lease across Flow tests ([acb8757](https://github.com/kontourai/flow/commit/acb87579600be00396aeade260384fdbb96b9169))
* isolate concurrent Flow verification ([45217d9](https://github.com/kontourai/flow/commit/45217d9d9dc3064131b6175475edb9dfa51d645a))
* make definition amendment ledgers replayable ([a75bacb](https://github.com/kontourai/flow/commit/a75bacb609781f121f545bca25bbd00e85620deb))
* retain build lease through child shutdown ([f7a1d18](https://github.com/kontourai/flow/commit/f7a1d186b48a501a09ef061b3780ebce05cea4b5))
* serialize report projection repair ([a9cb155](https://github.com/kontourai/flow/commit/a9cb1559eb5f476631d4e862de7cba352e20d371))

## [3.5.0](https://github.com/kontourai/flow/compare/v3.4.0...v3.5.0) (2026-07-20)


### Features

* add pure trust attachment reducer ([c9345db](https://github.com/kontourai/flow/commit/c9345dbca50d621305aad5c44500fe9f178325b3))
* add pure trust attachment reducer ([d74d895](https://github.com/kontourai/flow/commit/d74d895834bcfc87d03a9d598bdae0b80b84ed66))

## [3.4.0](https://github.com/kontourai/flow/compare/v3.3.0...v3.4.0) (2026-07-19)


### Features

* **runtime:** authorize bounded retry epochs ([#141](https://github.com/kontourai/flow/issues/141)) ([4f9d073](https://github.com/kontourai/flow/commit/4f9d073afa15bcd4a4e5fce89f27a07a10774a72))

## [3.3.0](https://github.com/kontourai/flow/compare/v3.2.0...v3.3.0) (2026-07-17)


### Features

* **examples:** live/post-deploy verification as a first-class passive pattern ([#138](https://github.com/kontourai/flow/issues/138)) ([b5446d4](https://github.com/kontourai/flow/commit/b5446d4e91b34aacf741a9b3b83b9b718e4d9f5a)), closes [#135](https://github.com/kontourai/flow/issues/135)

## [3.2.0](https://github.com/kontourai/flow/compare/v3.1.4...v3.2.0) (2026-07-16)


### Features

* **cli:** capture command output as gate evidence ([#137](https://github.com/kontourai/flow/issues/137)) ([b4fbcde](https://github.com/kontourai/flow/commit/b4fbcde5278a2d58119fb50ee856d1d9c6b2616a)), closes [#134](https://github.com/kontourai/flow/issues/134)


### Documentation

* update trust-bundle-evidence hachure refs to 0.14.0 ([#133](https://github.com/kontourai/flow/issues/133)) ([d057382](https://github.com/kontourai/flow/commit/d057382111a4ddb0678e3405135996f4b7d6dadc))

## [3.1.4](https://github.com/kontourai/flow/compare/v3.1.3...v3.1.4) (2026-07-11)


### Fixes

* reroute stale upstream gates automatically ([#128](https://github.com/kontourai/flow/issues/128)) ([#129](https://github.com/kontourai/flow/issues/129)) ([34aad25](https://github.com/kontourai/flow/commit/34aad2579de6a079ed0b365e068e2fe80e225566))

## [3.1.3](https://github.com/kontourai/flow/compare/v3.1.2...v3.1.3) (2026-07-11)


### Fixes

* require current claims after gate re-entry ([#126](https://github.com/kontourai/flow/issues/126)) ([d7b2446](https://github.com/kontourai/flow/commit/d7b2446f8bac547b06eebc0c52e11cc94d69b3ce))

## [3.1.2](https://github.com/kontourai/flow/compare/v3.1.1...v3.1.2) (2026-07-11)


### Fixes

* scope evidence to the current gate visit ([#123](https://github.com/kontourai/flow/issues/123)) ([00e859d](https://github.com/kontourai/flow/commit/00e859db8b15eb534c2e9b42f88e46bbaee95d5d))

## [3.1.1](https://github.com/kontourai/flow/compare/v3.1.0...v3.1.1) (2026-07-11)


### Fixes

* attach evidence from one byte snapshot ([#120](https://github.com/kontourai/flow/issues/120)) ([7002310](https://github.com/kontourai/flow/commit/7002310d8b2f1cd1b8605e64e2a100f9bfa70a37))

## [3.1.0](https://github.com/kontourai/flow/compare/v3.0.0...v3.1.0) (2026-07-10)


### Features

* add canonical Flow Run lifecycle authority ([#116](https://github.com/kontourai/flow/issues/116)) ([1abc91d](https://github.com/kontourai/flow/commit/1abc91de28ec36ce666ca450ed244f299caa6d40))

## [3.0.0](https://github.com/kontourai/flow/compare/v2.0.0...v3.0.0) (2026-07-10)


### ⚠ BREAKING CHANGES

* runDir and all runtime commands now use .kontourai/flow. Existing .flow/runs state requires explicit operator migration and is not read by the current runtime.

### Features

* move generated Flow state to .kontourai/flow ([#112](https://github.com/kontourai/flow/issues/112)) ([82d5331](https://github.com/kontourai/flow/commit/82d5331e889842eb30f9be33e7405ee3dbd8f5d0))

## [2.0.0](https://github.com/kontourai/flow/compare/v1.4.1...v2.0.0) (2026-07-02)


### ⚠ BREAKING CHANGES

* flow emits hachure 0.9.0-format trust bundles (Claim.facet, schemaVersion 5) and validates attached bundles against the hachure 0.9 schema strictly (legacy schemaVersion 2-4 bundles are rejected at the Ajv layer). The functional change landed in #100 as a chore: commit, which release-please does not release; this commit records the correct semver signal.

### Features

* trust bundles now emit facet + schemaVersion 5 (surface 2.0, hachure 0.9) ([#101](https://github.com/kontourai/flow/issues/101)) ([f5092cc](https://github.com/kontourai/flow/commit/f5092cc443ab190441d96682a8af204c8ed2b274))

## [1.4.1](https://github.com/kontourai/flow/compare/v1.4.0...v1.4.1) (2026-06-24)


### Documentation

* **lessons:** capture release-train gotchas (GIT_* hook leak, stale lock, statusFunctionVersion drift) ([#89](https://github.com/kontourai/flow/issues/89)) ([b208436](https://github.com/kontourai/flow/commit/b208436993bfa0511e231131b33e1be0a3c4d6ef))

## [1.4.0](https://github.com/kontourai/flow/compare/v1.3.0...v1.4.0) (2026-06-17)


### Features

* route-back cascade, trust freshness, bundle recursion, ConsoleSink, ingest contract + &lt;flow-run-panel&gt; ([#85](https://github.com/kontourai/flow/issues/85)) ([943e225](https://github.com/kontourai/flow/commit/943e225804a7a3093aa9358eb4abc8155a57a57f))

## [1.3.0](https://github.com/kontourai/flow/compare/v1.2.0...v1.3.0) (2026-06-16)


### Features

* gate evidence accepts trust.bundle (Hachure open format), replacing surface.claim ([#84](https://github.com/kontourai/flow/issues/84)) ([1e372f2](https://github.com/kontourai/flow/commit/1e372f2f13fc058977821c74a6c01fb5dc6bf62c))
* hard-remove flow validate-kit alias ([e2ce388](https://github.com/kontourai/flow/commit/e2ce3886ddb2f18af9c98e9f5b82c3ba0004685a))
* hard-remove flow validate-kit alias ([bea6181](https://github.com/kontourai/flow/commit/bea6181c22e6a8798e72cdd0ac0c69e8465f6b91))

## [1.2.0](https://github.com/kontourai/flow/compare/v1.1.0...v1.2.0) (2026-06-15)


### Features

* add agent-blind kit operations per ADR 0008 (flow kit validate|install|inspect) ([201d205](https://github.com/kontourai/flow/commit/201d20595061506534c6b7209b5c1f4d7bd542b6))
* agent-blind kit operations (flow kit validate|install|inspect) per ADR 0008 ([f299c16](https://github.com/kontourai/flow/commit/f299c163dd99343ef7168747cb420b05f635eeb5))

## [1.1.0](https://github.com/kontourai/flow/compare/v1.0.0...v1.1.0) (2026-06-15)


### Features

* dependency-DAG stages (Phase 1 — needs + readiness derivation) ([#73](https://github.com/kontourai/flow/issues/73)) ([dfd9dda](https://github.com/kontourai/flow/commit/dfd9ddaf3a43495bc21da76ebff55ec6696e2d5b))

## [1.0.0](https://github.com/kontourai/flow/compare/v0.3.0...v1.0.0) (2026-06-12)


### ⚠ BREAKING CHANGES

* require Node >= 22; verify on current LTS (22, 24) ([#71](https://github.com/kontourai/flow/issues/71))

### Features

* require Node &gt;= 22; verify on current LTS (22, 24) ([#71](https://github.com/kontourai/flow/issues/71)) ([5e0cf7c](https://github.com/kontourai/flow/commit/5e0cf7c0d266f5b83d438b10defb1b613187bee6))

## [0.3.0](https://github.com/kontourai/flow/compare/v0.2.0...v0.3.0) (2026-06-12)


### Features

* **console:** end-user UX overhaul with live updates ([#69](https://github.com/kontourai/flow/issues/69)) ([0d659b4](https://github.com/kontourai/flow/commit/0d659b4eca8f96646e3c1d887220549186656093))

## [0.2.0](https://github.com/kontourai/flow/compare/v0.1.20...v0.2.0) (2026-06-12)


### Features

* Flow Kit container spec — kits are Flow's distribution unit ([df68d6e](https://github.com/kontourai/flow/commit/df68d6e72028754b556f385003a2a2ad9b6f9777))
* Flow Kit container spec — kits are Flow's distribution unit ([32d5351](https://github.com/kontourai/flow/commit/32d5351efe0d6cb337fdaa33651b425e7c48edf7))


### Fixes

* register Flow Kit Container page in docs site build ([3f51985](https://github.com/kontourai/flow/commit/3f51985c05bae7a4f9217abe470658d6043dea29))

## [0.1.20](https://github.com/kontourai/flow/compare/v0.1.19...v0.1.20) (2026-06-12)


### Fixes

* **ci:** author release PRs via kontour-release-bot app token ([0bb0684](https://github.com/kontourai/flow/commit/0bb068425331348a16b1537499881a3e8235896c))


### Documentation

* route-back reason reference table; governance files ([49c7546](https://github.com/kontourai/flow/commit/49c75465ec4e0c510267b2326c00231188e5f63b))

## [0.1.19](https://github.com/kontourai/flow/compare/v0.1.18...v0.1.19) (2026-06-11)


### Documentation

* AGENTS.md — small map with links for fresh agents ([#63](https://github.com/kontourai/flow/issues/63)) ([f7a3692](https://github.com/kontourai/flow/commit/f7a3692f74ee5c6e5d3c9e73feea904b3f1d87a1))

## 0.1.18

- Completed runs now report "run complete; no further action required"
  instead of repeating the final gate's attach-evidence instruction.
- Commits the VHS demo tape and a regeneration script
  (`scripts/docs-site/record-demo.sh`) so the README recording can be
  refreshed when CLI output changes.
- Adds evidence supersession: `flow attach-evidence --supersede <evidence-id>`
  marks earlier same-gate evidence as replaced. Superseded entries stay in the
  manifest for audit but no longer drive gate outcomes, making the route-back
  "replace failing evidence" instruction executable.
- Adds the `examples/scenarios/adversarial-survey/` scenario: the adversarial
  route-back pattern run end to end with Survey-shaped per-round review
  evidence, including recovery through supersession.
- Cross-links the Kontour family throughout the docs and adds a Survey row to
  the product table.

## 0.1.17

- Fixes `flow init` failing to copy the bundled sample definition after the
  `src/runtime/` move: `moduleRoot()` now resolves the package root by locating
  `package.json` instead of assuming a fixed directory depth, and CLI runtime
  tests cover the init scaffold path.
- Adds `flow init --demo`, which scaffolds a ready-made `demo` run (plan gate
  passed, sitting at implement) so status, resume, and the console have real
  state to show immediately; `scaffoldDemoRun` is exported from the package
  root.
- Adds `flow evaluate --exit-code` for CI and agent-hook enforcement: exits
  non-zero unless every evaluated gate passed.
- Surfaces gate expectation `explore_hint` text on blocked gates in `flow
  status` summaries and `flow resume` output.
- Prints a friendly empty state from `flow list` when no runs exist.
- Restructures documentation: focused guides for getting started, use cases,
  evidence, gates and route-back, agent hooks, project config, release
  readiness, the CLI, and the library; merges product boundaries and market
  positioning into the product vision; retires the standalone adversarial-pass
  note into the gates guide.
- Adds a Kontour-branded, mobile-optimized GitHub Pages docs site built by
  `npm run docs:build` (`scripts/docs-site/build.ts`), checked by
  `npm run docs:check` in CI, and deployed by the `Docs` workflow.

## 0.1.16

- Collapses the npm package API to the `@kontourai/flow` root import plus the
  `flow` CLI, removing console package subpaths.
- Removes root compatibility source shims for console projection, console
  server, and runtime file helpers while keeping those APIs available from the
  package root.
- Adds package contents coverage so stale root generated entrypoint files cannot
  be included in the published package.
- Updates tests and docs to use the root package API and the `src/console/` and
  `src/runtime/` implementation homes.

## 0.1.15

- Closes authored `FlowDefinition`, `FlowGate`, `FlowExpectation`, and
  `FlowStep` public types so stale and unknown top-level Flow Definition fields
  fail TypeScript excess-property checks.
- Adds a focused public contract type fixture for typed gate `expects`,
  gate-level `requires` rejection, and intentionally open evidence, diagnostic,
  release, runtime, and config extension surfaces.
- Removes stale ADR transition wording now that typed `expects` is the authored
  gate expectation contract.

## 0.1.14

- Makes typed gate `expects` the only authored Flow Definition expectation
  field.
- Removes gate-level `requires` from public examples, schemas, runtime
  validation, fallback evaluation, docs, and tests.
- Preserves gate behavior through typed `surface.claim` expectations, route-back
  handling, reports, transitions, CLI validation, and package checks.

## 0.1.13

- Removes the obsolete named gate evaluator from the package root API.
- Keeps `evaluateGate` as the public gate evaluation entrypoint for flat v0.1
  definitions, typed expectations, route-back policy, and Surface claim checks.
- Locks the cleaned package root export boundary in runtime tests.

## 0.1.12

- Adds a docs index so developers can find package, contributor, repo
  structure, architecture, boundary, vision, positioning, example, and ADR
  material from one place.
- Points the README at the docs index instead of scattering contributor and
  structure links in package-facing copy.
- Keeps contributor docs focused on source layout, validation, hooks, local
  product state, and release prep.

## 0.1.11

- Splits the oversized Node schema/runtime suite into focused domain files
  under `tests/node/` for package runtime, CLI, config merge, definitions,
  transitions, release checks, Surface claim handling, route-back behavior, and
  reports.
- Adds shared test-only helpers under `tests/node/helpers/` so fixture loading,
  CLI setup, config fixtures, route-back fixtures, and schema assertions have a
  clear home.
- Keeps `check:schemas` on the full Node contract lane so the split preserves
  the previous runtime/schema coverage.

## 0.1.10

- Defines the public npm package API boundary as `@kontourai/flow`,
  `@kontourai/flow/console-projection`, and `@kontourai/flow/console-server`.
- Adds package-boundary tests that import the supported entrypoints as package
  specifiers and reject representative generated implementation subpaths.
- Clarifies that packaged `dist/` domain files are build output, not public
  consumer subpaths.

## 0.1.9

- Organizes Flow runtime source into domain folders for contracts, runtime,
  shared helpers, config, definitions, gates, transitions, reports, release
  checks, and console implementation.
- Keeps package-facing root shims for the CLI, console projection, console
  server, and internal file helpers so generated package entrypoints remain
  stable.
- Moves Node test suites from `scripts/` to `tests/node/` and leaves
  `scripts/` focused on operational repository tooling.

## 0.1.8

- Documents the published `examples/` boundary with top-level and console
  projection scenario READMEs.
- Keeps the console projection `.flow` run fixture in the package as a
  deliberate local-file example for console consumers.
- Adds npm pack contents assertions so package-visible examples, schemas, built
  output, and excluded repo-only files cannot drift silently.

## 0.1.7

- Made the README package-first by moving contributor hook and TypeScript
  development details to `docs/contributing.md`.
- Removed stale historical cleanup and one-time release setup notes now that
  source control and current docs preserve the useful decisions.
- Kept transient workflow artifacts out of the published package surface.

## 0.1.6

- Clarified the generated `.flow/runs/<run-id>/` layout and documented
  `state.json` as the flat v0.1 Flow Run continuation authority.
- Added run layout constants and drift checks for generated runs and the
  package-visible console projection scenario.
- Added run identity metadata to newly generated evidence manifests while
  keeping Flow Run state, evidence manifests, and reports out of the current
  Resource Contract migration.

## 0.1.5

- Added Flow Project Config Resource Contract authoring support with
  `apiVersion`, `kind`, `metadata`, and `spec`.
- Preserved flat `.flow/config.json` compatibility while normalizing
  Resource-shaped configs to the existing flat runtime config.
- Added Resource-shaped project config merge coverage and a package-visible
  example.

## 0.1.4

- Made CLI `--cwd <path>` consistently scope run lifecycle commands and local
  file inputs instead of only the console command.
- Added regression coverage for starting, attaching evidence, evaluating,
  reading status, reading reports, and listing runs from a caller-selected cwd.

## 0.1.3

- Added Flow Definition Resource Contract authoring support with
  `apiVersion`, `kind`, `metadata`, and `spec`.
- Preserved flat v0.1 Flow Definition compatibility for existing files and API
  callers.
- Normalized Resource-shaped definitions to flat runtime snapshots for start,
  load, report, and transition flows.
- Added a Resource-shaped Flow Definition example and README guidance that
  explicitly limits this compatibility slice to Flow Definition resources.

## 0.1.2

- Renamed published example data from `examples/fixtures/` to `examples/scenarios/`
  so package-visible examples read as developer scenarios rather than test-only
  fixtures.
- Updated README, repo structure docs, scripts, and browser test
  support paths for the scenario layout.
- Included the `Publish NPM` ancestry-check fix from PR #41 so future release
  workflow reruns can validate older tag commits after `main` advances.

## 0.1.1

- Split Flow core runtime code into focused domain modules while preserving the
  package root export surface.
- Added durable repo structure, architecture, product-boundary, and cleanup
  documentation.
- Hardened Markdown report rendering with escaping and line-break normalization.
- Published `@kontourai/flow@0.1.1` to npm as `latest`.

## 0.1.0

- Initial public npm package for the local file-backed Flow CLI and library.
