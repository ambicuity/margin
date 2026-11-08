// swift-tools-version: 6.2
// MarginKit: Margin's core for the native apps — the library on disk (the same
// files and `.margin` formats as the Tauri app), Markdown, text statistics and
// search. Foundation only, so it runs and is tested on both platforms.
import PackageDescription

let package = Package(
    name: "MarginKit",
    defaultLocalization: "en",
    platforms: [.macOS(.v26), .iOS(.v26)],
    products: [.library(name: "MarginKit", targets: ["MarginKit"])],
    targets: [
        // The Style Check lists are the Tauri app's own files (src/lib/style/rules*.json),
        // copied; a test fails if they ever drift apart.
        // The sample library is the Tauri app's (src-tauri/src/commands/seed.rs), as files; a test
        // fails if they drift apart.
        .target(name: "MarginKit", resources: [.copy("Style/Rules"), .copy("Samples/Library"), .process("Localizable.xcstrings")]),
        // Fixtures: files made by other apps (a .docx from the `docx` library the Tauri app uses).
        .testTarget(name: "MarginKitTests", dependencies: ["MarginKit"], resources: [.copy("Fixtures")]),
    ]
)
