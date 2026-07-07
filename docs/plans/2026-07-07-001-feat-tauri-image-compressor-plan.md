---
title: "feat: Build Tauri image compressor MVP"
created_at: "2026-07-07"
type: feat
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-plan-bootstrap
execution: code
deepened: "2026-07-07"
---

# feat: Build Tauri Image Compressor MVP

## Goal Capsule

| Field | Value |
|---|---|
| Objective | Build a local desktop image compressor/editor MVP with React UI, Tauri v2 shell, and Rust image-processing core. |
| Authority | User request and attached MVP scope define product behavior; current Tauri/crate docs shape implementation details. |
| Execution profile | Greenfield code project; implement in dependency order; prefer `bun` for frontend/package scripts. |
| Stop conditions | Stop if core image crates cannot compile on the local Rust toolchain, if Tauri scaffolding cannot build locally, or if a requested format cannot be safely encoded without weakening original-file safety. |
| Tail ownership | LFG continues through implementation, review, local verification, and local-only commit/ship handling when no remote exists. |

---

## Product Contract

### Summary

This plan builds a first usable version of a local image compressor: users can add files or folders, scan supported image formats, choose a compression preset and basic edit/export options, run batch compression without blocking the UI, compare before/after, and receive `report.json` in a safe `compressed` output folder.

### Problem Frame

The user wants a desktop tool where the UI stays simple while Rust owns file I/O, image decoding, compression, output safety, progress, and reports. The attached MVP explicitly warns against making the first version too large, so the first build should land a working compression workflow and leave advanced quality analysis and professional editing surfaces for later.

The implementation must avoid sending base64 images through the frontend. The frontend passes paths and options to Rust commands, and Rust emits progress/results back to the UI.

### Requirements

**Input and scanning**

- R1. Users can add individual image files and folders through drag/drop and a picker path.
- R2. The scanner recursively discovers `.jpg`, `.jpeg`, `.png`, `.webp`, and `.avif` files and returns file size, dimensions, detected format, and status.
- R3. Unsupported files are ignored or reported as skipped without stopping the scan.

**Compression and editing**

- R4. Users can choose `lossless`, `recommended`, `extreme`, `web`, or `social` presets.
- R5. Users can run batch compression through Rust without blocking the UI, with per-file progress and aggregate completion.
- R6. Users can choose same-format output or basic `jpg`, `png`, `webp`, and `avif` conversion when the encoder path supports it.
- R7. Users can optionally constrain max width/height and provide a numeric crop rectangle; visual drag handles are deferred.
- R8. Metadata is stripped by default, with `keep_metadata` and `keep_icc_profile` accepted as explicit request fields for future-preserving behavior where the selected encoder supports it.

**Output and safety**

- R9. Original files are never overwritten by default; output goes to a sibling or selected `compressed` folder.
- R10. File writes use temporary output plus atomic rename/copy fallback so failed compression never deletes or corrupts the original.
- R11. If the compressed output is larger than the input and the user did not opt into larger outputs, the item is marked skipped and the original is left unchanged.
- R12. The app preserves directory structure for folder inputs when practical.
- R13. The backend canonicalizes selected input/output paths and rejects writes that would escape the selected output root or collide with the original file.

**Review and reporting**

- R14. The UI shows original size, compressed size, saved bytes, saved percent, elapsed time, dimensions, and status for each item.
- R15. The UI supports a before/after preview using local file URLs returned by Rust rather than raw base64 payloads.
- R16. The backend writes `report.json` with per-file results and aggregate totals after each batch.
- R17. Aggregate metrics include total input bytes, total output bytes, saved bytes, saved percent, processed count, success count, skipped count, failed count, elapsed time, total megapixels, and approximate MP/s.
- R18. Unsupported or unavailable encoder targets are surfaced as per-file `skipped_unsupported` results with a human-readable reason in the UI and report.

**Performance and resilience**

- R19. The backend processes images from paths, streams progress per completed file, and avoids decoding all batch items into memory at once.
- R20. CPU-bound image work runs outside the async command path using a bounded worker strategy.
- R21. Large images are processed sequentially or at reduced concurrency when their decoded pixel footprint would make normal parallelism unsafe.
- R22. The MVP performs all processing locally and does not upload files, reports, or metadata to a network service.

### Acceptance Examples

