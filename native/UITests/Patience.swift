import Foundation
import XCTest

/// How long a UI test waits for something that should appear (or a file that should be saved).
/// An upper bound, not a delay: a full `native-check.sh --ui` runs right after two builds, and a
/// busy Simulator can take several seconds to launch or draw. Checks that something must *not*
/// happen keep their own short waits.
let patience: TimeInterval = 20


extension XCUIElement {
    /// Taps the editor until it has the keyboard focus. (Not "the keyboard is on screen": with
    /// the Simulator's hardware keyboard connected there's none, and typing still works.)
    @MainActor
    func focusForTyping(timeout: TimeInterval = patience) {
        tap()
        let focused = NSPredicate(format: "hasKeyboardFocus == true")
        let deadline = Date().addingTimeInterval(timeout)
        while !focused.evaluate(with: self) && Date() < deadline {
            usleep(300_000)
            if !focused.evaluate(with: self) { tap() }
        }
        XCTAssertTrue(focused.evaluate(with: self), "the editor has the keyboard focus")
    }
}

extension XCUIElement {
    /// Taps until `result` appears: on a busy Simulator a tap made while the screen is still
    /// settling can be lost. An upper bound on waiting, like `patience`.
    @MainActor
    func tap(until result: XCUIElement, timeout: TimeInterval = patience) {
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            if exists && isHittable { tap() }
            if result.waitForExistence(timeout: 4) { return }
        } while Date() < deadline
        XCTFail("\(result) never appeared after tapping \(self)")
    }
}
