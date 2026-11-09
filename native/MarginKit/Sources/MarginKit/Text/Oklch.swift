import Foundation

/// sRGB → OKLCH (Björn Ottosson's OKLab), to keep only the hue and chroma of the Mac's accent
/// colour while Margin chooses the lightness for contrast. The Tauri app's src/lib/color/oklch.ts
/// and src/app/systemAccent.ts.
public struct Oklch: Equatable, Sendable {
    public let l: Double, c: Double, h: Double

    /// Above this the accent stops reading as Margin's quiet pencil mark.
    public static let maxAccentChroma = 0.16

    /// Channels are gamma-encoded sRGB, 0–1.
    public init(srgbRed r: Double, green g: Double, blue b: Double) {
        func linear(_ v: Double) -> Double { v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }
        let (lr, lg, lb) = (linear(r), linear(g), linear(b))
        let l = cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb)
        let m = cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb)
        let s = cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb)
        let lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
        let a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
        let bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
        let hue = atan2(bb, a) * 180 / .pi
        self.init(l: lightness, c: hypot(a, bb), h: hue < 0 ? hue + 360 : hue)
    }

    public init(l: Double, c: Double, h: Double) {
        (self.l, self.c, self.h) = (l, c, h)
    }

    /// The system accent's hue (to a tenth of a degree) and chroma (capped, to three places).
    public static func accent(srgbRed r: Double, green g: Double, blue b: Double) -> Oklch {
        let raw = Oklch(srgbRed: r, green: g, blue: b)
        return Oklch(l: raw.l, c: (min(raw.c, maxAccentChroma) * 1000).rounded() / 1000, h: (raw.h * 10).rounded() / 10)
    }
}

/// Tags typed in the title menu ("#draft alice"): lower case, unique, the # optional.
public enum FileTags {
    nonisolated(unsafe) static let tag = /#?([A-Za-z][\w-]*)/

    public static func parse(_ input: String) -> [String] {
        var tags: [String] = []
        for match in input.matches(of: tag) {
            let name = match.1.lowercased()
            if !tags.contains(name) { tags.append(name) }
        }
        return tags
    }
}
