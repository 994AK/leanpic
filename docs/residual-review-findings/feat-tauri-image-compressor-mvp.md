## Residual Review Findings

- P2, src-tauri/src/core/pipeline.rs:93, Encoding buffers are held in memory before writing.
  - Defer result: no durable tracker sink is configured for this local-only repository.
  - Suggested fix: change codec adapters to encode into an `impl Write` or `NamedTempFile`, compare the temp file size for `allow_larger`, and avoid keeping each worker's full encoded output in a `Vec<u8>`.
  - Reason not applied in MVP pass: this changes the codec adapter contract across JPEG, PNG, WebP, and AVIF. The current bounded worker pool limits concurrency, while streaming encoder refactoring is better handled as a focused follow-up with format-specific tests.

Source review context:

- Branch: feat/tauri-image-compressor-mvp
- Base: initial local-only repository
- Review artifact path: /tmp/compound-engineering/ce-code-review/manual-local-review/
- Source finding: performance_reliability, "编码结果先完整进 Vec 再写盘，批量大图会把每个 worker 的输出缓冲叠加到内存"
