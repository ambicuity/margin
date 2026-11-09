import MarginKit
import SwiftUI

/// The open documents as tabs, shown with two or more (the Tauri app's strip): tap one to show
/// it, × (or a middle click's stand-in, the context menu) to close it, + for a new tab (⌘T).
/// Liquid Glass capsules over the page; the active one is tinted.
struct TabStrip: View {
    @Environment(LibraryModel.self) private var library

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                GlassEffectContainer(spacing: 6) {
                    HStack(spacing: 6) {
                        ForEach(library.tabs.ids, id: \.self) { id in
                            TabChip(id: id, isActive: id == library.selection)
                                .id(id)
                        }
                        Button("New Tab", systemImage: "plus") { library.palette = .tab }
                            .labelStyle(.iconOnly)
                            .buttonStyle(.glass)
                            .buttonBorderShape(.circle)
                            .help("New Tab")
                            .accessibilityIdentifier("new-tab")
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 6)
                }
            }
            .onChange(of: library.selection, initial: true) { _, open in
                if let open { withAnimation { proxy.scrollTo(open) } }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityIdentifier("tabs")
    }
}

private struct TabChip: View {
    @Environment(LibraryModel.self) private var library
    let id: String
    let isActive: Bool

    var title: String { LibraryPath.title(of: LibraryPath.name(of: id)) }

    var body: some View {
        HStack(spacing: 2) {
            Button(title) { library.showTab(id) }
                .buttonStyle(.plain)
                .lineLimit(1)
                .fontWeight(isActive ? .semibold : .regular)
                .foregroundStyle(isActive ? Color.primary : Color.secondary)
                .accessibilityAddTraits(isActive ? .isSelected : [])
                .accessibilityIdentifier("tab-\(title)")
            Button("Close \(title)", systemImage: "xmark") { library.closeTab(id) }
                .labelStyle(.iconOnly)
                .buttonStyle(.plain)
                .imageScale(.small)
                .foregroundStyle(.secondary)
                .frame(minWidth: 24, minHeight: 24)
                .contentShape(.rect)
                .help("Close Tab")
        }
        .padding(.leading, 12)
        .padding(.trailing, 4)
        .padding(.vertical, 3)
        .frame(maxWidth: 220)
        .glassEffect(isActive ? .regular.tint(Color.marginAccent.opacity(0.28)).interactive() : .regular.interactive(), in: .capsule)
        .contextMenu {
            Button("Close Tab", systemImage: "xmark") { library.closeTab(id) }
        }
    }
}