- AE1. Given a folder containing JPG, PNG, WebP, AVIF, and a PDF, when the user scans the folder, then only supported images appear in the list and the PDF does not abort the scan.
- AE2. Given three scanned images, when the user selects `recommended` and starts compression, then the UI receives progress for each item and shows final sizes after the batch completes.
- AE3. Given an already optimized image where output is larger, when compression finishes, then the output temp file is removed and the item is marked `skipped_larger`.
- AE4. Given no explicit output directory, when a batch completes, then outputs and `report.json` are written under a `compressed` folder without overwriting originals.
- AE5. Given a crop rectangle and max dimensions, when compression runs, then the output applies crop before resize and the result dimensions reflect the transform.

### Scope Boundaries

#### In Scope

- React + Vite frontend.
- Tauri v2 desktop shell.
- Rust commands for scanning, preview URL creation, compression, and report generation.
- Rust image pipeline with codec adapters and preset mapping.
- Basic numeric resize/crop/format options.
- Compression report JSON.
- Focused Rust and frontend unit tests plus build/type/lint verification.

#### Deferred to Follow-Up Work

- Visual crop handles, rotate controls, batch rename, saved presets, OCR-based text detection, responsive image sets, quality heatmaps, plugin system, and mobile packaging.
- SSIM, PSNR, Butteraugli, and perceptual diff images.
- libvips-backed tiling/streaming pipeline for very large production workloads.
- Bundled sidecar distribution for MozJPEG, pngquant, cwebp, avifenc, or libvips.
- Full metadata preservation semantics across EXIF, XMP, GPS, ICC, and C2PA.

---

## Planning Contract

### Key Technical Decisions

- KTD1. Keep frontend payloads path-based. Tauri commands receive paths and options, while preview uses safe local URLs returned from Rust; this follows Tauri's command/event model and avoids moving large images through JavaScript.
- KTD2. Use Tauri events for progress, not command polling. A batch command returns the final report, while `compress-progress` events update each row after each image finishes.
- KTD3. Start with Rust crates that compile with the app, then isolate codec adapters for later sidecars. `image` supplies common decoding/editing, `oxipng` handles PNG lossless optimization, `webp`/`ravif` can cover modern exports, and `mozjpeg` is evaluated behind a JPEG adapter rather than spread through the pipeline.
- KTD4. Preserve safety over maximum compression. The app writes temp files, compares sizes, skips larger results by default, and never overwrites originals unless a future explicit overwrite confirmation is added.
- KTD5. Treat resize/crop as core pipeline transforms but simple UI controls. Numeric crop and max-size fields satisfy the requested editing capability without committing first-version effort to a full editor canvas.
- KTD6. Use bounded concurrency. Parallelism is useful for batches, but the decoded RGBA footprint can be hundreds of MB per image, so the scheduler caps concurrent jobs and lowers concurrency for large images.
- KTD7. Keep the report schema stable and explicit. `report.json` is both a user deliverable and a verification artifact, so it records per-file results plus aggregate totals instead of relying on UI state.
- KTD8. Treat encoder support as capability-based, not promise-based. The UI may present WebP/AVIF targets, but the backend is authoritative: if a target encoder cannot satisfy the selected mode on the current build, the item returns `skipped_unsupported` instead of pretending compression succeeded.
- KTD9. Keep local-file authority narrow. The frontend uses dialog/drop entry points to collect paths, Rust canonicalizes paths before reading/writing, no shell sidecars run in MVP, and no network/telemetry dependency is added.

### Assumptions

- The first version prioritizes the attached MVP over building every advanced item from the broader product vision.
- AVIF/WebP support may be slower or more limited than JPEG/PNG in the first build; unsupported encode paths should fail per item and report clearly instead of failing the batch.
- Metadata stripping is achieved primarily by re-encoding through selected encoders in MVP; exact metadata preservation is deferred.
- There is no existing repository convention to preserve because the workspace is currently empty.

### Risks & Dependencies

