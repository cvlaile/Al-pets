import Foundation

struct PetProfile: Decodable {
    struct Identity: Decodable {
        let id: String
        let displayName: String
    }

    struct AssetManifest: Decodable {
        let frames: [String: String]
        let animations: [String: [String]]
    }

    let identity: Identity
    let assetManifest: AssetManifest

    func frame(for pose: PetPose) -> String? {
        assetManifest.animations[pose.rawValue]?.first.flatMap { assetManifest.frames[$0] }
    }
}

enum PetCatalog {
    static let profiles: [PetProfile] = Bundle.main.urls(forResourcesWithExtension: "json", subdirectory: nil)?
        .compactMap { url in
            guard let data = try? Data(contentsOf: url) else { return nil }
            return try? JSONDecoder().decode(PetProfile.self, from: data)
        }
        .sorted { $0.identity.id < $1.identity.id } ?? []

    static func profile(for id: String?) -> PetProfile? {
        if id == CompanionStore.photoPetID, let photo = CompanionStore.readPhoto() {
            let name = CompanionStore.photoFilename
            return PetProfile(identity: .init(id: CompanionStore.photoPetID, displayName: photo.name),
                              assetManifest: .init(frames: ["portrait": name],
                                                   animations: ["idle": ["portrait"], "rest": ["portrait"],
                                                                "sleep": ["portrait"]]))
        }
        return profiles.first { $0.identity.id == id } ?? profiles.first
    }
}

enum PetPose: String {
    case idle, rest, sleep

    var label: String {
        switch self {
        case .idle: "正在待机"
        case .rest: "正在休息"
        case .sleep: "睡着了"
        }
    }
}

enum CompanionMode: String, CaseIterable, Codable {
    case auto, walk, idle, rest

    var label: String {
        switch self {
        case .auto: "自主"
        case .walk: "散步"
        case .idle: "待机"
        case .rest: "休息"
        }
    }

    func pose(at date: Date, calendar: Calendar = .current) -> PetPose {
        switch self {
        case .walk, .idle: return .idle
        case .rest: return .rest
        case .auto:
            switch calendar.component(.hour, from: date) {
            case 0..<7, 22..<24: return .sleep
            case 13..<15: return .rest
            default: return .idle
            }
        }
    }
}

struct CompanionState: Codable {
    var activePetID: String?
    var mode: CompanionMode = .auto
    var touches: [String: Int] = [:]
}

enum CompanionStore {
    static let photoPetID = "local-photo-pet"
    static let photoFilename = "photo-pet.png"

    struct Photo: Codable {
        let name: String
        let png: Data
    }

    private static func assetURL(_ filename: String) throws -> URL {
        try stateURL().deletingLastPathComponent().appendingPathComponent(filename)
    }

    static func readPhoto() -> Photo? {
        if let url = try? assetURL("photo-pet-v2.json"),
           let data = try? Data(contentsOf: url) {
            return try? JSONDecoder().decode(Photo.self, from: data)
        }
        guard let url = try? assetURL(photoFilename),
              let png = try? Data(contentsOf: url) else { return nil }
        return Photo(name: "我的照片宠物", png: png)
    }

    static func savePhoto(_ photo: Photo) throws {
        try JSONEncoder().encode(photo).write(to: assetURL("photo-pet-v2.json"), options: .atomic)
    }

    static func deletePhoto() throws {
        for file in [photoFilename, "photo-pet-v2.json"] {
            let url = try assetURL(file)
            if FileManager.default.fileExists(atPath: url.path) {
                try FileManager.default.removeItem(at: url)
            }
        }
    }

    static let widgetKind = "PetTwinCompanion"

    private static var sharedContainer: URL? {
        #if os(iOS)
        guard let group = Bundle.main.object(forInfoDictionaryKey: "PetTwinAppGroup") as? String
        else { return nil }
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
        #else
        return nil
        #endif
    }

    static var isShared: Bool { sharedContainer != nil }

    private static func stateURL() throws -> URL {
        let directory = try sharedContainer ?? FileManager.default.url(
            for: .applicationSupportDirectory, in: .userDomainMask,
            appropriateFor: nil, create: true
        )
        return directory.appendingPathComponent("companion-v1.json")
    }

    static func read() -> CompanionState {
        guard let url = try? stateURL(),
              let data = try? Data(contentsOf: url),
              let state = try? JSONDecoder().decode(CompanionState.self, from: data)
        else { return CompanionState() }
        return state
    }

    static func write(_ state: CompanionState) throws {
        try JSONEncoder().encode(state).write(to: stateURL(), options: .atomic)
    }
}
