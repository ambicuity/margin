import Foundation

/// AppleScript's `new document`, `open document` and `search for` (the Mac's scripting
/// dictionary, `App/macOS/Margin.sdef`), turned into margin:// links exactly as the Tauri app
/// does (src-tauri/src/scripting.rs `link_for`), so a script takes the same checked path as a
/// link from Shortcuts or a web page.
public enum ScriptLink {
    /// The link for a command, or nil when it has nothing to act on.
    public static func link(for command: String, direct: String?, text: String?, title: String?) -> String? {
        switch command {
        case "new":
            var pairs = [("text", text ?? "")]
            if let title, !title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { pairs.append(("title", title)) }
            return "margin://new?" + query(pairs)
        case "open":
            guard let path = direct?.trimmingCharacters(in: .whitespacesAndNewlines), !path.isEmpty else { return nil }
            return "margin://open?" + query([("path", path)])
        case "search":
            guard let words = direct, !words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
            return "margin://search?" + query([("q", words)])
        default:
            return nil
        }
    }

    private static func query(_ pairs: [(String, String)]) -> String {
        pairs.map { "\(formEncode($0.0))=\(formEncode($0.1))" }.joined(separator: "&")
    }

    /// application/x-www-form-urlencoded, as Rust's `form_urlencoded` writes it: letters, digits
    /// and `*-._` stay, a space is `+`, every other byte of the UTF-8 is `%XX`.
    static func formEncode(_ value: String) -> String {
        var out = ""
        for byte in value.utf8 {
            switch byte {
            case UInt8(ascii: "a")...UInt8(ascii: "z"), UInt8(ascii: "A")...UInt8(ascii: "Z"), UInt8(ascii: "0")...UInt8(ascii: "9"),
                 UInt8(ascii: "*"), UInt8(ascii: "-"), UInt8(ascii: "."), UInt8(ascii: "_"):
                out.unicodeScalars.append(Unicode.Scalar(byte))
            case UInt8(ascii: " "):
                out += "+"
            default:
                out += String(format: "%%%02X", byte)
            }
        }
        return out
    }
}
