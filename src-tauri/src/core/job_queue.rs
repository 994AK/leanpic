const LARGE_IMAGE_PIXELS: u64 = 32_000_000;
const HUGE_IMAGE_PIXELS: u64 = 80_000_000;
const MAX_NORMAL_THREADS: usize = 6;

pub fn default_concurrency(file_count: usize, max_image_pixels: u64) -> usize {
    let cpus = std::thread::available_parallelism()
        .map(usize::from)
        .unwrap_or(2)
        .max(1);
    concurrency_for(cpus, file_count, max_image_pixels)
}

fn concurrency_for(cpus: usize, file_count: usize, max_image_pixels: u64) -> usize {
    let base = cpus.saturating_sub(1).max(1);
    let file_limit = file_count.max(1);

    if file_count <= 1 {
        1
    } else if max_image_pixels > HUGE_IMAGE_PIXELS {
        1
    } else if max_image_pixels > LARGE_IMAGE_PIXELS {
        base.min(file_limit).min(2)
    } else {
        base.min(file_limit).min(MAX_NORMAL_THREADS)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_single_file_work_on_one_thread() {
        assert_eq!(concurrency_for(8, 1, 2_000_000), 1);
    }

    #[test]
    fn uses_more_threads_for_batches_of_normal_images() {
        assert_eq!(concurrency_for(8, 20, 2_000_000), 6);
        assert_eq!(concurrency_for(4, 20, 2_000_000), 3);
        assert_eq!(concurrency_for(8, 3, 2_000_000), 3);
    }

    #[test]
    fn limits_concurrency_by_single_image_size_not_batch_total() {
        assert_eq!(concurrency_for(8, 20, 81_000_000), 1);
        assert_eq!(concurrency_for(8, 20, 33_000_000), 2);
        assert_eq!(concurrency_for(8, 20, 4_000_000), 6);
    }
}
