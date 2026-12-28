use std::slice;

#[repr(C)]
#[derive(Default)]
struct Text {
    data: *const u8,
    size: usize,
}

#[repr(C)]
struct Point {
    x: f64,
    y: i64,
}

type Document = std::ffi::c_void;

unsafe extern "C" {
    fn paper_parse(data: *const u8, size: usize, doc: *mut *mut Document, error: *mut Text) -> i32;
    fn paper_count(doc: *const Document, n: *mut u32) -> i32;
    fn paper_line(doc: *const Document, n: u32, out: *mut Text, error: *mut Text) -> i32;
    fn paper_drop_document(doc: *mut *mut Document);
    fn paper_drop(owned: *mut Text);
    fn labels_mirrored(point: Point, out: *mut Point) -> i32;
    fn labels_label(data: *const u8, size: usize, out: *mut Text, error: *mut Text) -> i32;
    fn labels_drop(owned: *mut Text);
}

fn main() {
    let mut point = Point { x: 0., y: 0 };
    let mut out = Text::default();
    let mut error = Text::default();
    let input = "青い鷺".as_bytes();
    unsafe {
        let p = Point { x: 0.5, y: i64::MIN };
        assert_eq!(labels_mirrored(p, &mut point), 0);
        assert_eq!((point.x, point.y), (0.75, i64::MIN));
        assert_eq!(labels_label(input.as_ptr(), input.len(), &mut out, &mut error), 0);
        assert_eq!(slice::from_raw_parts(out.data, out.size), "#青い鷺".as_bytes());
        assert_eq!(error.size, 0);
        labels_drop(&mut out);
        assert!(out.data.is_null());
    }
    let mut doc = std::ptr::null_mut();
    unsafe {
        assert_eq!(paper_parse(input.as_ptr(), input.len(), &mut doc, &mut error), 0);
        let mut n = 0;
        assert_eq!(paper_count(doc, &mut n), 0);
        assert_eq!(n, 1);
        assert_eq!(paper_line(doc, 0, &mut out, &mut error), 0);
        paper_drop_document(&mut doc);
        assert!(doc.is_null());
        assert_eq!(slice::from_raw_parts(out.data, out.size), input);
        paper_drop(&mut out);
    }
}
