import CoreImage
import ImageIO
import PhotosUI
import SwiftUI
import UIKit
import Vision

struct PhotoCompanionView: View {
    @Environment(\.dismiss) private var dismiss
    private struct Candidate: Identifiable {
        let id: Int
        let data: Data
        let image: UIImage
    }

    @State private var selection: [PhotosPickerItem] = []
    @State private var candidates: [Candidate] = []
    @State private var selectedID: Int?
    @State private var completed = 0
    @State private var failed = 0
    @State private var processing = false
    @State private var errorMessage: String?
    @State private var name = ""
    let save: (CompanionStore.Photo) throws -> Void

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    Text("选 1–4 张同一只宠物的照片，尽量让宠物单独入镜。处理在本机完成。")
                        .foregroundStyle(.secondary)
                    PhotosPicker(selection: $selection, maxSelectionCount: 4, selectionBehavior: .ordered, matching: .images) {
                        Label("选择宠物照片", systemImage: "photo")
                    }
                    .disabled(processing)
                    if processing {
                        ProgressView("已处理 \(completed)/\(selection.count) 张",
                                     value: Double(completed), total: Double(max(1, selection.count)))
                    }
                    if let candidate = candidates.first(where: { $0.id == selectedID }) {
                        Image(uiImage: candidate.image).resizable().scaledToFit()
                            .frame(maxHeight: 260)
                            .accessibilityLabel("照片 \(candidate.id) 的抠图预览")
                        if candidates.count > 1 {
                            Picker("选择宠物预览", selection: $selectedID) {
                                ForEach(candidates) { item in
                                    Text("照片 \(item.id)").tag(Optional(item.id))
                                }
                            }
                            .pickerStyle(.segmented)
                        }
                        TextField("宠物名字（选填）", text: $name)
                            .textFieldStyle(.roundedBorder)
                            .accessibilityIdentifier("pet-name")
                        Button("保存并使用") {
                            do {
                                let clean = String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(24))
                                try save(.init(name: clean.isEmpty ? "我的照片宠物" : clean, png: candidate.data))
                                dismiss()
                            } catch {
                                errorMessage = "保存失败，请重试。"
                            }
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(processing)
                    }
                    if !processing && failed > 0 {
                        Text("\(failed) 张未能提取单个主体。可重新选择宠物单独入镜的照片。")
                            .foregroundStyle(.secondary)
                    }
                    if let errorMessage { Text(errorMessage).foregroundStyle(.red) }
                }
                .padding()
                .frame(maxWidth: .infinity)
            }
            .navigationTitle("我的照片宠物")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("关闭") { dismiss() } } }
        }
        .task(id: selection) {
            candidates = []
            selectedID = nil
            completed = 0
            failed = 0
            errorMessage = nil
            processing = !selection.isEmpty
            defer { if !Task.isCancelled { processing = false } }
            for (index, item) in selection.enumerated() {
                do {
                    try Task.checkCancellation()
                    guard let data = try await item.loadTransferable(type: Data.self) else {
                        throw PhotoCutout.Failure.unusableImage
                    }
                    try Task.checkCancellation()
                    let result = try await Task.detached(priority: .userInitiated) {
                        try PhotoCutout.render(data)
                    }.value
                    try Task.checkCancellation()
                    guard let image = UIImage(data: result) else { throw PhotoCutout.Failure.unusableImage }
                    let id = index + 1
                    candidates.append(Candidate(id: id, data: result, image: image))
                    if selectedID == nil { selectedID = id }
                } catch {
                    guard !Task.isCancelled else { return }
                    failed += 1
                }
                completed += 1
            }
        }
    }
}

private enum PhotoCutout {
    enum Failure: Error { case unusableImage }

    static func render(_ data: Data) throws -> Data {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: 1024
              ] as CFDictionary) else { throw Failure.unusableImage }
        let request = VNGenerateForegroundInstanceMaskRequest()
        let handler = VNImageRequestHandler(cgImage: image, options: [:])
        try handler.perform([request])
        guard let result = request.results?.first, result.allInstances.count == 1 else {
            throw Failure.unusableImage
        }
        let buffer = try result.generateMaskedImage(ofInstances: result.allInstances,
                                                     from: handler, croppedToInstancesExtent: true)
        let cutout = CIImage(cvPixelBuffer: buffer)
        guard let picture = CIContext().createCGImage(cutout, from: cutout.extent),
              let output = UIImage(cgImage: picture).pngData() else { throw Failure.unusableImage }
        return output
    }
}
