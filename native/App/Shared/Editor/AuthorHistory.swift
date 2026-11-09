import Foundation
import MarginKit

/// Authorship marks through Undo and Redo. An undo or redo puts the text back exactly as it was
/// at some earlier moment, so the marks it had then are looked up by that text, instead of the
/// change being marked as typing (Human). The Tauri app restores marks through its undo history;
/// this keeps the text view's own undo untouched (its typing groups stay as they are).
final class AuthorHistory {
    static let limit = 200
    private var states: [(length: Int, hash: Int, authors: [AuthorSpan])] = []

    func remember(_ text: String, _ authors: [AuthorSpan]) {
        let key = (length: (text as NSString).length, hash: text.hashValue)
        if let last = states.last, last.length == key.length, last.hash == key.hash {
            states[states.count - 1].authors = authors
            return
        }
        states.append((key.length, key.hash, authors))
        if states.count > Self.limit { states.removeFirst(states.count - Self.limit) }
    }

    /// The marks the text had when it last read exactly like this.
    func recall(_ text: String) -> [AuthorSpan]? {
        let length = (text as NSString).length, hash = text.hashValue
        return states.last { $0.length == length && $0.hash == hash }?.authors
    }
}
