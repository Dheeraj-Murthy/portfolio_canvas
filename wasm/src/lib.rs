//! Minimal C-ABI wrapper around cavalier_contours for the browser.
//!
//! JS writes `n` vertices as (x, y, bulge) triples into the buffer returned by
//! `input`, calls `offset`, then reads the result from `output`:
//! `[polyline_count, (vertex_count, x, y, bulge, ...)*]`.
use cavalier_contours::polyline::*;
use std::cell::RefCell;

thread_local! {
    static INPUT: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
    static OUTPUT: RefCell<Vec<f64>> = const { RefCell::new(Vec::new()) };
}

#[no_mangle]
pub extern "C" fn input(n: usize) -> *mut f64 {
    INPUT.with_borrow_mut(|b| {
        b.resize(n * 3, 0.0);
        b.as_mut_ptr()
    })
}

#[no_mangle]
pub extern "C" fn output() -> *const f64 {
    OUTPUT.with_borrow(|b| b.as_ptr())
}

/// Offsets the closed input polyline. Returns the output length in f64s.
#[no_mangle]
pub extern "C" fn offset(dist: f64) -> usize {
    let mut pline = Polyline::<f64>::new_closed();
    INPUT.with_borrow(|b| {
        for v in b.chunks_exact(3) {
            pline.add(v[0], v[1], v[2]);
        }
    });
    let result = pline.parallel_offset(dist);
    OUTPUT.with_borrow_mut(|out| {
        out.clear();
        out.push(result.len() as f64);
        for p in &result {
            out.push(p.vertex_count() as f64);
            for v in p.iter_vertexes() {
                out.extend([v.x, v.y, v.bulge]);
            }
        }
        out.len()
    })
}
