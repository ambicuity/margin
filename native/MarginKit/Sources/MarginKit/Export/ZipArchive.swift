import Foundation

/// A zip archive with stored (uncompressed) entries: enough for Office Open XML (.docx), which
/// Word and Pages read whether or not the parts are compressed. Foundation has no zip writer.
public enum ZipArchive {
    public struct Entry: Sendable {
        public let path: String
        public let data: Data
        public init(_ path: String, _ data: Data) { self.path = path; self.data = data }
        public init(_ path: String, _ text: String) { self.init(path, Data(text.utf8)) }
    }

    public static func stored(_ entries: [Entry]) -> Data {
        var archive = Data()
        var central = Data()
        for entry in entries {
            let name = Data(entry.path.utf8)
            let crc = CRC32.checksum(entry.data)
            let offset = UInt32(archive.count)
            // Local file header.
            archive.append(le32(0x0403_4b50))
            archive.append(le16(20)); archive.append(le16(0x0800)) // version; UTF-8 names
            archive.append(le16(0)); archive.append(le16(0)); archive.append(le16(0x21)) // stored; time; date (1980-01-01)
            archive.append(le32(crc)); archive.append(le32(UInt32(entry.data.count))); archive.append(le32(UInt32(entry.data.count)))
            archive.append(le16(UInt16(name.count))); archive.append(le16(0))
            archive.append(name)
            archive.append(entry.data)
            // Central directory record.
            central.append(le32(0x0201_4b50))
            central.append(le16(20)); central.append(le16(20)); central.append(le16(0x0800))
            central.append(le16(0)); central.append(le16(0)); central.append(le16(0x21))
            central.append(le32(crc)); central.append(le32(UInt32(entry.data.count))); central.append(le32(UInt32(entry.data.count)))
            central.append(le16(UInt16(name.count))); central.append(le16(0)); central.append(le16(0))
            central.append(le16(0)); central.append(le16(0)); central.append(le32(0))
            central.append(le32(offset))
            central.append(name)
        }
        let centralOffset = UInt32(archive.count)
        archive.append(central)
        archive.append(le32(0x0605_4b50))
        archive.append(le16(0)); archive.append(le16(0))
        archive.append(le16(UInt16(entries.count))); archive.append(le16(UInt16(entries.count)))
        archive.append(le32(UInt32(central.count))); archive.append(le32(centralOffset))
        archive.append(le16(0))
        return archive
    }

    static func le16(_ v: UInt16) -> Data { withUnsafeBytes(of: v.littleEndian) { Data($0) } }
    static func le32(_ v: UInt32) -> Data { withUnsafeBytes(of: v.littleEndian) { Data($0) } }
}

/// CRC-32 (IEEE), as zip uses it.
enum CRC32 {
    static let table: [UInt32] = (0..<256).map { i -> UInt32 in
        var c = UInt32(i)
        for _ in 0..<8 { c = c & 1 != 0 ? 0xEDB8_8320 ^ (c >> 1) : c >> 1 }
        return c
    }

    static func checksum(_ data: Data) -> UInt32 {
        var crc: UInt32 = 0xFFFF_FFFF
        for byte in data { crc = table[Int((crc ^ UInt32(byte)) & 0xFF)] ^ (crc >> 8) }
        return crc ^ 0xFFFF_FFFF
    }
}