- **Native codec build risk:** `mozjpeg`, `webp`, and `ravif` can add native or heavy transitive build work. Mitigation: keep each codec behind a small adapter and allow unsupported target results rather than making the whole batch fail.
- **Path authority risk:** A desktop app that accepts arbitrary paths can accidentally write outside the intended output tree. Mitigation: canonicalize inputs/outputs, derive default outputs under `compressed`, reject direct original-file collisions, and cover path behavior in Rust tests.
- **Memory pressure risk:** A single large RGBA decode can use hundreds of MB. Mitigation: estimate decoded footprint, reduce concurrency for large images, and avoid retaining original/compressed/preview buffers for the whole batch.
- **Metadata expectation risk:** Users may interpret `keep_metadata` as full EXIF/XMP/GPS/ICC preservation. Mitigation: document MVP metadata limitations and represent unsupported preservation as best-effort rather than silent success.

### System-Wide Impact

This change creates the entire project structure and establishes the public command/report contracts future versions will inherit. The most durable interfaces are the Rust request/result structs, status values, `report.json` schema, and frontend wrapper types; implementation should keep them explicit and tested because future sidecar, libvips, and quality-metric work will plug into those boundaries.

### High-Level Technical Design

```mermaid
flowchart TB
  UI[React App] --> Drop[DropZone and picker]
  Drop --> ScanCmd[scan_paths Tauri command]
  ScanCmd --> Scanner[Rust scanner]
  Scanner --> UI
  UI --> CompressCmd[compress_images Tauri command]
  CompressCmd --> Queue[bounded worker queue]
  Queue --> Pipeline[per-image pipeline]
  Pipeline --> Transform[crop resize metadata policy]
  Transform --> Codec[codec adapter]
  Codec --> SafeWrite[temp file then final output]
  SafeWrite --> Report[report.json]
  SafeWrite --> Event[compress-progress event]
  Event --> UI
  Report --> UI
  UI --> PreviewCmd[preview_asset command]
  PreviewCmd --> BeforeAfter[before after preview]
```

The pipeline order is scan metadata, decode only the current image, apply crop then resize, encode according to preset/output format, write a temp output, compare bytes, finalize or skip, emit progress, and update the final report.

### Output Structure

```text
.
├─ package.json
├─ index.html
├─ src/
│  ├─ App.tsx
│  ├─ main.tsx
│  ├─ components/
│  │  ├─ ComparePreview.tsx
│  │  ├─ CompressPanel.tsx
│  │  ├─ DropZone.tsx
│  │  ├─ ImageList.tsx
│  │  └─ ProgressBar.tsx
│  └─ lib/
│     ├─ report.ts
│     ├─ tauri.ts
│     └─ types.ts
└─ src-tauri/
   ├─ Cargo.toml
   ├─ tauri.conf.json
   ├─ capabilities/default.json
   └─ src/
      ├─ commands.rs
      ├─ error.rs
      ├─ lib.rs
      ├─ main.rs
      ├─ codecs/
      └─ core/
```

### Sources & Research

- Tauri v2 command docs: https://v2.tauri.app/develop/calling-rust/
- Tauri v2 Rust-to-frontend events/channels docs: https://v2.tauri.app/develop/calling-frontend/
- Tauri v2 filesystem permission scopes: https://v2.tauri.app/plugin/file-system/
- Tauri v2 sidecar docs for future binary encoders: https://v2.tauri.app/develop/sidecar/
- `image` 0.25 docs and format features: https://docs.rs/image
- `oxipng` library API: https://docs.rs/oxipng
- `mozjpeg` wrapper caveat and encoder capability: https://docs.rs/mozjpeg
- `ravif` AVIF encoder docs: https://docs.rs/ravif

---

## Implementation Units

### U1. Project scaffold and Tauri shell

