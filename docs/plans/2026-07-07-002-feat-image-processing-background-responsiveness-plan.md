---
title: "Image Processing Background Responsiveness - Plan"
date: "2026-07-07"
type: feat
topic: "image-processing-background-responsiveness"
artifact_contract: ce-unified-plan/v1
artifact_readiness: implementation-ready
product_contract_source: ce-brainstorm
execution: code
---

# Image Processing Background Responsiveness - Plan

## Goal Capsule

| Field | Value |
|---|---|
| Objective | Make long image processing batches feel non-blocking by keeping the workspace usable while the current batch runs. |
| Product authority | User reported multi-image waiting, slow PNG/format conversion, and inability to operate other UI while processing. |
| Execution profile | Standard feature increment; prefer frontend state and contract-preserving event handling before backend codec work. |
| Stop conditions | Stop if the UI must mutate a running batch to satisfy the requirements, or if reliable intra-file progress would require codec-specific rewrites. |
| Tail ownership | LFG continues through implementation, verification, review, local commits, and PR handling when a remote is configured. |

---

## Product Contract

Product Contract preservation: Product Contract unchanged from the confirmed brainstorm scope; planning only adds implementation strategy and verification.

### Summary

LeanPic should treat compression as background work from the user's perspective. The first phase keeps the current batch immutable after it starts, but the workspace remains navigable: users can expand/collapse panels, switch images, view previews, and inspect completed results while processing continues.

### Problem Frame

The current product already performs heavy work outside the main Tauri command path, but the user still experiences processing as a locked waiting state. Multi-image batches and PNG/WebP/AVIF conversions are especially painful because progress only becomes meaningful after an item finishes.

The immediate product problem is not only raw codec speed. It is that a long-running batch makes the app feel unavailable, and slow single-file conversion can look idle even when work is happening.

### Key Decisions

- **Light backgroundization before a full task center.** The first phase unlocks safe workspace interactions during a running batch instead of introducing pause/resume, multiple named jobs, or a queue manager.
- **Freeze the active batch.** Inputs and compression options for the running batch are fixed at start, so browsing the UI cannot accidentally change output behavior mid-run.
- **Prefer honest progress over fake precision.** Slow formats should show current activity, elapsed time, and item state even when exact intra-file percent is unavailable.
- **Keep concurrency automatic.** Users should not need to choose thread counts in this phase; the app owns scheduling and only exposes understandable batch status.

### Requirements

**Background processing**

- R1. Starting compression creates an active batch that continues while the workspace remains responsive.
- R2. The active batch uses the input list and options captured at start.
- R3. Changes the user makes during an active batch must not mutate that batch.
- R4. A running batch continues to produce per-item results and a final report even when the user switches selection or collapses panels.

**Unlocked workspace interactions**

- R5. During an active batch, users can scroll the image list, select any scanned image, view previews, and inspect finished item results.
- R6. During an active batch, users can expand or collapse compression options and other panels without stopping progress.
- R7. Controls that would mutate the active batch remain unavailable or clearly separated until the batch completes.
- R8. The UI keeps the current selection stable when progress updates arrive for other items.

**Processing feedback**

- R9. The processing surface shows completed count, total count, elapsed time, and the latest completed result.
- R10. The UI shows which item or items are currently processing when that information is available.
- R11. Slow format conversion must not appear idle; when exact progress is unknown, the UI shows a durable active state rather than an empty wait.
- R12. Each item has a visible lifecycle that distinguishes ready, queued or processing, success, skipped, and failed states.
- R13. Final report reconciliation must not erase per-item progress that was already shown during the run.

**Performance guardrails**

- R14. The first phase must not reduce existing automatic batch throughput.
- R15. The product should keep slow-format acceleration as a follow-up track, with user-visible success measured by shorter elapsed time or lower memory pressure rather than by UI responsiveness alone.

### Key Flows

- F1. **Start a background batch**
  - **Trigger:** User starts compression with one or more ready images.
  - **Steps:** The app captures the active input/options snapshot, enters processing state, keeps workspace navigation enabled, and updates item rows as results arrive.
  - **Outcome:** The batch finishes with visible per-item statuses and a report, without requiring the user to wait on a locked interface.

