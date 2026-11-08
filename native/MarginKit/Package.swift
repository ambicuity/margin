// swift-tools-version: 6.2
// MarginKit: Margin's core for the native apps — the library on disk (the same
// files and `.margin` formats as the Tauri app), Markdown, text statistics and
// search. Foundation only, so it runs and is tested on both platforms.
import PackageDescription

let package = Package(
    name: "MarginKit",
    platforms: [.macOS(.v26), .iOS(.v26)],
    products: [.library(name: "MarginKit", targets: ["MarginKit"])],
    targets: [
        .target(name: "MarginKit"),
        .testTarget(name: "MarginKitTests", dependencies: ["MarginKit"]),
    ]
)