- **Goal:** Create the greenfield React, Vite, TypeScript, Tauri v2, and Rust workspace so frontend and backend build from the same repo.
- **Requirements:** R1, R5, R14.
- **Dependencies:** None.
- **Files:** `package.json`, `index.html`, `tsconfig.json`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/styles.css`, `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/src/main.rs`, `src-tauri/src/lib.rs`.
- **Approach:** Use `bun` scripts for frontend tasks and Tauri CLI integration; keep Tauri capabilities minimal, enabling core app behavior and dialog access while Rust commands own filesystem writes.
- **Patterns to follow:** Tauri v2 generated project layout, but with a Rust module tree matching the user's proposed `core/` and `codecs/` split.
- **Test scenarios:** `Test expectation: none -- this unit is scaffolding; build and typecheck gates in the Verification Contract prove the shell is wired.`
- **Verification:** The frontend can be built as static assets and the Rust crate can be checked without starting a dev server.

### U2. Shared request/result types and scanner

- **Goal:** Implement the backend model and scanner that turns files/folders into normalized image items.
- **Requirements:** R1, R2, R3, R19, R22.
- **Dependencies:** U1.
- **Files:** `src-tauri/src/core/mod.rs`, `src-tauri/src/core/types.rs`, `src-tauri/src/core/scanner.rs`, `src-tauri/src/error.rs`, `src-tauri/src/commands.rs`, `src/lib/types.ts`, `src/lib/tauri.ts`.
- **Approach:** Define serde-compatible request/result structs for scan, compression options, item metadata, progress, and report. Use `walkdir` for recursive folder scanning, extension plus decoder probing for supported formats, canonicalized path handling in Rust, and path strings only across the Tauri boundary.
- **Execution note:** Start with Rust tests using temporary directories and generated images so scan behavior is characterized before compression depends on it.
- **Patterns to follow:** The request/result structure from the attached document, extended with scan metadata and aggregate report fields.
- **Test scenarios:** Scan a single generated PNG and return dimensions, bytes, and format; scan nested folders and preserve relative path context; ignore unsupported extensions without failing the scan; return a per-item error for unreadable or invalid image-like files; reject or normalize path traversal-like output calculations before compression uses them.
- **Verification:** Rust tests prove scanner behavior for files, folders, unsupported files, and invalid image data.

### U3. Compression pipeline, presets, codecs, and safe writes

- **Goal:** Implement the core per-image and batch compression engine.
- **Requirements:** R4, R5, R6, R7, R8, R9, R10, R11, R12, R13, R16, R17, R18, R19, R20, R21, R22, AE2, AE3, AE4, AE5.
- **Dependencies:** U2.
- **Files:** `src-tauri/src/core/pipeline.rs`, `src-tauri/src/core/presets.rs`, `src-tauri/src/core/metrics.rs`, `src-tauri/src/core/job_queue.rs`, `src-tauri/src/codecs/mod.rs`, `src-tauri/src/codecs/jpeg.rs`, `src-tauri/src/codecs/png.rs`, `src-tauri/src/codecs/webp.rs`, `src-tauri/src/codecs/avif.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/error.rs`.
- **Approach:** Run CPU-bound work through blocking Rust execution and a bounded rayon pool. Decode one image per worker, apply crop then resize, encode through a codec adapter, write to a temp file under the output root, compare byte size, and move to the final path only when safe. Generate `report.json` after the batch from the same result list returned to the UI.
- **Execution note:** Keep codec failures item-scoped so one unsupported AVIF/WebP encode path does not abort the entire batch.
- **Technical design:** Directional codec dispatch: detect input format, resolve target format from preset/output option, ask the adapter whether that target/mode is available, encode with preset quality or lossless mode when available, then normalize result status to `success`, `skipped_larger`, `skipped_unsupported`, or `failed`.
- **Patterns to follow:** Safety rules from the attached pipeline pseudocode; `oxipng` optimization APIs for PNG; `image` imageops for crop/resize.
- **Test scenarios:** Compress a generated JPEG under `recommended` and produce an output path plus saved metrics; optimize a generated PNG and write through temp/final paths; skip larger output when `allow_larger` is false; apply crop before resize and report final dimensions; preserve directory structure for nested inputs; write `report.json` with aggregate totals; continue batch when one input fails; return `skipped_unsupported` for an unavailable target encoder; reject final paths that would overwrite originals when overwrite is false.
- **Verification:** Rust tests cover happy path, larger-output skip, invalid input failure, report aggregation, and transform ordering.

### U4. Tauri command/event bridge and preview assets

- **Goal:** Expose scanner, compressor, report loading, and preview paths to React through typed Tauri APIs.
- **Requirements:** R1, R5, R13, R14, R15, R16, R18, R22, AE1, AE2.
- **Dependencies:** U2, U3.
- **Files:** `src-tauri/src/commands.rs`, `src-tauri/src/lib.rs`, `src/lib/tauri.ts`, `src/lib/types.ts`.
- **Approach:** Register commands for `scan_paths`, `compress_images`, `preview_asset`, and `load_report`. Emit `compress-progress` events from Rust after each item finishes; return the final report from `compress_images` so UI state can reconcile progress with durable results. Keep command capabilities narrow and avoid adding shell/sidecar permissions in MVP.
- **Patterns to follow:** Tauri v2 command naming and event emission docs.
- **Test scenarios:** TypeScript wrapper maps command payloads to frontend types; Rust command returns errors as strings with stable status values; progress event payload matches final per-file result shape.
- **Verification:** TypeScript unit tests validate wrapper normalization, and Rust tests validate command-level serialization for core response structs.

### U5. React MVP interface

- **Goal:** Build the usable app surface: drop zone, image table, compression controls, progress, summary, and preview.
- **Requirements:** R1, R3, R4, R5, R6, R7, R8, R14, R15, R18, AE1, AE2.
- **Dependencies:** U1, U2, U4.
- **Files:** `src/App.tsx`, `src/styles.css`, `src/components/DropZone.tsx`, `src/components/ImageList.tsx`, `src/components/CompressPanel.tsx`, `src/components/ProgressBar.tsx`, `src/components/ComparePreview.tsx`, `src/lib/report.ts`, `src/lib/types.ts`.
- **Approach:** Use dense desktop-tool layout: left image list, right compression/edit options, bottom progress/summary, and a preview area for selected item. The UI should show real states for empty, scanning, ready, processing, success, skipped, and failed.
- **Execution note:** Do not add marketing/landing content; the first screen is the actual tool.
- **Patterns to follow:** Domain-specific frontend guidance for operational tools: compact controls, predictable navigation, restrained styling, and no nested decorative cards.
- **Test scenarios:** Dropping paths calls scan wrapper and populates rows; preset/output/resize/crop controls update the compression request; progress events update only the matching row; failed and unsupported items remain visible with error/reason text; aggregate summary computes saved bytes and percent from report results.
- **Verification:** Frontend tests cover state reducers/helpers, and the production build passes type checking.

### U6. Reporting, documentation, and quality gates

- **Goal:** Make the MVP explainable and verifiable through report schema helpers, README usage notes, and project scripts.
- **Requirements:** R14, R16, R17, R18, R21, R22.
- **Dependencies:** U3, U5.
- **Files:** `README.md`, `src/lib/report.ts`, `src-tauri/src/core/metrics.rs`, `package.json`, `src-tauri/Cargo.toml`.
- **Approach:** Document supported formats, output safety rules, local-only processing, current encoder limitations, and verification commands. Keep report helpers shared by UI summary and tests so aggregate math is not duplicated.
- **Patterns to follow:** Keep first-version limitations visible: advanced perceptual quality metrics, libvips, sidecars, and visual crop handles are not part of MVP.
- **Test scenarios:** Aggregate helper handles empty reports; aggregate helper computes saved percent without division by zero; README documents default output safety and report location.
- **Verification:** README matches implemented commands/options, and all verification gates pass locally.

---

## Verification Contract

| Gate | Applies To | Done Signal |
|---|---|---|
| `bun install` | Frontend dependencies | Lockfile and dependencies resolve with Bun. |
| `bun test` | Frontend helpers and state logic | TypeScript unit tests pass. |
| `bun run build` | React/Vite production build | Static frontend build succeeds. |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` | Rust formatting | No Rust formatting drift. |
| `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings` | Rust quality | Rust code passes clippy without warnings. |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Rust scanner, pipeline, codecs, metrics | Rust tests pass. |
| `cargo check --manifest-path src-tauri/Cargo.toml` | Tauri backend compile | Tauri backend typechecks. |

No local dev server, localhost browser, or viewport verification is required by this plan. The user's instructions explicitly reserve browser/mobile-width checks for visual testing requests or browser-only bugs, and this work can be verified through build/tests.

---

## Definition of Done

- The app can scan supported files/folders and display rows with dimensions, size, format, and status.
- The app can batch-compress generated and real local test images through Rust commands without freezing the UI state model.
- Compression uses safe output semantics: no default overwrite, temp output before final move, skip larger outputs by default, and failure leaves originals intact.
- Basic resize, numeric crop, metadata strip flag, preset selection, output format selection, and preview comparison are wired through frontend and backend.
- `report.json` is written after a batch and the UI summary uses the same aggregate semantics.
- Verification Contract gates pass or any blocked gate is reported with the exact blocker.
- Experimental or abandoned implementation paths are removed from the diff before shipping.
