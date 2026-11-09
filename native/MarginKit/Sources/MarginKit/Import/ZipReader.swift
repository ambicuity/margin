import Compression
import Foundation

/// Reads the files in a zip archive (a .docx, an .odt, a library archive): stored and DEFLATE
/// entries, Zip64 sizes included (the Tauri app's archives carry them), through Apple's
/// Compression framework. The archive is read in place (memory-mapped when it's a file) and
/// entries are unpacked only when asked for. Archives from elsewhere are untrusted: sizes are
/// checked before anything is unpacked, and a damaged entry reads as missing.
public struct ZipReader: @unchecked Sendable {
    public struct Item: Sendable {
        public let path: String
        let method: UInt16
        let compressed: Int
        public let size: Int
        let offset: Int
        public var isFolder: Bool { path.hasSuffix("/") }
    }

    /// One entry may unpack to at most this (a zip bomb stops here; memory for it is reserved before unpacking).
    public static let maxEntrySize = 512 * 1024 * 1024
    private let data: Data
    private let byPath: [String: Item]
    /// The entries, in the archive's order.
    public let items: [Item]

    public init(contentsOf url: URL) throws(ImportError) {
        guard let data = try? Data(contentsOf: url, options: .alwaysMapped) else { throw .notValid("zip") }
        try self.init(data)
    }

    public init(_ data: Data) throws(ImportError) {
        self.data = data
        let b = Bytes(data: data)
        guard let end = Self.endOfCentralDirectory(b) else { throw .notValid("zip") }
        var count = Int(b.u16(end + 10))
        var at = Int(b.u32(end + 16))
        // Zip64: the real count and offset are in the Zip64 end record.
        if (count == 0xFFFF || at == 0xFFFF_FFFF), end >= 20, b.u32(end - 20) == 0x0706_4B50 {
            // Numbers from the archive are checked before use: one past any file would trap as an Int.
            guard let record = Int(exactly: b.u64(end - 20 + 8)), record <= b.count - 56, b.u32(record) == 0x0606_4B50,
                  let entries = Int(exactly: b.u64(record + 32)), let directory = Int(exactly: b.u64(record + 48)) else { throw .notValid("zip") }
            count = entries
            at = directory
        }
        var items: [Item] = []
        items.reserveCapacity(min(count, 100_000))
        for _ in 0..<count {
            guard at >= 0, at <= b.count - 46, b.u32(at) == 0x0201_4B50 else { throw .notValid("zip") }
            let nameLength = Int(b.u16(at + 28)), extra = Int(b.u16(at + 30)), comment = Int(b.u16(at + 32))
            guard at + 46 + nameLength + extra <= b.count else { throw .notValid("zip") }
            let path = String(decoding: data[(data.startIndex + at + 46)..<(data.startIndex + at + 46 + nameLength)], as: UTF8.self)
            var size = UInt64(b.u32(at + 24)), compressed = UInt64(b.u32(at + 20)), offset = UInt64(b.u32(at + 42))
            // The Zip64 extra field holds, in this order, whichever of these didn't fit.
            var field = at + 46 + nameLength
            let fieldsEnd = field + extra
            while field + 4 <= fieldsEnd {
                let id = b.u16(field), length = Int(b.u16(field + 2))
                if id == 0x0001 {
                    var cursor = field + 4
                    for value in [\Sizes.size, \Sizes.compressed, \Sizes.offset] {
                        var sizes = Sizes(size: size, compressed: compressed, offset: offset)
                        if sizes[keyPath: value] == 0xFFFF_FFFF, cursor + 8 <= field + 4 + length {
                            sizes[keyPath: value] = b.u64(cursor)
                            cursor += 8
                            (size, compressed, offset) = (sizes.size, sizes.compressed, sizes.offset)
                        }
                    }
                }
                field += 4 + length
            }
            guard size <= UInt64(Int.max), compressed <= UInt64(Int.max), offset <= UInt64(Int.max) else { throw .notValid("zip") }
            items.append(Item(path: path, method: b.u16(at + 10), compressed: Int(compressed), size: Int(size), offset: Int(offset)))
            at += 46 + nameLength + extra + comment
        }
        self.items = items
        self.byPath = Dictionary(items.map { ($0.path, $0) }, uniquingKeysWith: { first, _ in first })
    }

    private struct Sizes { var size: UInt64; var compressed: UInt64; var offset: UInt64 }

    public func entry(_ path: String) -> Data? { byPath[path].flatMap(entry) }

    /// An entry's contents, or nil when it's damaged or too large.
    public func entry(_ item: Item) -> Data? {
        let b = Bytes(data: data)
        guard item.size >= 0, item.size <= Self.maxEntrySize, item.compressed >= 0, item.offset >= 0, item.offset <= b.count - 30,
              b.u32(item.offset) == 0x0403_4B50 else { return nil }
        let start = item.offset + 30 + Int(b.u16(item.offset + 26)) + Int(b.u16(item.offset + 28))
        guard start <= b.count, item.compressed <= b.count - start else { return nil }
        let packed = data[(data.startIndex + start)..<(data.startIndex + start + item.compressed)]
        switch item.method {
        case 0:
            return packed.count == item.size ? Data(packed) : nil
        case 8:
            if item.size == 0 { return Data() }
            guard item.compressed > 0 else { return nil }
            var out = Data(count: item.size)
            let written = packed.withUnsafeBytes { source -> Int in
                out.withUnsafeMutableBytes { target -> Int in
                    guard let to = target.bindMemory(to: UInt8.self).baseAddress, let from = source.bindMemory(to: UInt8.self).baseAddress else { return -1 }
                    // COMPRESSION_ZLIB is raw DEFLATE (RFC 1951), as zip stores it.
                    return compression_decode_buffer(to, item.size, from, item.compressed, nil, COMPRESSION_ZLIB)
                }
            }
            return written == item.size ? out : nil
        default:
            return nil
        }
    }

    private static func endOfCentralDirectory(_ b: Bytes) -> Int? {
        guard b.count >= 22 else { return nil }
        var i = b.count - 22
        let stop = max(0, b.count - 22 - 65_535)
        while i >= stop {
            if b.u32(i) == 0x0605_4B50 { return i }
            i -= 1
        }
        return nil
    }

    /// Little-endian reads that never run past the end.
    struct Bytes {
        let data: Data
        var count: Int { data.count }
        func byte(_ i: Int) -> UInt64 { UInt64(data[data.startIndex + i]) }
        func u16(_ i: Int) -> UInt16 { i >= 0 && i + 2 <= count ? UInt16(byte(i) | byte(i + 1) << 8) : 0 }
        func u32(_ i: Int) -> UInt32 { i >= 0 && i + 4 <= count ? UInt32(byte(i) | byte(i + 1) << 8 | byte(i + 2) << 16 | byte(i + 3) << 24) : 0 }
        func u64(_ i: Int) -> UInt64 { i >= 0 && i + 8 <= count ? UInt64(u32(i)) | UInt64(u32(i + 4)) << 32 : 0 }
    }
}
