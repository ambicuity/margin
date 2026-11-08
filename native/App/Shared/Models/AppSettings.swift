import SwiftUI

/// The writer's choices, kept in UserDefaults (shared by every window).
enum SettingsKey {
    static let appearance = "appearance"
    static let editorFont = "editorFont"
    static let fontSize = "fontSize"
    static let lineWidth = "lineWidth"
    static let sort = "sort"
    static let smartQuotes = "smartQuotes"
}

enum Appearance: String, CaseIterable, Identifiable {
    case system, light, dark
    var id: String { rawValue }
    var label: LocalizedStringKey {
        switch self {
        case .system: "System"
        case .light: "Light"
        case .dark: "Dark"
        }
    }
    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}

/// The editor's typefaces: the Tauri app's bundled fonts (registered by Fonts.register()).
enum EditorFont: String, CaseIterable, Identifiable {
    case mono, sans, serif, jetbrains, courier
    var id: String { rawValue }
    var label: LocalizedStringKey {
        switch self {
        case .mono: "Mono"
        case .sans: "Sans"
        case .serif: "Serif"
        case .jetbrains: "JetBrains Mono"
        case .courier: "Courier Prime"
        }
    }
    /// PostScript names: regular, bold, italic.
    var faces: (regular: String, bold: String, italic: String) {
        switch self {
        case .mono: ("IBMPlexMono-Regular", "IBMPlexMono-SemiBold", "IBMPlexMono-Italic")
        case .sans: ("IBMPlexSans-Regular", "IBMPlexSans-SemiBold", "IBMPlexSans-Italic")
        case .serif: ("IBMPlexSerif-Regular", "IBMPlexSerif-SemiBold", "IBMPlexSerif-Italic")
        case .jetbrains: ("JetBrainsMono-Regular", "JetBrainsMonoRoman-Bold", "JetBrainsMono-Italic")
        case .courier: ("CourierPrime-Regular", "CourierPrime-Bold", "CourierPrime-Italic")
        }
    }
}

/// How wide a line of text may get, in characters (as in the Tauri app).
enum LineWidth: Int, CaseIterable, Identifiable {
    case narrow = 56, medium = 66, wide = 80
    var id: Int { rawValue }
    var label: LocalizedStringKey {
        switch self {
        case .narrow: "Narrow"
        case .medium: "Medium"
        case .wide: "Wide"
        }
    }
}

enum SortOrder: String, CaseIterable, Identifiable {
    case modified, created, name
    var id: String { rawValue }
    var label: LocalizedStringKey {
        switch self {
        case .modified: "Date Modified"
        case .created: "Date Created"
        case .name: "Name"
        }
    }
}

/// Default text size: 17 pt on iPhone and iPad (Dynamic Type's body), 15 on the Mac.
enum TextSize {
    #if os(macOS)
    static let standard: Double = 15
    #else
    static let standard: Double = 17
    #endif
    static let range: ClosedRange<Double> = 11...32
}
