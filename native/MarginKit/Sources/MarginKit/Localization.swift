import Foundation

extension String {
    /// MarginKit's own text, in the writer's language (Localizable.xcstrings in this package).
    static func kit(_ key: String.LocalizationValue) -> String {
        String(localized: key, bundle: .module)
    }
}

/// MarginKit's own resources (the tests have a bundle of their own, so `Bundle.module` there is theirs).
enum MarginKitResources {
    static var bundle: Bundle { .module }
}
