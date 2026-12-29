use std::alloc::{alloc, dealloc, Layout};
use std::ptr;

const EARTH_RADIUS_KM: f64 = 6371.0;

fn js_max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a < b {
        b
    } else {
        a
    }
}

fn js_min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else if a > b {
        b
    } else {
        a
    }
}

fn lat_error(lat: f64) -> bool {
    !lat.is_finite() || !(-90.0..=90.0).contains(&lat)
}

fn lng_error(lng: f64) -> bool {
    !lng.is_finite() || !(-180.0..=180.0).contains(&lng)
}

#[no_mangle]
pub extern "C" fn alloc_f64(len: usize) -> *mut f64 {
    if len == 0 {
        return ptr::null_mut();
    }
    let Ok(layout) = Layout::array::<f64>(len) else {
        return ptr::null_mut();
    };
    unsafe { alloc(layout).cast::<f64>() }
}

/// Frees a buffer previously returned by `alloc_f64` with the same `len`.
///
/// # Safety
///
/// `ptr` must be null or a pointer returned by `alloc_f64(len)` that has not
/// already been freed.
#[no_mangle]
pub unsafe extern "C" fn dealloc_f64(ptr: *mut f64, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    if let Ok(layout) = Layout::array::<f64>(len) {
        unsafe { dealloc(ptr.cast::<u8>(), layout) };
    }
}

#[no_mangle]
pub extern "C" fn geo_point_error(lat: f64, lng: f64) -> i32 {
    if lat_error(lat) {
        1
    } else if lng_error(lng) {
        2
    } else {
        0
    }
}

/// Writes `[min_lat, max_lat, min_lng, max_lng, center_lat, center_lng]` into
/// `out`, returning `1` on success or `0` for empty or invalid input.
///
/// # Safety
///
/// When `len` is nonzero, `lats` and `lngs` must point to `len` readable,
/// properly aligned `f64` values, and `out` must point to six writable,
/// properly aligned `f64` values. If `len` is zero or any pointer is null, no
/// memory is read or written.
#[no_mangle]
pub unsafe extern "C" fn geo_bounds(
    lats: *const f64,
    lngs: *const f64,
    len: usize,
    out: *mut f64,
) -> i32 {
    if len == 0 || lats.is_null() || lngs.is_null() || out.is_null() {
        return 0;
    }
    let lats = unsafe { std::slice::from_raw_parts(lats, len) };
    let lngs = unsafe { std::slice::from_raw_parts(lngs, len) };
    let mut min_lat = f64::INFINITY;
    let mut max_lat = f64::NEG_INFINITY;
    let mut min_lng = f64::INFINITY;
    let mut max_lng = f64::NEG_INFINITY;
    for (&lat, &lng) in lats.iter().zip(lngs) {
        if lat_error(lat) || lng_error(lng) {
            return 0;
        }
        min_lat = js_min(min_lat, lat);
        max_lat = js_max(max_lat, lat);
        min_lng = js_min(min_lng, lng);
        max_lng = js_max(max_lng, lng);
    }
    let values = [
        min_lat,
        max_lat,
        min_lng,
        max_lng,
        (min_lat + max_lat) / 2.0,
        (min_lng + max_lng) / 2.0,
    ];
    unsafe { ptr::copy_nonoverlapping(values.as_ptr(), out, values.len()) };
    1
}

#[no_mangle]
pub extern "C" fn geo_haversine_km(lat1: f64, lng1: f64, lat2: f64, lng2: f64) -> f64 {
    if lat_error(lat1) || lng_error(lng1) || lat_error(lat2) || lng_error(lng2) {
        return f64::NAN;
    }
    let d_lat = (lat2 - lat1) * std::f64::consts::PI / 180.0;
    let d_lng = (lng2 - lng1) * std::f64::consts::PI / 180.0;
    let s = (d_lat / 2.0).sin().powi(2)
        + (lat1 * std::f64::consts::PI / 180.0).cos()
            * (lat2 * std::f64::consts::PI / 180.0).cos()
            * (d_lng / 2.0).sin().powi(2);
    2.0 * EARTH_RADIUS_KM * s.sqrt().asin()
}

