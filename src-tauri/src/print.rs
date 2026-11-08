//! PDF export goes through the system print panel. Tauri's print() never names
//! the print job, so the Save as PDF dialog always suggested "Margin.pdf"; on
//! macOS the job is created here so it carries the document's name.

#[cfg(any(desktop, target_os = "ios"))]
use crate::i18n::trf;

#[tauri::command]
pub fn print_page(window: tauri::WebviewWindow, title: Option<String>) -> Result<(), String> {
    crate::lock::refuse_if_locked()?;
    #[cfg(target_os = "macos")]
    {
        print_named(&window, title.unwrap_or_default())
    }
    #[cfg(all(desktop, not(target_os = "macos")))]
    {
        let _ = title;
        window.print().map_err(|e| trf("Can’t open the print panel: {error}", &[("error", &e.to_string())]))
    }
    #[cfg(target_os = "ios")]
    {
        print_ios(&window, title.unwrap_or_default())
    }
    #[cfg(all(mobile, not(target_os = "ios")))]
    {
        let _ = (window, title);
        Err(crate::i18n::tr("Printing isn’t available on this device yet."))
    }
}

/// iPhone and iPad: the system print sheet for the page, laid out by its print
/// stylesheet like on the Mac. Its preview also saves or shares a PDF.
#[cfg(target_os = "ios")]
fn print_ios(window: &tauri::WebviewWindow, title: String) -> Result<(), String> {
    use objc2::MainThreadMarker;
    use objc2_foundation::{NSPoint, NSRect, NSSize, NSString};
    use objc2_ui_kit::{UIPrintInfo, UIPrintInfoOutputType, UIPrintInteractionController, UIView, UIViewController};

    window
        .with_webview(move |webview| {
            let Some(mtm) = MainThreadMarker::new() else { return };
            // SAFETY: on iOS Tauri hands out the live WKWebView (a UIView) and its
            // UIViewController, and with_webview runs this on the main thread.
            let (view, host): (&UIView, &UIViewController) = unsafe {
                (&*(webview.inner() as *const UIView), &*(webview.view_controller() as *const UIViewController))
            };
            let controller = UIPrintInteractionController::sharedPrintController(mtm);
            let info = UIPrintInfo::printInfo(mtm);
            info.setOutputType(UIPrintInfoOutputType::General);
            info.setJobName(&NSString::from_str(if title.trim().is_empty() { "Margin" } else { title.trim() }));
            controller.setPrintInfo(Some(&info));
            controller.setPrintFormatter(Some(&view.viewPrintFormatter()));
            let anchor = host.view().map(|v| v.bounds()).unwrap_or(NSRect::new(NSPoint::new(0.0, 0.0), NSSize::new(1.0, 1.0)));
            let rect = NSRect::new(NSPoint::new(anchor.size.width / 2.0, 60.0), NSSize::new(1.0, 1.0));
            if let Some(host_view) = host.view() {
                // SAFETY: a null completion handler is allowed (UIKit checks for nil).
                unsafe { controller.presentFromRect_inView_animated_completionHandler(rect, &host_view, true, std::ptr::null_mut()) };
            }
        })
        .map_err(|e| trf("Can’t open the print panel: {error}", &[("error", &e.to_string())]))
}

#[cfg(target_os = "macos")]
fn print_named(window: &tauri::WebviewWindow, title: String) -> Result<(), String> {
    use objc2_app_kit::NSPrintInfo;
    use objc2_foundation::NSString;
    use objc2_web_kit::WKWebView;

    window
        .with_webview(move |webview| {
            // Safety: on macOS the platform webview is a live WKWebView, and this
            // closure runs on the main thread, as AppKit requires.
            unsafe {
                let view: &WKWebView = &*(webview.inner() as *const WKWebView);
                let info = NSPrintInfo::sharedPrintInfo();
                // The page's @page rule sets the margins, as with Tauri's own print().
                info.setTopMargin(0.0);
                info.setRightMargin(0.0);
                info.setBottomMargin(0.0);
                info.setLeftMargin(0.0);
                let operation = view.printOperationWithPrintInfo(&info);
                if !title.trim().is_empty() {
                    operation.setJobTitle(Some(&NSString::from_str(title.trim())));
                }
                operation.setCanSpawnSeparateThread(true);
                if let Some(ns_window) = view.window() {
                    operation.runOperationModalForWindow_delegate_didRunSelector_contextInfo(
                        &ns_window,
                        None,
                        None,
                        std::ptr::null_mut(),
                    );
                }
            }
        })
        .map_err(|e| trf("Can’t open the print panel: {error}", &[("error", &e.to_string())]))
}

/// Size of the paper the print panel will use, in points (1/72 inch): the
/// user's default (A4 or US Letter by region). PDF export lays out its pages
/// to this size so a header and page numbers land on every sheet.
#[derive(Debug, Clone, Copy, PartialEq, serde::Serialize)]
pub struct PaperSize {
    pub width: f64,
    pub height: f64,
}

/// A4 in points, used when the paper size can't be read.
const A4: PaperSize = PaperSize { width: 595.0, height: 842.0 };

/// Sanity limits: anything outside these is not a real sheet of paper.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn plausible(size: PaperSize) -> PaperSize {
    let ok = |v: f64| v.is_finite() && (144.0..=2_000.0).contains(&v);
    if ok(size.width) && ok(size.height) { size } else { A4 }
}

#[tauri::command]
pub async fn print_paper(app: tauri::AppHandle) -> Result<PaperSize, String> {
    #[cfg(target_os = "macos")]
    {
        let (tx, rx) = std::sync::mpsc::channel();
        app.run_on_main_thread(move || {
            let info = objc2_app_kit::NSPrintInfo::sharedPrintInfo();
            let size = info.paperSize();
            let _ = tx.send(PaperSize { width: size.width, height: size.height });
        })
        .map_err(|e| e.to_string())?;
        let size = rx.recv_timeout(std::time::Duration::from_secs(2)).unwrap_or(A4);
        Ok(plausible(size))
    }
    #[cfg(target_os = "ios")]
    {
        // No default printer to ask on iOS: the region's paper, as the print sheet chooses it.
        let _ = app;
        let metric = objc2_foundation::NSLocale::currentLocale().usesMetricSystem();
        Ok(paper_for_region(metric))
    }
    #[cfg(not(any(target_os = "macos", target_os = "ios")))]
    {
        let _ = app;
        Ok(A4)
    }
}

/// US Letter, in points: the paper of regions that don't use the metric system.
const LETTER: PaperSize = PaperSize { width: 612.0, height: 792.0 };

/// A4 where the region is metric, US Letter where it isn't (the US, Canada…).
#[cfg_attr(not(target_os = "ios"), allow(dead_code))]
fn paper_for_region(metric: bool) -> PaperSize {
    if metric { A4 } else { LETTER }
}

#[cfg(test)]
mod tests {
    #[test]
    fn region_paper_is_a4_or_us_letter() {
        assert_eq!(super::paper_for_region(true), super::A4);
        assert_eq!(super::paper_for_region(false), super::LETTER);
    }

    use super::*;

    #[test]
    fn implausible_paper_falls_back_to_a4() {
        assert_eq!(plausible(PaperSize { width: 612.0, height: 792.0 }), PaperSize { width: 612.0, height: 792.0 });
        assert_eq!(plausible(PaperSize { width: 0.0, height: 792.0 }), A4);
        assert_eq!(plausible(PaperSize { width: f64::NAN, height: 792.0 }), A4);
        assert_eq!(plausible(PaperSize { width: 612.0, height: 1e9 }), A4);
    }
}
