# Local Image Compressor

本地图片压缩/编辑器 MVP，使用 React + Tauri v2 前端壳，Rust 负责扫描、图片处理、压缩、进度和报告。

## 功能范围

- 拖拽或选择图片/文件夹
- 扫描 JPG、PNG、WebP、AVIF
- 批量压缩并显示逐项状态
- 支持 `lossless`、`recommended`、`extreme`、`web`、`social` preset
- 支持基础输出格式选择、最大宽高、数字 crop
- 默认不覆盖原图，输出到 `compressed` 或用户指定目录
- 批处理结束生成 `report.json`

## 本地与安全规则

- 图片不会上传到网络服务，也没有遥测。
- 前端只传路径和参数，图片读写在 Rust 侧执行。
- 默认不覆盖原图。
- 输出写入临时文件后再落到最终路径。
- 压缩结果变大时默认跳过，除非开启 `allow_larger`。

## 编码器限制

当前版本优先保证本地可编译和清晰降级：

- JPEG 使用 `image` crate 的 JPEG 编码器。
- PNG 使用 `image` 编码后再用 `oxipng` 优化。
- WebP 使用 `image` 当前支持的 lossless WebP 编码路径。
- AVIF 使用 `image`/`ravif` 编码路径，速度可能明显慢于 JPEG/PNG。
- `lossless` preset 只对当前可无损编码的目标生效；JPEG/AVIF 无损目标会以 `skipped_unsupported` 记录。
- `keep_metadata` 和 `keep_icc_profile` 是请求字段，但 MVP 中 metadata preservation 是 best-effort；默认重新编码会移除大部分 metadata。

MozJPEG、pngquant、cwebp、avifenc、libvips sidecar 分发，以及 SSIM/Butteraugli 质量检测留给后续版本。

## 常用命令

```bash
bun install
bun test
bun run build
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
```

不要仅因为 lint/build 通过就启动本地 dev server；视觉检查需要显式请求或浏览器专属 bug。
