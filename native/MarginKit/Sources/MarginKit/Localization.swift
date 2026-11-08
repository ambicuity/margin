import Foundation

extension String {
    /// MarginKit's own text, in the writer's language (Localizable.xcstrings in this package).
    static func kit(_ key: String.LocalizationValue) -> String {
        String(localized: key, bundle: .module)
    }
}
