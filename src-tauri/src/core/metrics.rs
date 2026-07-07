use super::types::{CompressResult, ReportTotals};

pub fn savings(input_bytes: u64, output_bytes: u64) -> (i64, f32) {
    let saved_bytes = input_bytes as i64 - output_bytes as i64;
    let saved_percent = if input_bytes > 0 {
        (saved_bytes as f32 / input_bytes as f32) * 100.0
    } else {
        0.0
    };
    (saved_bytes, saved_percent)
}

#[cfg(test)]
pub fn totals(results: &[CompressResult]) -> ReportTotals {
    let elapsed_ms = results.iter().map(|result| result.elapsed_ms).sum::<u128>();
    totals_with_elapsed(results, elapsed_ms)
}

pub fn totals_with_elapsed(results: &[CompressResult], elapsed_ms: u128) -> ReportTotals {
    let input_bytes = results.iter().map(|result| result.input_bytes).sum::<u64>();
    let output_bytes = results
        .iter()
        .map(|result| result.output_bytes)
        .sum::<u64>();
    let total_megapixels = results
        .iter()
        .map(|result| (result.width as f64 * result.height as f64) / 1_000_000.0)
        .sum::<f64>();
    let (saved_bytes, saved_percent) = savings(input_bytes, output_bytes);

    ReportTotals {
        processed_count: results.len(),
        success_count: results
            .iter()
            .filter(|result| result.status == "success")
            .count(),
        skipped_count: results
            .iter()
            .filter(|result| result.status.starts_with("skipped"))
            .count(),
        failed_count: results
            .iter()
            .filter(|result| result.status == "failed")
            .count(),
        input_bytes,
        output_bytes,
        saved_bytes,
        saved_percent,
        elapsed_ms,
        total_megapixels,
        megapixels_per_second: if elapsed_ms > 0 {
            total_megapixels / (elapsed_ms as f64 / 1000.0)
        } else {
            0.0
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn result(status: &str, input: u64, output: u64) -> CompressResult {
        CompressResult {
            input_path: "in".into(),
            output_path: Some("out".into()),
            relative_path: "in".into(),
            input_bytes: input,
            output_bytes: output,
            saved_bytes: input as i64 - output as i64,
            saved_percent: 0.0,
            width: 10,
            height: 10,
            output_width: 10,
            output_height: 10,
            input_format: "png".into(),
            output_format: "png".into(),
            elapsed_ms: 10,
            status: status.into(),
            error: None,
        }
    }

    #[test]
    fn computes_empty_totals() {
        let totals = totals(&[]);
        assert_eq!(totals.processed_count, 0);
        assert_eq!(totals.saved_percent, 0.0);
        assert_eq!(totals.megapixels_per_second, 0.0);
    }

    #[test]
    fn computes_status_counts() {
        let totals = totals(&[
            result("success", 1000, 500),
            result("skipped_larger", 1000, 1000),
            result("failed", 500, 500),
        ]);
        assert_eq!(totals.processed_count, 3);
        assert_eq!(totals.success_count, 1);
        assert_eq!(totals.skipped_count, 1);
        assert_eq!(totals.failed_count, 1);
        assert_eq!(totals.saved_bytes, 500);
    }

    #[test]
    fn computes_throughput_from_supplied_elapsed_time() {
        let totals = totals_with_elapsed(
            &[result("success", 1000, 500), result("success", 1000, 500)],
            100,
        );

        assert_eq!(totals.elapsed_ms, 100);
        assert_eq!(totals.total_megapixels, 0.0002);
        assert_eq!(totals.megapixels_per_second, 0.002);
    }
}
