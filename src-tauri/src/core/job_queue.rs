pub fn default_concurrency(total_pixels: u64) -> usize {
    let cpus = std::thread::available_parallelism()
        .map(usize::from)
        .unwrap_or(2)
        .max(1);

    let base = cpus.saturating_sub(1).max(1);
    if total_pixels > 80_000_000 {
        1
    } else if total_pixels > 32_000_000 {
        base.min(2)
    } else {
        base.min(4)
    }
}