#[no_mangle]
pub extern "C" fn geo_fit_zoom(
    min_lat: f64,
    max_lat: f64,
    min_lng: f64,
    max_lng: f64,
    width: f64,
    height: f64,
    max_zoom: f64,
    padding: f64,
) -> f64 {
    let span_lat = js_max(max_lat - min_lat, 1e-9);
    let span_lng = js_max(max_lng - min_lng, 1e-9);
    let w = js_max(width - padding * 2.0, 1.0);
    let h = js_max(height - padding * 2.0, 1.0);
    let zx = ((w * 360.0) / (256.0 * span_lng)).log2();
    let zy = ((h * 360.0) / (256.0 * span_lat)).log2();
    js_min(max_zoom, js_max(0.0, js_min(zx, zy).floor()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ptr;

    fn assert_close(actual: f64, expected: f64, tolerance: f64) {
        assert!(
            (actual - expected).abs() <= tolerance,
            "expected {actual} to be within {tolerance} of {expected}"
        );
    }

    #[test]
    fn point_error_classifies_invalid_coordinates() {
        assert_eq!(geo_point_error(-90.0, -180.0), 0);
        assert_eq!(geo_point_error(90.0, 180.0), 0);
        assert_eq!(geo_point_error(91.0, 0.0), 1);
        assert_eq!(geo_point_error(-91.0, 0.0), 1);
        assert_eq!(geo_point_error(f64::NAN, 0.0), 1);
        assert_eq!(geo_point_error(f64::INFINITY, 0.0), 1);
        assert_eq!(geo_point_error(0.0, 181.0), 2);
        assert_eq!(geo_point_error(0.0, -181.0), 2);
        assert_eq!(geo_point_error(0.0, f64::NAN), 2);
        assert_eq!(geo_point_error(0.0, f64::NEG_INFINITY), 2);
        assert_eq!(geo_point_error(f64::NAN, f64::INFINITY), 1);
    }

    #[test]
    fn bounds_compute_extents_and_center() {
        let lats = [10.0, -5.0, 10.0];
        let lngs = [-20.0, 30.0, 0.0];
        let mut out = [0.0; 6];
        let result =
            unsafe { geo_bounds(lats.as_ptr(), lngs.as_ptr(), lats.len(), out.as_mut_ptr()) };
        assert_eq!(result, 1);
        assert_eq!(out, [-5.0, 10.0, -20.0, 30.0, 2.5, 5.0]);

        let mut single = [0.0; 6];
        let result =
            unsafe { geo_bounds([12.5].as_ptr(), [-45.25].as_ptr(), 1, single.as_mut_ptr()) };
        assert_eq!(result, 1);
        assert_eq!(single, [12.5, 12.5, -45.25, -45.25, 12.5, -45.25]);

        let mut world = [0.0; 6];
        let result = unsafe {
            geo_bounds(
                [-90.0, 90.0].as_ptr(),
                [-180.0, 180.0].as_ptr(),
                2,
                world.as_mut_ptr(),
            )
        };
        assert_eq!(result, 1);
        assert_eq!(world, [-90.0, 90.0, -180.0, 180.0, 0.0, 0.0]);

        let mut antimeridian = [0.0; 6];
        let result = unsafe {
            geo_bounds(
                [0.0, 0.0].as_ptr(),
                [170.0, -170.0].as_ptr(),
                2,
                antimeridian.as_mut_ptr(),
            )
        };
        assert_eq!(result, 1);
        assert_eq!(antimeridian, [0.0, 0.0, -170.0, 170.0, 0.0, 0.0]);
    }

    #[test]
    fn bounds_reject_empty_null_and_invalid_inputs() {
        let mut out = [0.0; 6];
        let valid_lats = [0.0];
        let valid_lngs = [0.0];
        unsafe {
            assert_eq!(
                geo_bounds(
                    valid_lats.as_ptr(),
                    valid_lngs.as_ptr(),
                    0,
                    out.as_mut_ptr()
                ),
                0
            );
            assert_eq!(
                geo_bounds(ptr::null(), valid_lngs.as_ptr(), 1, out.as_mut_ptr()),
                0
            );
            assert_eq!(
                geo_bounds(valid_lats.as_ptr(), ptr::null(), 1, out.as_mut_ptr()),
                0
            );
            assert_eq!(
                geo_bounds(valid_lats.as_ptr(), valid_lngs.as_ptr(), 1, ptr::null_mut()),
                0
            );
        }

        let invalid_lats = [0.0, 91.0];
        let valid_lngs = [0.0, 0.0];
        assert_eq!(
            unsafe {
                geo_bounds(
                    invalid_lats.as_ptr(),
                    valid_lngs.as_ptr(),
                    2,
                    out.as_mut_ptr(),
                )
            },
            0
        );

        let valid_lats = [0.0, 0.0];
        let invalid_lngs = [0.0, -181.0];
        assert_eq!(
            unsafe {
                geo_bounds(
                    valid_lats.as_ptr(),
                    invalid_lngs.as_ptr(),
                    2,
                    out.as_mut_ptr(),
                )
            },
            0
        );
    }

    #[test]
    fn haversine_km_matches_golden_distances() {
        assert_eq!(geo_haversine_km(0.0, 0.0, 0.0, 0.0), 0.0);
        assert_close(
            geo_haversine_km(0.0, 0.0, 1.0, 0.0),
            111.19492664455873,
            1e-9,
        );
        assert_close(
            geo_haversine_km(0.0, 0.0, 0.0, 1.0),
            111.19492664455873,
            1e-9,
        );
        assert_close(
            geo_haversine_km(51.5074, -0.1278, 40.7128, -74.006),
            5570.222179737958,
            1e-9,
        );
        assert_close(
            geo_haversine_km(0.0, 179.0, 0.0, -179.0),
            222.38985328911653,
            1e-9,
        );
        assert_close(
            geo_haversine_km(90.0, 0.0, -90.0, 0.0),
            20015.086796020572,
            1e-9,
        );

        assert!(geo_haversine_km(91.0, 0.0, 0.0, 0.0).is_nan());
        assert!(geo_haversine_km(0.0, 0.0, 0.0, 181.0).is_nan());
    }

    #[test]
    fn fit_zoom_matches_golden_levels_and_clamps() {
        assert_eq!(
            geo_fit_zoom(0.0, 10.0, 0.0, 20.0, 800.0, 600.0, 18.0, 24.0),
            5.0
        );
        assert_eq!(geo_fit_zoom(0.0, 10.0, 0.0, 20.0, 0.0, 0.0, 18.0, 0.0), 0.0);
        assert_eq!(
            geo_fit_zoom(0.0, 0.0, 0.0, 0.0, 800.0, 600.0, 18.0, 24.0),
            18.0
        );
        assert_eq!(
            geo_fit_zoom(0.0, 1e-12, 0.0, 1e-12, 800.0, 600.0, 12.0, 24.0),
            12.0
        );
        assert_eq!(
            geo_fit_zoom(-90.0, 90.0, -180.0, 180.0, 800.0, 600.0, 18.0, 24.0),
            1.0
        );
        assert!(geo_fit_zoom(0.0, 10.0, 0.0, 20.0, f64::NAN, 600.0, 18.0, 24.0).is_nan());
        assert!(geo_fit_zoom(0.0, 10.0, 0.0, 20.0, 800.0, 600.0, f64::NAN, 24.0).is_nan());
    }

    #[test]
    fn allocator_handles_zero_length_and_round_trip() {
        assert!(alloc_f64(0).is_null());
        let ptr = alloc_f64(3);
        assert!(!ptr.is_null());
        unsafe {
            for i in 0..3 {
                *ptr.add(i) = i as f64;
            }
            for i in 0..3 {
                assert_eq!(*ptr.add(i), i as f64);
            }
            dealloc_f64(ptr, 0);
            dealloc_f64(ptr, 3);
            dealloc_f64(ptr::null_mut(), 2);
        }
    }
}
