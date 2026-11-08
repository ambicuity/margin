import Foundation

/// How long a UI test waits for something that should appear (or a file that should be saved).
/// An upper bound, not a delay: a full `native-check.sh --ui` runs right after two builds, and a
/// busy Simulator can take several seconds to launch or draw. Checks that something must *not*
/// happen keep their own short waits.
let patience: TimeInterval = 20