- F2. **Inspect while processing**
  - **Trigger:** User switches images, scrolls the list, opens preview, or expands/collapses options during a running batch.
  - **Steps:** The UI preserves the active batch, allows read-only navigation, and keeps progress updates flowing.
  - **Outcome:** The user can understand and inspect work without changing the running job.

```mermaid
flowchart TB
  Ready[Ready images] --> Start[Start compression]
  Start --> Active[Active batch snapshot]
  Active --> Browse[Workspace remains browsable]
  Active --> Progress[Per-item progress and results]
  Progress --> Done[Final report]
  Browse --> Done
```

### Acceptance Examples

- AE1. Given a batch is processing, when the user expands or collapses the options panel, then the panel changes state and processing continues.
- AE2. Given a PNG to AVIF conversion takes a long time, when no item has completed yet, then the UI still shows an active processing state with elapsed time.
- AE3. Given a batch is processing, when the user selects a different image, then the selection changes without altering the active batch.
- AE4. Given progress arrives for an unselected image, when the row updates, then the current selection and preview remain stable.
- AE5. Given one item fails while other items are still processing, when the failure arrives, then the row shows the error and the batch continues.

### Scope Boundaries

**In scope**

- Keeping safe workspace interactions usable during processing.
- Read-only inspection of images, previews, item statuses, and completed results during a running batch.
- Clearer active batch and item lifecycle feedback.

**Deferred for later**

- True task center behavior: multiple named jobs, pause, resume, cancel, retry, and persistent queue history.
- Adding new files directly into the currently running batch.
- Manual concurrency controls such as choosing 1, 2, 4, or automatic workers.
- Codec-level acceleration such as streaming encoder writes, external sidecars, libvips, or format-specific fast paths.
- Exact intra-file percent for codecs that do not expose reliable progress.

### Dependencies / Assumptions

- The backend remains the authority for actual processing results and final reports.
- Slow codec paths may not expose reliable intra-file progress in the current image stack.
- The current automatic concurrency model remains acceptable for the first phase.
- Planning may add event fields for active-item state if current progress payloads cannot express queued or processing rows.

### Sources / Research

- `README.md:40-46` documents current JPEG, PNG, WebP, and AVIF encoder limitations and possible future codec upgrades.
- `docs/plans/2026-07-07-001-feat-tauri-image-compressor-plan.md:72-74` already requires CPU-bound work outside the async command path and bounded concurrency for large images.
- `docs/residual-review-findings/feat-tauri-image-compressor-mvp.md:3-6` records the existing memory/performance risk from encoding into full buffers before writing.
- `src/App.tsx:148-172` shows compression as a long awaited batch with `isCompressing` cleared only after the final report.
- `src/App.tsx:218-232` and `src/components/CompressPanel.tsx:100-177` show workspace controls disabled while processing.
- `src-tauri/src/commands.rs:61-79` shows compression running through a blocking backend task with progress events.
- `src-tauri/src/core/pipeline.rs:50-68` shows progress emitted after each item result is produced.
- `src-tauri/src/core/job_queue.rs:1-25` shows the current automatic bounded concurrency rules.

---

## Planning Contract

### Summary

Implement the first phase primarily in the React state layer and component props. Preserve the existing backend compression command and completion progress event unless implementation proves a small status event is needed for honest active-item feedback.

### Key Technical Decisions

- KTD1. **Model an active batch snapshot in the frontend.** The running batch should be represented as captured input paths, captured options, start time, completed count, and results, so UI navigation cannot alter the work already submitted to Rust.
- KTD2. **Derive queued/processing display locally first.** Rows in the active batch that do not yet have a result can show an active or pending state from the frontend snapshot; exact current-worker attribution is optional in this phase.
- KTD3. **Keep mutating controls locked but unlock navigation controls.** Dropping new files, removing items, and editing compression parameters stay unavailable for the active batch, while panel toggles, row selection, scrolling, preview, and result inspection stay usable.
- KTD4. **Add elapsed-time feedback without pretending per-file percentages.** A timer sourced from the active batch start time satisfies slow-conversion feedback without fabricating codec progress.
- KTD5. **Preserve the backend completion contract.** The existing `compress-progress` completion event and final `CompressReport` should continue to reconcile UI state; only add backend event fields if local derivation cannot satisfy R10-R12.

