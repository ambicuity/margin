import Foundation
import Security

/// API keys in the Keychain, never in settings or files: the same service and accounts as the
/// Tauri app (src-tauri/src/ai/keys.rs), so a key saved in either app is found by the other.
public enum AIKeychain {
    public static let service = "app.margin.ai"
    static let maxLength = 500

    /// A key as pasted: trimmed, and plausible (no spaces or control characters).
    public static func clean(_ raw: String) throws(AIError) -> String {
        let key = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if key.count > maxLength || key.contains(where: { $0.isWhitespace || $0.isNewline || ($0.asciiValue.map { $0 < 32 } ?? false) }) {
            throw .invalid(.kit("That doesn’t look like an API key"))
        }
        return key
    }

    static func query(_ account: String, service: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
    }

    /// Stores the key, or removes it when `key` is empty.
    public static func store(_ key: String, account: String, service: String = service) throws(AIError) {
        let key = try clean(key)
        guard !key.isEmpty else {
            SecItemDelete(query(account, service: service) as CFDictionary)
            return
        }
        // Replaced in place: a key that can't be saved must not cost the one already there.
        let data = Data(key.utf8)
        var status = SecItemUpdate(query(account, service: service) as CFDictionary, [kSecValueData as String: data] as CFDictionary)
        if status == errSecItemNotFound {
            var item = query(account, service: service)
            item[kSecValueData as String] = data
            item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            status = SecItemAdd(item as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw .service(.kit("Couldn’t save the key in the Keychain (\(status)).")) }
    }

    public static func load(account: String, service: String = service) -> String? {
        var item = query(account, service: service)
        item[kSecReturnData as String] = true
        item[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        guard SecItemCopyMatching(item as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }
}
