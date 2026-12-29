import LocalAuthentication
import MarginKit
import Observation
import SwiftUI

/// The app lock (Settings ▸ Privacy): Touch ID, Face ID, or the device's password or passcode,
/// through LocalAuthentication. Locks at launch when on, on leaving the app or after so many
/// minutes away (`AppLock`), and on ⌃⌘L. Locking on leaving also keeps the writing out of the
/// iPhone's app switcher.
@Observable
final class LockModel {
    private(set) var isLocked: Bool
    private(set) var problem: String?
    private var awayAt: Date?
    private var unlocking = false

    var setting: AppLock { AppLock(rawValue: UserDefaults.standard.string(forKey: SettingsKey.appLock) ?? "off") ?? .off }

    init() {
        isLocked = (AppLock(rawValue: UserDefaults.standard.string(forKey: SettingsKey.appLock) ?? "off") ?? .off).locksAtLaunch
        #if DEBUG
        // `-MarginStartUnlocked YES` (development): the Simulator has no passcode to unlock with, so UI
        // tests of locking while Margin is in use start past the launch lock.
        if UserDefaults.standard.bool(forKey: "MarginStartUnlocked") { isLocked = false }
        #endif
    }

    /// Face ID, Touch ID, or neither (the password or passcode).
    var biometry: LABiometryType {
        let context = LAContext()
        _ = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)
        return context.biometryType
    }

    /// Whether this device can lock at all (it needs a password or passcode).
    var isAvailable: Bool { LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) }

    func lockNow() {
        guard setting != .off else { return }
        isLocked = true
    }

    /// Takes the keyboard away from the text behind the lock screen (typing must not reach it).
    static func resignKeyboard() {
        #if os(macOS)
        for window in NSApp.windows { window.makeFirstResponder(nil) }
        #else
        UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
        #endif
    }

    func scenePhaseChanged(_ phase: ScenePhase) {
        // The system's own prompt (Face ID, the passcode) takes the scene inactive and back: that
        // isn't the writer leaving, and must not lock again what they have just unlocked.
        guard !unlocking else { return }
        switch phase {
        case .active:
            if let since = awayAt, setting.locksAfterAway(Date().timeIntervalSince(since)) { isLocked = true }
            awayAt = nil
        case .inactive, .background:
            if awayAt == nil { awayAt = Date() }
            if setting == .away { isLocked = true }
        @unknown default:
            break
        }
    }

    func unlock() async {
        guard isLocked, !unlocking else { return }
        unlocking = true
        defer { unlocking = false }
        let context = LAContext()
        do {
            if try await context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: String(localized: "unlock your writing")) {
                isLocked = false
                awayAt = nil
                problem = nil
            }
        } catch let error as LAError where error.code == .userCancel || error.code == .appCancel || error.code == .systemCancel {
            problem = nil
        } catch {
            problem = error.localizedDescription
        }
    }

    var unlockLabel: LocalizedStringKey {
        switch biometry {
        case .faceID: "Unlock with Face ID"
        case .touchID: "Unlock with Touch ID"
        case .opticID: "Unlock with Optic ID"
        default: "Unlock"
        }
    }

    var unlockNote: LocalizedStringKey {
        let biometric = biometry != .none
        #if os(macOS)
        return biometric ? "Or use your Mac’s password." : "Use your Mac’s password."
        #else
        return biometric ? "Or use your passcode." : "Use your passcode."
        #endif
    }
}

/// What a locked Margin shows: opaque (no writing shows through), one tinted glass button.
struct LockScreen: View {
    let lock: LockModel

    var body: some View {
        ZStack {
            Rectangle().fill(.background).ignoresSafeArea()
            VStack(spacing: 18) {
                Image(systemName: "lock.fill").font(.system(size: 44, weight: .medium)).foregroundStyle(Color.marginAccent)
                Text("Margin Is Locked").font(.title2.weight(.semibold))
                Button { Task { await lock.unlock() } } label: {
                    Text(lock.unlockLabel).padding(.horizontal, 8)
                }
                .buttonStyle(.glassProminent)
                .tint(.marginAccent)
                .controlSize(.large)
                .keyboardShortcut(.defaultAction)
                .accessibilityIdentifier("unlock")
                Text(lock.unlockNote).font(.footnote).foregroundStyle(.secondary)
                if let problem = lock.problem {
                    Text(problem).font(.footnote).foregroundStyle(.red)
                }
            }
        }
        .task { await lock.unlock() }
    }
}

extension View {
    /// For what the system draws above the window's own lock screen (sheets, the Mac's Settings
    /// window): covered by a lock screen of its own while Margin is locked.
    func coveredWhenLocked() -> some View { modifier(CoveredWhenLocked()) }
}

private struct CoveredWhenLocked: ViewModifier {
    @Environment(LockModel.self) private var lock

    func body(content: Content) -> some View {
        content
            .disabled(lock.isLocked)
            .accessibilityHidden(lock.isLocked)
            .overlay {
                // A sheet shown from the locked (disabled) window must still be able to unlock.
                if lock.isLocked { LockScreen(lock: lock).environment(\.isEnabled, true) }
            }
    }
}

/// Settings ▸ Privacy.
struct PrivacySection: View {
    @AppStorage(SettingsKey.appLock) private var appLock = AppLock.off
    let lock: LockModel

    var body: some View {
        Section {
            Picker("Lock Margin", selection: $appLock) {
                Text("Never").tag(AppLock.off)
                Text("At Launch").tag(AppLock.launch)
                Text("On Leaving Margin").tag(AppLock.away)
                Text("After 5 Minutes Away").tag(AppLock.after5)
                Text("After 15 Minutes Away").tag(AppLock.after15)
                Text("After an Hour Away").tag(AppLock.after60)
            }
            .disabled(!lock.isAvailable)
        } header: {
            Text("Privacy")
        } footer: {
            #if os(macOS)
            Text(lock.isAvailable
                 ? "Asks for Touch ID or your Mac’s password before showing your writing (⌃⌘L locks now). Your documents stay ordinary files, which FileVault protects on disk."
                 : "Needs a Mac with a password.")
            #else
            Text(lock.isAvailable
                 ? "Asks for Face ID, Touch ID or your passcode before showing your writing. Your documents stay ordinary files, which the device encrypts while it is locked."
                 : "Needs a passcode on this device.")
            #endif
        }
    }
}