### High-Level Technical Design

```mermaid
flowchart TB
  UserStart[User starts compression] --> Snapshot[Create active batch snapshot]
  Snapshot --> Backend[Submit immutable request to Rust]
  Snapshot --> UI[Workspace stays navigable]
  Backend --> Event[Completion progress events]
  UI --> Select[Select and preview any image]
  UI --> Status[Derive queued or processing row states]
  Event --> Results[Merge per-item results]
  Results --> Final[Final report reconciliation]
  Final --> Clear[Clear active batch]
```

### Assumptions

- Existing Tauri/Rust work already runs off the UI thread, so this plan does not need to move CPU work to a new execution engine.
- Existing frontend tests are unit-oriented; the implementation should add helper-level tests rather than introduce browser or viewport checks.
- Exact active worker information is nice to have but not required for the first phase if the UI clearly communicates that a batch is active.

### Risks & Dependencies

- **State drift risk:** A final report could overwrite progress shown during the run. Mitigation: merge final results into the same result map keyed by input path.
- **Scope creep risk:** Pause/cancel/queue controls are adjacent to this work. Mitigation: keep them deferred unless needed to meet the safe-navigation requirements.
- **Feedback honesty risk:** Slow codecs may expose no reliable progress. Mitigation: show elapsed time and active state, not fake percentages.

---

## Implementation Units

### U1. Active batch state model

- **Goal:** Introduce a frontend representation for the immutable batch currently running.
- **Requirements:** R1, R2, R3, R13, KTD1, KTD5.
- **Dependencies:** None.
- **Files:** `src/lib/types.ts`, `src/lib/item-state.ts`, `src/lib/item-state.test.ts`, `src/App.tsx`.
- **Approach:** Add an active-batch shape that stores the captured input paths, captured request or options summary, start time, completed count, and whether the final report has arrived. Keep this state separate from editable options so current-batch behavior cannot drift when controls change.
- **Patterns to follow:** Existing path-keyed result state in `src/App.tsx`; pure item-state helpers in `src/lib/item-state.ts`.
- **Test scenarios:** Creating an active batch from a set of ready items preserves selected path and captured input paths; merging progress for one path does not remove pending paths; final report reconciliation preserves all report results by input path.
- **Verification:** Unit tests prove snapshot creation and result reconciliation independent of React rendering.

### U2. Safe interaction unlocks in the workspace

- **Goal:** Keep navigation and inspection usable while blocking controls that would mutate the active batch.
- **Requirements:** R4, R5, R6, R7, R8, AE1, AE3, AE4, KTD3.
- **Dependencies:** U1.
- **Files:** `src/App.tsx`, `src/components/CompressPanel.tsx`, `src/components/ImageList.tsx`, `src/components/ComparePreview.tsx`, `src/lib/item-state.test.ts`.
- **Approach:** Split the current broad `isCompressing` disable flag into narrower capabilities such as can browse, can toggle options, can edit active batch inputs, and can start a new batch. Keep row selection, panel expansion, list scrolling, and preview loading enabled during processing; keep file addition, row removal, and option field edits locked for the running batch.
- **Patterns to follow:** Existing prop-driven component disabling in `CompressPanel` and `ImageList`; existing selected-path state in `App`.
- **Test scenarios:** Covers AE1. Toggling the options section while processing changes only the panel-open state; Covers AE3. selecting another item while processing updates selection; Covers AE4. progress for an unselected item leaves selected path unchanged; removing an item remains disabled while it belongs to the active batch.
- **Verification:** Extracted helper tests prove safe interactions are enabled while mutating actions remain blocked; add component tests only if implementation introduces an existing-compatible component test path.

### U3. Processing feedback and item lifecycle display

