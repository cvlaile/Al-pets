import SwiftUI
import UIKit

struct AnimatedPet: View {
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var start = Date.now
    @State private var touchedAt = Date.distantPast
    @State private var images: [String: UIImage] = [:]
    let pet: PetProfile?
    let mode: CompanionMode
    let motionPaused: Bool
    let onPet: () -> Void

    private var motionEnabled: Bool { !reduceMotion && !motionPaused && scenePhase == .active }
    private var isPhoto: Bool { pet?.identity.id == CompanionStore.photoPetID }

    var body: some View {
        TimelineView(.animation(minimumInterval: 0.1, paused: !motionEnabled || pet == nil)) { time in
            let elapsed = max(0, time.date.timeIntervalSince(start))
            let pose = mode.pose(at: time.date)
            let touchAge = max(0, time.date.timeIntervalSince(touchedAt))
            let touching = motionEnabled && touchAge < 0.65
            let response = touching ? sin(.pi * touchAge / 0.65) : 0
            let breathing = isPhoto && motionEnabled
                ? (1 - cos(2 * .pi * elapsed / 4.8)) * 0.007 : 0
            let walking = !isPhoto && motionEnabled && !touching && pose == .idle &&
                (mode == .walk || (mode == .auto && elapsed.truncatingRemainder(dividingBy: 24) >= 16))
            let right = Int(elapsed / 4).isMultiple(of: 2)
            let step = elapsed.truncatingRemainder(dividingBy: 4) / 4
            let offset = walking ? (right ? step : 1 - step) * 60 - 30 : 0
            let blink = elapsed > 1 && elapsed.truncatingRemainder(dividingBy: 5.2) < 0.3
            let file = frame(pose: pose, elapsed: elapsed, walking: walking, right: right, blink: blink)
            VStack(spacing: 8) {
                Button {
                    touchedAt = .now
                    onPet()
                } label: {
                    Group {
                        if let file, let image = images[file] {
                            Image(uiImage: image).resizable().scaledToFit().accessibilityHidden(true)
                        } else {
                            PetPortrait(profile: pet, pose: pose)
                        }
                    }
                    .scaleEffect(x: CGFloat(1 + response * 0.025), y: CGFloat(1 + breathing + response * 0.035), anchor: .bottom)
                    .offset(x: CGFloat(offset), y: isPhoto ? CGFloat(-3 * response) : 0)
                    .padding(.horizontal, 30)
                    .frame(maxWidth: .infinity)
                    .frame(height: 270)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel("抚摸宠物")
                .disabled(pet == nil)
                Text(touching ? "摸摸成功" : walking ? "正在散步" : isPhoto && pose == .idle ? "正在陪你" : pose.label)
                    .font(.callout).foregroundStyle(.secondary)
            }
            .padding(16)
            .background(.mint.opacity(0.15), in: RoundedRectangle(cornerRadius: 24))
        }
        .task(id: pet?.identity.id) {
            images = [:]
            guard let pet else { return }
            var decoded: [String: UIImage] = [:]
            for file in Set(pet.assetManifest.frames.values) {
                guard !Task.isCancelled else { return }
                decoded[file] = PetPortrait.loadImage(file: file, maxPixels: 360)
                await Task.yield()
            }
            guard !Task.isCancelled else { return }
            images = decoded
        }
        .onChange(of: mode) { start = .now }
        .onChange(of: scenePhase) {
            if scenePhase == .active { start = .now }
            touchedAt = .distantPast
        }
    }

    private func frame(pose: PetPose, elapsed: TimeInterval, walking: Bool, right: Bool, blink: Bool) -> String? {
        guard let pet else { return nil }
        let manifest = pet.assetManifest
        if walking, let frames = manifest.animations[right ? "walkRight" : "walkLeft"], !frames.isEmpty {
            return manifest.frames[frames[Int(elapsed / 0.115) % frames.count]]
        }
        if motionEnabled, pose == .idle, blink, let frames = manifest.animations["blink"] {
            let index = Int(elapsed.truncatingRemainder(dividingBy: 5.2) / 0.1)
            if frames.indices.contains(index) { return manifest.frames[frames[index]] }
        }
        return pet.frame(for: pose)
    }
}
