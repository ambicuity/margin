import CoreText
import Foundation

/// Registers the bundled fonts (the `fonts` folder: the Tauri app's WOFF2 files) for this process.
enum Fonts {
    static func register(bundle: Bundle = .main) {
        guard let folder = bundle.url(forResource: "fonts", withExtension: nil),
              let files = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil) else {
            return
        }
        for file in files where file.pathExtension == "woff2" {
            var error: Unmanaged<CFError>?
            if !CTFontManagerRegisterFontsForURL(file as CFURL, .process, &error) {
                // Already registered (a second window), or the same variable font shipped as two
                // weights, is fine; anything else is worth a note.
                let harmless = [CTFontManagerError.alreadyRegistered.rawValue, CTFontManagerError.duplicatedName.rawValue]
                if let error = error?.takeRetainedValue(), !harmless.contains(CFErrorGetCode(error)) {
                    print("Margin: couldn't register \(file.lastPathComponent): \(error)")
                }
            }
        }
    }
}