- **Goal:** Show a useful active state for long conversions before the first completed result arrives.
- **Requirements:** R9, R10, R11, R12, AE2, AE5, KTD2, KTD4.
- **Dependencies:** U1.
- **Files:** `src/App.tsx`, `src/components/CompressPanel.tsx`, `src/components/ImageList.tsx`, `src/components/ProgressBar.tsx`, `src/lib/types.ts`, `src/lib/report.ts`, `src/lib/report.test.ts`.
- **Approach:** Derive row status from image item state, active-batch membership, and result map. Show completed count, total, elapsed time, and latest completed item in the processing panel. Use an active label for pending paths in the running batch rather than waiting for a completed result before the UI changes.
- **Patterns to follow:** Existing `summarizeResults` helper and badge mapping in `ImageList`; existing progress panel in `CompressPanel`.
- **Test scenarios:** Covers AE2. an active batch with zero completed results renders a non-idle active state; Covers AE5. a failed result updates only that row while remaining active-batch rows stay pending; elapsed-time formatting handles sub-minute and multi-minute durations; completed count matches progress events and final report size.
- **Verification:** Unit tests cover derived lifecycle status and elapsed-time formatting; UI code uses the same helper outputs as the list and progress panel.

### U4. Backend event compatibility check

- **Goal:** Keep the existing backend progress contract working and extend it only if needed for the frontend lifecycle.
- **Requirements:** R4, R10, R13, KTD5.
- **Dependencies:** U1, U3.
- **Files:** `src/lib/tauri.ts`, `src/lib/tauri.test.ts`, `src-tauri/src/core/types.rs`, `src-tauri/src/core/pipeline.rs`, `src-tauri/src/commands.rs`.
- **Approach:** First confirm the existing completion event is enough for active-batch derivation. If the frontend cannot satisfy current-processing feedback honestly, add a small status event that reports active item path and count without changing the final report contract.
- **Execution note:** Prefer no backend change if U1-U3 can satisfy the requirements; if a backend event is added, cover both TypeScript listener behavior and Rust serialization.
- **Patterns to follow:** Existing `listenProgress` wrapper in `src/lib/tauri.ts`; existing progress emission in `src-tauri/src/commands.rs`.
- **Test scenarios:** Existing completion progress test still passes; if a status event is added, the wrapper passes status payloads to a callback; Rust progress payload serialization remains camelCase and report-compatible.
- **Verification:** TypeScript tests prove wrapper behavior; Rust tests are required only when backend structs or event emission change.

### U5. Documentation and verification polish

- **Goal:** Make the shipped behavior discoverable and ensure the focused test gates cover the change.
- **Requirements:** R14, R15.
- **Dependencies:** U1, U2, U3, U4.
- **Files:** `README.md`, `src/lib/item-state.test.ts`, `src/lib/report.test.ts`, `src/lib/tauri.test.ts`.
- **Approach:** Update documentation only if user-visible processing behavior changes enough to mention. Keep slow-format acceleration documented as a limitation, not as delivered work. Ensure frontend and backend verification remain green without starting a dev server or browser checks.
- **Test scenarios:** Documentation describes background usability without promising pause/cancel or codec acceleration; tests still prove existing compression progress and report aggregation behavior.
- **Verification:** All Verification Contract commands pass or any failure is explained with a concrete blocker.

---

## Verification Contract

| Command | Purpose | Required when |
|---|---|---|
| `bun test` | Frontend helper and Tauri wrapper unit tests | Always |
| `bun run build` | TypeScript and production bundle validation | Always |
| `cargo test --manifest-path src-tauri/Cargo.toml` | Rust pipeline and serialization tests | Required if Rust code changes; otherwise run as regression safety |
| `cargo fmt --manifest-path src-tauri/Cargo.toml -- --check` | Rust formatting | Required if Rust code changes |

No local dev server, localhost browser, or viewport verification is required for this plan unless implementation changes visual layout enough that text-only checks cannot validate the behavior.

---

## Definition of Done

- D1. Active batch processing no longer prevents safe workspace navigation: selecting images, scrolling, previewing, and expanding/collapsing panels works while compression continues.
- D2. Mutating actions that would change the running batch remain locked or clearly separated until the batch completes.
- D3. Slow conversions show an active state and elapsed time before any item completes.
- D4. Per-item progress and final report reconciliation keep selection and preview stable.
- D5. Existing automatic backend throughput is not intentionally reduced.
- D6. Deferred task-center and codec-acceleration work remains out of the implementation diff.
- D7. The Verification Contract commands pass, except for any documented environment blocker.
- D8. Abandoned exploratory code is removed before the work is considered complete.
