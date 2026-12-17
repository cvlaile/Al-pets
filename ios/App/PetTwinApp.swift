import SwiftUI
import WidgetKit

@main
struct PetTwinApp: App {
    var body: some Scene {
        WindowGroup { CompanionView() }
    }
}

struct CompanionView: View {
    @State private var state = CompanionStore.read()
    @State private var saveFailed = false
    @State private var importingPhoto = false
    @State private var photoRevision = 0
    @State private var confirmingDelete = false
    @State private var savedPhoto = CompanionStore.readPhoto()
    @AppStorage("pettwin.motionPaused") private var motionPaused = false

    private var pet: PetProfile? { PetCatalog.profile(for: state.activePetID) }
    private var modes: [CompanionMode] {
        state.activePetID == CompanionStore.photoPetID ? [.auto, .idle, .rest] : CompanionMode.allCases
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    AnimatedPet(pet: pet, mode: state.mode, motionPaused: motionPaused) {
                        guard let id = pet?.identity.id else { return }
                        state.touches[id, default: 0] += 1
                        persist()
                    }
                    .id(photoRevision)
                    Button(savedPhoto == nil ? "从照片创建宠物" : "替换照片宠物") { importingPhoto = true }
                        .buttonStyle(.borderedProminent)
                        .accessibilityIdentifier("import-photo")
                    if savedPhoto != nil {
                        Button(state.activePetID == CompanionStore.photoPetID ? "切换到演示比熊" : "使用我的照片宠物") {
                            state.activePetID = state.activePetID == CompanionStore.photoPetID ? nil : CompanionStore.photoPetID
                            if state.activePetID == CompanionStore.photoPetID { state.mode = .idle }
                            persist(reloadWidget: true)
                        }
                    }
                    Toggle("暂停动画", isOn: $motionPaused)
                    if savedPhoto != nil {
                        Button("删除照片宠物", role: .destructive) { confirmingDelete = true }
                    }
                    Picker("陪伴模式", selection: $state.mode) {
                        ForEach(modes, id: \.self) { mode in
                            Text(mode.label).tag(mode)
                        }
                    }
                    .pickerStyle(.segmented)
                    .onChange(of: state.mode) {
                        persist(reloadWidget: true)
                    }
                    Text("已抚摸 \(pet.map { state.touches[$0.identity.id, default: 0] } ?? 0) 次")
                        .foregroundStyle(.secondary)
                    if !CompanionStore.isShared {
                        Text("App Group 未连接，小组件将显示默认姿态。").font(.caption)
                    }
                    if saveFailed {
                        Text("保存失败").font(.caption).foregroundStyle(.red)
                    }
                }
                .padding()
                .frame(maxWidth: 560)
                .frame(maxWidth: .infinity)
            }
            .navigationTitle(pet?.identity.displayName ?? "宠伴")
        }
        .sheet(isPresented: $importingPhoto) {
            PhotoCompanionView { photo in
                var next = state
                next.activePetID = CompanionStore.photoPetID
                next.mode = .idle
                next.touches.removeValue(forKey: CompanionStore.photoPetID)
                try CompanionStore.savePhoto(photo)
                savedPhoto = photo
                state = next
                photoRevision += 1
                persist(reloadWidget: true)
            }
        }
        .confirmationDialog("删除照片宠物？", isPresented: $confirmingDelete, titleVisibility: .visible) {
            Button("删除", role: .destructive) { deletePhoto() }
        } message: {
            Text("将删除本机保存的宠物抠图与抚摸次数。相册原图不会被删除。")
        }
        .onOpenURL { url in
            guard url.scheme == "pettwin", url.host == "companion",
                  let id = url.pathComponents.last,
                  PetCatalog.profile(for: id)?.identity.id == id,
                  id != state.activePetID else { return }
            state.activePetID = id
            if id == CompanionStore.photoPetID { state.mode = .idle }
            persist(reloadWidget: true)
        }
    }

    private func deletePhoto() {
        do {
            try CompanionStore.deletePhoto()
            savedPhoto = nil
            if state.activePetID == CompanionStore.photoPetID {
                state.activePetID = nil
                state.mode = .auto
            }
            state.touches.removeValue(forKey: CompanionStore.photoPetID)
            persist(reloadWidget: true)
        } catch {
            saveFailed = true
        }
    }

    private func persist(reloadWidget: Bool = false) {
        do {
            try CompanionStore.write(state)
            saveFailed = false
            if reloadWidget && CompanionStore.isShared {
                WidgetCenter.shared.reloadTimelines(ofKind: CompanionStore.widgetKind)
            }
        } catch {
            saveFailed = true
        }
    }
}
