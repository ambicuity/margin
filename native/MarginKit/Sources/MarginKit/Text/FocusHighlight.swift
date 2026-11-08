import Foundation

/// What focus mode keeps bright, following the caret. The editors dim `dimmed` with the Markdown
/// styling, as text attributes (never characters, so undo and the file are untouched) — UIKit's
/// text view doesn't draw TextKit 2 colour rendering attributes, so this one way serves both.
public final class FocusHighlight {
    public private(set) var unit: FocusUnit?
    /// The bright range; nil with focus on means everything dims (the caret is between paragraphs).
    public private(set) var focus: NSRange?
    public private(set) var length = 0

    public init() {}

    /// Follows the caret; true when what is bright changed (the editor then restyles).
    public func update(text: String, selection: NSRange, unit: FocusUnit?) -> Bool {
        let length = (text as NSString).length
        let focus = unit.flatMap { FocusRange.range($0, in: text, at: selection.location) }
        let changed = self.unit != unit || self.focus != focus || self.length != length
        self.unit = unit
        self.focus = focus
        self.length = length
        return changed
    }

    /// The ranges to dim: everything but the bright range (nothing with focus off).
    public var dimmed: [NSRange] {
        guard unit != nil else { return [] }
        let bright = focus ?? NSRange(location: length, length: 0)
        return [NSRange(location: 0, length: bright.location), NSRange(location: NSMaxRange(bright), length: max(0, length - NSMaxRange(bright)))]
            .filter { $0.length > 0 }
    }
}
