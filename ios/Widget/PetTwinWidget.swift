import SwiftUI
import WidgetKit

struct CompanionEntry: TimelineEntry {
    let date: Date
    let pet: PetProfile?
    let pose: PetPose
}

struct CompanionProvider: TimelineProvider {
    func placeholder(in context: Context) -> CompanionEntry {
        CompanionEntry(date: .now, pet: PetCatalog.profile(for: nil), pose: .idle)
    }

    func getSnapshot(in context: Context, completion: @escaping (CompanionEntry) -> Void) {
        let state = CompanionStore.read()
        completion(entry(for: .now, state: state))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<CompanionEntry>) -> Void) {
        let now = Date.now
        let state = CompanionStore.read()
        let calendar = Calendar.current
        let end = calendar.date(byAdding: .day, value: 1, to: now) ?? now.addingTimeInterval(86400)
        var dates = [now]
        if state.mode == .auto {
            for hour in [7, 13, 15, 22] {
                if let change = calendar.nextDate(after: now, matching: DateComponents(hour: hour, minute: 0),
                                                  matchingPolicy: .nextTime), change < end {
                    dates.append(change)
                }
            }
        }
        let entries = dates.sorted().map { entry(for: $0, state: state) }
        completion(Timeline(entries: entries, policy: .after(end)))
    }

    private func entry(for date: Date, state: CompanionState) -> CompanionEntry {
        CompanionEntry(date: date, pet: PetCatalog.profile(for: state.activePetID),
                       pose: state.mode.pose(at: date))
    }
}

struct CompanionWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: CompanionEntry

    private var caption: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(entry.pet?.identity.displayName ?? "宠伴")
                .font(.headline).lineLimit(1)
            Text(entry.pose.label).font(.caption).foregroundStyle(.secondary)
        }
    }

    private var destination: URL? {
        guard let id = entry.pet?.identity.id else { return URL(string: "pettwin://companion") }
        var parts = URLComponents()
        parts.scheme = "pettwin"
        parts.host = "companion"
        parts.path = "/" + id
        return parts.url
    }

    var body: some View {
        let layout = family == .systemMedium ? AnyLayout(HStackLayout()) : AnyLayout(VStackLayout())
        layout {
            PetPortrait(profile: entry.pet, pose: entry.pose, maxPixels: 400)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            caption
        }
        .widgetURL(destination)
        .containerBackground(.mint.opacity(0.17), for: .widget)
    }
}

@main
struct PetTwinWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: CompanionStore.widgetKind, provider: CompanionProvider()) { entry in
            CompanionWidgetView(entry: entry)
        }
        .configurationDisplayName("宠伴")
        .description("在主屏幕上看看你的宠物。")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
