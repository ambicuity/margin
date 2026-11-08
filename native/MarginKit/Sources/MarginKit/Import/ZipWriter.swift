import Compression
import Foundation

/// Writes a zip file entry by entry, straight to disk (a library archive can be large): each
/// entry DEFLATE-compressed when that makes it smaller, stored otherwise. Up to 4 GB and 65,535
/// entries (no Zip64); past that it says so instead of writing a damaged archive.
final class ZipWriter {
    private let handle: FileHandle
    private var central = Data()
    private var count = 0
    private var offset: UInt64 = 0

    init(url: URL) throws {
        guard FileManager.default.createFile(atPath: url.path, contents: nil) else { throw CocoaError(.fileWriteUnknown) }
        handle = try FileHandle(forWritingTo: url)
    }

    deinit { try? handle.close() }

    func add(_ path: String, _ data: Data) throws {
        let name = Data(path.utf8)
        let crc = CRC32.checksum(data)
        let packed = Self.deflate(data)
        let (method, body): (UInt16, Data) = packed.map { (8, $0) } ?? (0, data)
        guard offset + UInt64(30 + name.count + body.count) < UInt64(UInt32.max), count < 0xFFFF else { throw ZipWriterError.tooLarge }
        var local = Data()
        local.append(le32(0x0403_4B50)); local.append(le16(20)); local.append(le16(0x0800)) // UTF-8 names
        local.append(le16(method)); local.append(le16(0)); local.append(le16(0x21))
        local.append(le32(crc)); local.append(le32(UInt32(body.count))); local.append(le32(UInt32(data.count)))
        local.append(le16(UInt16(name.count))); local.append(le16(0)); local.append(name)
        try handle.write(contentsOf: local)
        try handle.write(contentsOf: body)
        central.append(le32(0x0201_4B50)); central.append(le16(20)); central.append(le16(20)); central.append(le16(0x0800))
        central.append(le16(method)); central.append(le16(0)); central.append(le16(0x21))
        central.append(le32(crc)); central.append(le32(UInt32(body.count))); central.append(le32(UInt32(data.count)))
        central.append(le16(UInt16(name.count))); central.append(le16(0)); central.append(le16(0)); central.append(le16(0)); central.append(le16(0))
        central.append(le32(0)); central.append(le32(UInt32(offset))); central.append(name)
        offset += UInt64(local.count + body.count)
        count += 1
    }

    func finish() throws {
        guard offset + UInt64(central.count) < UInt64(UInt32.max) else { throw ZipWriterError.tooLarge }
        var end = Data()
        end.append(le32(0x0605_4B50)); end.append(le16(0)); end.append(le16(0))
        end.append(le16(UInt16(count))); end.append(le16(UInt16(count)))
        end.append(le32(UInt32(central.count))); end.append(le32(UInt32(offset))); end.append(le16(0))
        try handle.write(contentsOf: central)
        try handle.write(contentsOf: end)
        try handle.close()
    }

    /// Raw DEFLATE, or nil when it wouldn't be smaller.
    static func deflate(_ data: Data) -> Data? {
        guard data.count > 64 else { return nil }
        var out = Data(count: data.count)
        let written = data.withUnsafeBytes { source in
            out.withUnsafeMutableBytes { target in
                compression_encode_buffer(target.bindMemory(to: UInt8.self).baseAddress!, data.count,
                                          source.bindMemory(to: UInt8.self).baseAddress!, data.count, nil, COMPRESSION_ZLIB)
            }
        }
        guard written > 0, written < data.count else { return nil }
        return out.prefix(written)
    }

    private func le16(_ v: UInt16) -> Data { ZipArchive.le16(v) }
    private func le32(_ v: UInt32) -> Data { ZipArchive.le32(v) }
}

enum ZipWriterError: Error { case tooLarge }
